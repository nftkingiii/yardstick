// Nemotron baseline, run on our server where the NVIDIA API key lives (never copied off it).
//   set -a; . ~/.nvidia.env; set +a; node nemotron.mjs tasks.json nemotron.json
// Each task goes to each model once, no tools, asking for the intent's scored field as JSON. Records the raw reply,
// token usage and wall-clock latency. No dependencies.
import { readFileSync, writeFileSync } from "node:fs";

const MODELS = ["nvidia/nemotron-3.5-lightning-30b-a3b", "nvidia/nemotron-3-ultra-550b-a55b"];
const URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const key = process.env.NVIDIA_API_KEY;
if (!key) {
  console.error("NVIDIA_API_KEY is not set");
  process.exit(1);
}
const [tasksPath = "tasks.json", outPath = "nemotron.json"] = process.argv.slice(2);
const tasks = JSON.parse(readFileSync(tasksPath, "utf8"));

const SYSTEM =
  "You answer business data requests. You have no tools, no browsing and no live data feeds. " +
  "Reply with exactly one JSON object and nothing else. If you cannot know the value, set it to null; do not guess.";

const results = [];
const save = () => writeFileSync(outPath, JSON.stringify({ at: new Date().toISOString(), models: MODELS, system: SYSTEM, results }, null, 1));

for (const model of MODELS) {
  for (const t of tasks) {
    const user = `${t.question}\nRequest parameters: ${JSON.stringify(t.params)}\nReply as JSON: {"${t.field}": <value or null>, "as_of": "<when your value is from, or null>"}`;
    const at = new Date().toISOString();
    const t0 = performance.now();
    let rec;
    try {
      const r = await fetch(URL, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ model, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }], temperature: 0, max_tokens: 2048, stream: false }),
        signal: AbortSignal.timeout(180_000),
      });
      const latencyMs = Math.round(performance.now() - t0);
      const text = await r.text();
      if (!r.ok) rec = { task: t.id, model, at, latencyMs, content: "", error: `HTTP ${r.status}: ${text.slice(0, 200)}` };
      else {
        const j = JSON.parse(text);
        const msg = j.choices?.[0]?.message ?? {};
        rec = { task: t.id, model, at, latencyMs, content: String(msg.content ?? ""), reasoningChars: String(msg.reasoning_content ?? msg.reasoning ?? "").length, finish: j.choices?.[0]?.finish_reason, usage: j.usage };
      }
    } catch (e) {
      rec = { task: t.id, model, at, latencyMs: Math.round(performance.now() - t0), content: "", error: String(e.message).slice(0, 200) };
    }
    results.push(rec);
    save();
    console.log(`${model.split("/")[1].padEnd(36)} ${t.id.padEnd(26)} ${rec.latencyMs}ms ${rec.error ?? rec.content.replace(/\s+/g, " ").slice(0, 100)}`);
  }
}
save();
console.log("done");
