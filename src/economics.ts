// Inference economics (use case #24): what each path costs per correct task, model side included.
// Free and offline: it re-prices the tokens already recorded in a scorecard at public list prices
// (data/model-prices.json) and replays routing policies over the recorded answers. Nothing is asked again.
//   tsx src/economics.ts [scorecard.json] [model-prices.json]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { argv } from "node:process";
import { fileURLToPath } from "node:url";

type Rec = {
  task: string; intent: string; live: boolean; provider: string; who: string;
  latencyMs: number | null; costUsd: number; tokens?: { prompt: number; completion: number; total: number };
  usable: boolean; correct: boolean; fulfilled: boolean; mode: string;
};
type Prices = { source: string; fetchedAt: string; note: string; map: Record<string, string>; prices: Record<string, { promptUsdPerToken: number; completionUsdPerToken: number }> };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const card = JSON.parse(readFileSync(argv[2] ?? join(ROOT, "results", "scorecard.json"), "utf8"));
const prices: Prices = JSON.parse(readFileSync(argv[3] ?? join(ROOT, "data", "model-prices.json"), "utf8"));
const recs: Rec[] = card.records;

/** List-price cost of one model answer; 0 for Telegraph records (their cost is the receipt). */
export function modelCost(r: Rec, p: Prices = prices): number {
  if (!r.tokens) return 0;
  const id = p.map[r.who];
  const pr = id ? p.prices[id] : undefined;
  if (!pr) throw new Error(`no list price for ${r.who}`);
  return r.tokens.prompt * pr.promptUsdPerToken + r.tokens.completion * pr.completionUsdPerToken;
}

type Outcome = { task: string; live: boolean; fulfilled: boolean; acceptedWrong: boolean; telegraphUsd: number; modelUsd: number; latencyMs: number; path: string };

const byTask = new Map<string, Map<string, Rec>>();
for (const r of recs) {
  if (!byTask.has(r.task)) byTask.set(r.task, new Map());
  byTask.get(r.task)!.set(r.provider, r);
}

const single = (p: string) => (t: Map<string, Rec>): Outcome => {
  const r = t.get(p)!;
  return { task: r.task, live: r.live, fulfilled: r.fulfilled, acceptedWrong: r.usable && !r.correct, telegraphUsd: r.tokens ? 0 : r.costUsd, modelUsd: modelCost(r), latencyMs: r.latencyMs ?? 0, path: p };
};

/** Ask the model first; if it gives no usable value, fall back to Telegraph routed (ranks 1-3 with the check).
 *  A usable model answer is accepted as is: there is no independent check on it, so a wrong one counts as accepted-wrong. */
const modelFirst = (m: string) => (t: Map<string, Rec>): Outcome => {
  const a = t.get(m)!;
  const b = t.get("telegraph-routed")!;
  if (a.usable) return { task: a.task, live: a.live, fulfilled: a.fulfilled, acceptedWrong: !a.correct, telegraphUsd: 0, modelUsd: modelCost(a), latencyMs: a.latencyMs ?? 0, path: m };
  return { task: a.task, live: a.live, fulfilled: b.fulfilled, acceptedWrong: b.usable && !b.correct, telegraphUsd: b.costUsd, modelUsd: modelCost(a), latencyMs: (a.latencyMs ?? 0) + (b.latencyMs ?? 0), path: "telegraph-routed" };
};

const POLICIES: [string, string, (t: Map<string, Rec>) => Outcome][] = [
  ["Telegraph rank 1 only", "telegraph-r1", single("telegraph-r1")],
  ["Telegraph routed (ranks 1-3 + check)", "telegraph-routed", single("telegraph-routed")],
  ["Nemotron Lightning alone", "nemotron-small", single("nemotron-small")],
  ["Nemotron Ultra alone", "nemotron-large", single("nemotron-large")],
  ["Lightning first, Telegraph routed if it declines", "lightning-first", modelFirst("nemotron-small")],
  ["Ultra first, Telegraph routed if it declines", "ultra-first", modelFirst("nemotron-large")],
];

const p50 = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const usd = (x: number, d = 4) => `$${x.toFixed(d)}`;

export function summarise(os: Outcome[]) {
  const tg = os.reduce((a, o) => a + o.telegraphUsd, 0);
  const md = os.reduce((a, o) => a + o.modelUsd, 0);
  const f = os.filter((o) => o.fulfilled).length;
  return { n: os.length, fulfilled: f, acceptedWrong: os.filter((o) => o.acceptedWrong).length, telegraphUsd: tg, modelUsd: md, totalUsd: tg + md, perFulfilled: f ? (tg + md) / f : null, latencyP50Ms: p50(os.map((o) => o.latencyMs)), telegraphAsks: os.filter((o) => o.path === "telegraph-routed" || o.path.startsWith("telegraph")).length };
}

const tasks = [...byTask.values()];
const results = POLICIES.map(([label, id, fn]) => {
  const os = tasks.map(fn);
  return { label, id, all: summarise(os), live: summarise(os.filter((o) => o.live)), static: summarise(os.filter((o) => !o.live)) };
});

// Token use per model (reasoning-heavy answers that end in "no value" are pure cost).
const models = ["nemotron-small", "nemotron-large"].map((p) => {
  const rs = recs.filter((r) => r.provider === p);
  const tok = rs.reduce((a, r) => ({ prompt: a.prompt + (r.tokens?.prompt ?? 0), completion: a.completion + (r.tokens?.completion ?? 0) }), { prompt: 0, completion: 0 });
  const cost = rs.reduce((a, r) => a + modelCost(r), 0);
  const wasted = rs.filter((r) => !r.fulfilled).reduce((a, r) => a + modelCost(r), 0);
  return { provider: p, who: rs[0]?.who, n: rs.length, ...tok, listUsd: cost, wastedUsd: wasted, perTaskUsd: rs.length ? cost / rs.length : 0 };
});

const L: string[] = [];
L.push("# Inference economics", "");
L.push(`From ${card.runs.join(", ")} (24 business tasks). Nothing was asked again: model tokens recorded in the run are priced at public list prices, and routing policies are replayed over the recorded answers.`, "");
L.push(`- Telegraph cost: the receipt amount in test USDC (Sepolia escrow), the network's real quote.`);
L.push(`- Model cost: list price from ${prices.source}, fetched ${prices.fetchedAt}. ${prices.note}`);
L.push(`- Lightning was called as nemotron-3.5-lightning-30b-a3b and is priced as ${prices.map["nvidia/nemotron-3.5-lightning-30b-a3b"]}.`, "");
L.push("## Model token use at list price", "", "| Model | Tasks | Prompt tokens | Completion tokens | List cost | Spent on answers that fulfilled nothing | Per task |", "|---|---|---|---|---|---|---|");
for (const m of models) L.push(`| ${m.who} | ${m.n} | ${m.prompt} | ${m.completion} | ${usd(m.listUsd, 5)} | ${usd(m.wastedUsd, 5)} | ${usd(m.perTaskUsd, 6)} |`);
L.push("", "## Cost per correctly fulfilled task, by policy", "", "| Policy | Fulfilled | Accepted wrong | Telegraph | Model | Total | Per fulfilled task | Latency p50 |", "|---|---|---|---|---|---|---|---|");
for (const r of results) L.push(`| ${r.label} | ${r.all.fulfilled}/${r.all.n} | ${r.all.acceptedWrong} | ${usd(r.all.telegraphUsd, 3)} | ${usd(r.all.modelUsd, 5)} | ${usd(r.all.totalUsd, 4)} | ${r.all.perFulfilled === null ? "n/a" : usd(r.all.perFulfilled)} | ${(r.all.latencyP50Ms / 1000).toFixed(1)} s |`);
L.push("", "## Static facts vs live facts", "", "| Policy | Static fulfilled | Static per fulfilled | Live fulfilled | Live per fulfilled |", "|---|---|---|---|---|");
for (const r of results) L.push(`| ${r.label} | ${r.static.fulfilled}/${r.static.n} | ${r.static.perFulfilled === null ? "n/a" : usd(r.static.perFulfilled, 5)} | ${r.live.fulfilled}/${r.live.n} | ${r.live.perFulfilled === null ? "n/a" : usd(r.live.perFulfilled, 5)} |`);
L.push("", "## Limits", "", "- One recorded run of 24 tasks; the routing results are a replay, not a separate live run.",
  "- \"Accepted wrong\" counts model answers taken without a check. In this run Ultra gave no usable wrong answers, so model-first lost nothing; that will not hold in general.",
  "- List prices are one aggregator's public prices on one day; NVIDIA NIM self-hosting costs (GPU hours) are not modelled.");

const md = L.join("\n") + "\n";
writeFileSync(join(ROOT, "results", "economics.md"), md);
writeFileSync(join(ROOT, "results", "economics.json"), JSON.stringify({ schema: "yardstick-economics/1", from: card.runs, prices, models, policies: results }, null, 1));
console.log(md);
