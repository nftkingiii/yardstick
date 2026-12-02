// Yardstick CLI.
//   tsx src/cli.ts plan                       free: live ranking + 402 quotes for every task, projected spend
//   tsx src/cli.ts once [--only <task-id,...>] paid: truth, ranks 1-3 asked per task, truth again; writes runs/<ts>/
//   tsx src/cli.ts truth <dir> <label>        free: a truth snapshot (used around the Nemotron run)
//   tsx src/cli.ts fill-static <dir>          free: re-read static truths (CVE, OFAC) that failed during a run
//   tsx src/cli.ts merge <into> <from>        folds a follow-up run's tasks into a base run
//   tsx src/cli.ts vm-tasks                   writes vm/tasks.json for the Nemotron baseline script
//   tsx src/cli.ts score <dir>                combines telegraph.json + nemotron.json in <dir> into scorecard.{json,md}
//   tsx src/cli.ts schedule --every <hours>   once + score on a loop; stops when the spend cap refuses asks
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { argv, env, exit } from "node:process";
import { fileURLToPath } from "node:url";
import { Budget } from "./budget.ts";
import { markdown, scorecard, scoreModel, scoreTelegraph, type ModelAttempt, type Rec, type TelegraphAttempt } from "./score.ts";
import { TASKS, LIVE, type Task } from "./tasks.ts";
import { askPaid, AskError, fetchMiners, intentSpec, lookupSignal, quote, rankFor, readLedger, signerFromKey, type IntentSpec, type Signer } from "./telegraph.ts";
import { mergeTruth, readTruth, type Truth } from "./truth.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RUNS = join(ROOT, "runs");
const RANKS = 3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const write = (p: string, v: unknown) => writeFileSync(p, typeof v === "string" ? v : JSON.stringify(v, null, 1));
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));

/** The testnet burner key, from RECKON_SIGNER_KEY or the local secrets file. Kept in memory; never printed. */
async function loadSigner(): Promise<Signer> {
  let key = env.RECKON_SIGNER_KEY;
  if (!key) {
    const file = env.YARDSTICK_SIGNER_ENV ?? resolve(ROOT, "..", ".secrets", "reckon-signer.env");
    if (!existsSync(file)) throw new Error("no RECKON_SIGNER_KEY in the environment and no secrets file");
    key = /^\s*(?:export\s+)?RECKON_SIGNER_KEY\s*=\s*["']?([^"'\s]+)/m.exec(readFileSync(file, "utf8"))?.[1];
    if (!key) throw new Error("secrets file has no RECKON_SIGNER_KEY");
    env.RECKON_SIGNER_KEY = key;
  }
  return signerFromKey(key);
}

function pick(): Task[] {
  const i = argv.indexOf("--only");
  if (i < 0) return TASKS;
  const ids = new Set(argv[i + 1].split(","));
  return TASKS.filter((t) => ids.has(t.id) || ids.has(t.intent));
}

async function specs(tasks: Task[]): Promise<Record<string, IntentSpec | null>> {
  const out: Record<string, IntentSpec | null> = {};
  for (const i of new Set(tasks.map((t) => t.intent))) out[i] = await intentSpec(i);
  return out;
}

async function plan() {
  const miners = await fetchMiners();
  let total = 0;
  const rows: any[] = [];
  for (const t of TASKS) {
    const ranked = rankFor(t.intent, miners).slice(0, RANKS);
    for (const [k, r] of ranked.entries()) {
      let q: number | string;
      try {
        q = await quote(r.minerId, t.intent, t.params);
        total += q;
      } catch (e) {
        q = (e as Error).message;
      }
      rows.push({ task: t.id, rank: k + 1, miner: `${r.minerId} ${r.slug}`, epoch: r.epoch, score: r.score, quote: q });
      console.log(`${t.id.padEnd(24)} r${k + 1} ${(r.minerId + " " + r.slug).padEnd(40)} ${typeof q === "number" ? "$" + q : q}`);
    }
    if (ranked.length < RANKS) console.log(`${t.id.padEnd(24)} only ${ranked.length} ranked miner(s) in the latest epoch`);
  }
  const b = new Budget(join(RUNS, "spend.json"));
  console.log(`\nprojected spend if every ask is paid at its quote: $${total.toFixed(4)}; committed so far $${b.committed} of $${b.capUsd}`);
  mkdirSync(RUNS, { recursive: true });
  write(join(RUNS, `plan-${stamp()}.json`), { at: new Date().toISOString(), totalUsd: total, rows });
}

async function signalWithRetry(hash: string | undefined): Promise<any | null> {
  if (!hash) return null;
  for (let i = 0; i < 4; i++) {
    const s = await lookupSignal(hash);
    if (s) return s;
    await sleep(3000);
  }
  return null;
}

async function once(): Promise<string> {
  const tasks = pick();
  const signer = await loadSigner();
  const budget = new Budget(join(RUNS, "spend.json"), Number(env.YARDSTICK_CAP_USD ?? 0.8), Number(env.YARDSTICK_PER_ASK_USD ?? 0.05));
  const dir = join(RUNS, stamp());
  mkdirSync(dir, { recursive: true });
  const ledgerBefore = await readLedger(signer.address).catch((e) => ({ error: (e as Error).message }));
  const miners = await fetchMiners();
  const sp = await specs(tasks);
  const attempts: TelegraphAttempt[] = [];
  const truths: Record<string, Truth> = {};
  const rankings: Record<string, any[]> = {};
  console.log(`wallet ${signer.address}; committed so far $${budget.committed} of $${budget.capUsd}`);
  for (const t of tasks) {
    const ranked = rankFor(t.intent, miners).slice(0, RANKS);
    rankings[t.id] = ranked;
    const before = await readTruth(t);
    // Ranks are asked in parallel so their answers are about the same minute.
    const got = await Promise.all(
      Array.from({ length: RANKS }, async (_, k): Promise<TelegraphAttempt> => {
        const r = ranked[k];
        const provider = `telegraph-r${k + 1}`;
        const at = new Date().toISOString();
        if (!r) return { task: t.id, provider, miner: null, at, latencyMs: null, quoteUsd: null, costUsd: 0, result: null, error: "no miner at this rank in the latest epoch" };
        const miner = { id: r.minerId, slug: r.slug, name: r.name, rank: r.rank, score: r.score, epoch: r.epoch };
        try {
          const b = await askPaid(signer, r.minerId, t.intent, t.params, (q) => budget.approve(t.id, r.minerId, q));
          return { task: t.id, provider, miner, at, latencyMs: Math.round(b.latencyMs), quoteUsd: b.quoteUsd, costUsd: b.costUsd, result: b.result, receipt: b.receiptHash, signal: b.signalHash };
        } catch (e) {
          const ae = e as AskError;
          return {
            task: t.id, provider, miner, at,
            latencyMs: ae.latencyMs === undefined ? null : Math.round(ae.latencyMs),
            quoteUsd: ae.quoteUsd ?? null,
            costUsd: ae.paidSent ? (ae.quoteUsd ?? 0) : 0, // conservative: a signed payment may have been charged
            result: null, error: ae.message.slice(0, 300), status: ae.status,
          };
        }
      }),
    );
    for (const a of got) a.signalRecord = await signalWithRetry(a.signal);
    const after = LIVE[t.kind] ? await readTruth(t) : null;
    truths[t.id] = mergeTruth(before, after);
    attempts.push(...got);
    for (const a of got) console.log(`${t.id.padEnd(24)} ${a.provider} ${a.miner?.id ?? "-"} ${a.result ? JSON.stringify(a.result).slice(0, 110) : a.error}`);
    write(join(dir, "telegraph.json"), { at: new Date().toISOString(), wallet: signer.address, ledgerBefore, attempts, truths, rankings, specs: sp });
  }
  await sleep(2000);
  const ledgerAfter = await readLedger(signer.address).catch((e) => ({ error: (e as Error).message }));
  write(join(dir, "telegraph.json"), { at: new Date().toISOString(), wallet: signer.address, ledgerBefore, ledgerAfter, attempts, truths, rankings, specs: sp });
  console.log(`ledger before ${JSON.stringify(ledgerBefore)} after ${JSON.stringify(ledgerAfter)}; committed $${budget.committed} of $${budget.capUsd}`);
  return dir;
}

async function truthSnapshot(dir: string, label: string) {
  const out: Record<string, Truth> = {};
  for (const t of TASKS) out[t.id] = await readTruth(t);
  write(join(dir, `truth-${label}.json`), out);
  console.log(`truth-${label}: ${Object.values(out).filter((x) => x.ok).length}/${TASKS.length} tasks have truth`);
}

/** Static truths (CVE scores, OFAC listings) do not move in minutes, so a failed read can be retried later. */
async function fillStatic(dir: string) {
  const p = join(dir, "telegraph.json");
  const j = read(p);
  for (const t of TASKS) {
    if (LIVE[t.kind] || j.truths[t.id]?.ok) continue;
    j.truths[t.id] = { ...(await readTruth(t)), note: "static truth re-read after the run (first read failed)" };
    console.log(`${t.id}: ${j.truths[t.id].ok ? "filled" : "still unavailable"}`);
  }
  // Signal records are permanent public records; a lookup that failed on our side during the run can be retried.
  for (const a of j.attempts as TelegraphAttempt[]) {
    if (!a.signal || a.signalRecord) continue;
    a.signalRecord = await signalWithRetry(a.signal);
    console.log(`${a.task} ${a.provider}: signal record ${a.signalRecord ? "found" : "still missing"}`);
  }
  write(p, j);
}

/**
 * Fold a follow-up run into a base run: tasks present in `from` replace those tasks in `into` (used when the local
 * network dropped mid-run and some tasks never reached a miner). Provenance is kept in `merged`.
 */
function merge(into: string, from: string) {
  const a = read(join(into, "telegraph.json"));
  const b = read(join(from, "telegraph.json"));
  const ids = new Set((b.attempts as TelegraphAttempt[]).map((x) => x.task));
  a.attempts = [...(a.attempts as TelegraphAttempt[]).filter((x) => !ids.has(x.task)), ...b.attempts];
  for (const id of ids) {
    a.truths[id] = b.truths[id];
    a.rankings[id] = b.rankings[id];
  }
  a.specs = { ...a.specs, ...b.specs };
  a.merged = [...(a.merged ?? []), { from, at: b.at, tasks: [...ids], ledgerBefore: b.ledgerBefore, ledgerAfter: b.ledgerAfter }];
  write(join(into, "telegraph.json"), a);
  console.log(`merged ${ids.size} task(s) from ${from}`);
}

function vmTasks() {
  write(join(ROOT, "vm", "tasks.json"), TASKS.map((t) => ({ id: t.id, question: t.question, field: t.field, params: t.params })));
  console.log(`wrote vm/tasks.json (${TASKS.length} tasks)`);
}

export function scoreDir(dir: string) {
  const recs: Rec[] = [];
  const providers: Record<string, string> = {};
  const runs: string[] = [];
  let sp: Record<string, IntentSpec | null> = {};
  const tg = join(dir, "telegraph.json");
  if (existsSync(tg)) {
    const j = read(tg);
    sp = j.specs;
    runs.push(`telegraph ${j.at}`);
    for (const a of j.attempts as TelegraphAttempt[]) {
      const t = TASKS.find((x) => x.id === a.task)!;
      recs.push(scoreTelegraph(t, a, j.truths[a.task], sp[t.intent]));
    }
    for (const k of [1, 2, 3]) providers[`telegraph-r${k}`] = `Telegraph rank-${k} miner for the intent (live ranking, latest epoch), paid in test USDC via escrow (Sepolia)`;
    providers["telegraph-routed"] = "Ranks 1-3 in order, first answer that passes the usability check (Kiosk routing); pays for every answer bought";
  }
  const nv = join(dir, "nemotron.json");
  if (existsSync(nv)) {
    const j = read(nv);
    runs.push(`nemotron ${j.at}`);
    // Live truth for model answers is read around the model run (before and after), not at the Telegraph run.
    const tb = existsSync(join(dir, "truth-nemotron-before.json")) ? read(join(dir, "truth-nemotron-before.json")) : {};
    const ta = existsSync(join(dir, "truth-nemotron-after.json")) ? read(join(dir, "truth-nemotron-after.json")) : {};
    for (const m of j.results as ModelAttempt[]) {
      const t = TASKS.find((x) => x.id === m.task)!;
      let truth: Truth = tb[t.id] ? mergeTruth(tb[t.id], LIVE[t.kind] ? ta[t.id] ?? null : null) : read(tg).truths[t.id];
      // A static fact (CVE score, OFAC listing) read at the Telegraph run is the same truth an hour later.
      if (!truth?.ok && !LIVE[t.kind]) truth = ta[t.id]?.ok ? ta[t.id] : read(tg).truths[t.id];
      recs.push(scoreModel(t, m, truth, sp[t.intent] ?? null));
    }
    providers["nemotron-small"] = "nvidia/nemotron-3.5-lightning-30b-a3b via NVIDIA API (integrate.api.nvidia.com), no tools, free developer tier";
    providers["nemotron-large"] = "nvidia/nemotron-3-ultra-550b-a55b via NVIDIA API, no tools, free developer tier";
  }
  const sc = scorecard(recs, { runs, providers });
  write(join(dir, "scorecard.json"), sc);
  write(join(dir, "scorecard.md"), markdown(sc));
  console.log(markdown(sc).split("## Every answer")[0]);
}

async function schedule() {
  const i = argv.indexOf("--every");
  const hours = Number(i >= 0 ? argv[i + 1] : 6);
  if (!(hours >= 1)) throw new Error("--every takes hours >= 1");
  for (;;) {
    const dir = await once();
    scoreDir(dir);
    const tg = read(join(dir, "telegraph.json"));
    if ((tg.attempts as TelegraphAttempt[]).every((a) => !a.result)) {
      console.log("no answers bought this round (spend cap or outage); stopping");
      return;
    }
    console.log(`next run in ${hours} h`);
    await sleep(hours * 3600_000);
  }
}

const cmd = argv[2];
try {
  if (cmd === "plan") await plan();
  else if (cmd === "once") scoreDir(await once());
  else if (cmd === "truth") await truthSnapshot(argv[3], argv[4]);
  else if (cmd === "vm-tasks") vmTasks();
  else if (cmd === "fill-static") await fillStatic(argv[3]);
  else if (cmd === "merge") merge(argv[3], argv[4]);
  else if (cmd === "score") scoreDir(argv[3]);
  else if (cmd === "schedule") await schedule();
  else {
    console.log("usage: tsx src/cli.ts plan | once [--only ids] | truth <dir> <label> | vm-tasks | score <dir> | schedule --every <hours>");
    exit(2);
  }
} catch (e) {
  console.error((e as Error).message);
  exit(1);
}
