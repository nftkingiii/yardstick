// One record per (task, provider), and the scorecard built from them.
import { checkModel, checkTelegraph, parseModelJson, type Unusable } from "./check.ts";
import type { IntentSpec } from "./telegraph.ts";
import { LIVE, type Task } from "./tasks.ts";
import { compare, type Truth } from "./truth.ts";

export interface Rec {
  task: string;
  intent: string;
  kind: string;
  live: boolean;
  provider: string;
  who: string; // miner id/slug or model id
  at: string;
  latencyMs: number | null;
  costUsd: number; // Telegraph: receipt amount (or committed quote on a paid failure); models: API fee (0 on the free tier)
  tokens?: { prompt: number; completion: number; total: number };
  answer: Record<string, unknown> | null;
  value: number | boolean | null;
  usable: boolean;
  correct: boolean;
  fulfilled: boolean;
  mode: string;
  detail: string;
  receipt?: string;
  signal?: string;
}

export interface TelegraphAttempt {
  task: string;
  provider: string; // telegraph-r1..r3
  miner: { id: string; slug: string; name: string; rank: number; score: number; epoch: number } | null;
  at: string;
  latencyMs: number | null;
  quoteUsd: number | null;
  costUsd: number;
  result: Record<string, unknown> | null;
  receipt?: string;
  signal?: string;
  signalRecord?: any;
  error?: string;
  status?: number;
}

export interface ModelAttempt {
  task: string;
  model: string;
  at: string;
  latencyMs: number;
  content: string;
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  error?: string;
}

const STALE_MS = 60 * 60 * 1000;

function staleAsOf(answer: Record<string, unknown> | null, truthAt: string): boolean {
  const v = answer?.as_of ?? answer?.timestamp ?? answer?.updated_at;
  if (typeof v !== "string") return false;
  const t = Date.parse(v);
  return !Number.isNaN(t) && Date.parse(truthAt) - t > STALE_MS;
}

export function scoreTelegraph(task: Task, a: TelegraphAttempt, truth: Truth, spec: IntentSpec | null): Rec {
  const base = {
    task: task.id,
    intent: task.intent,
    kind: task.kind,
    live: LIVE[task.kind],
    provider: a.provider,
    who: a.miner ? `${a.miner.id} ${a.miner.slug}` : "none ranked",
    at: a.at,
    latencyMs: a.latencyMs,
    costUsd: a.costUsd,
    answer: a.result,
    receipt: a.receipt,
    signal: a.signal,
  };
  if (!a.result) {
    const mode = !a.miner ? "no_ranked_miner" : a.error?.includes("cap") ? "budget_skip" : a.status ? `error_${a.status}` : "error";
    return { ...base, value: null, usable: false, correct: false, fulfilled: false, mode, detail: a.error ?? "no answer" };
  }
  const bad: Unusable | null = checkTelegraph({ intent: task.intent, params: task.params }, a.result, a.miner!, a.signalRecord ?? null, spec);
  const v = compare(task, truth, a.result);
  let mode = bad?.mode ?? v.mode;
  if (!bad && !v.correct && v.mode === "wrong_value" && LIVE[task.kind] && staleAsOf(a.result, truth.at)) mode = "stale";
  return {
    ...base,
    value: v.value,
    usable: !bad,
    correct: v.correct,
    fulfilled: !bad && v.correct,
    mode,
    detail: bad ? bad.reason + (v.value !== null ? `; value ${v.detail}` : "") : v.detail,
  };
}

export function scoreModel(task: Task, m: ModelAttempt, truth: Truth, spec: IntentSpec | null): Rec {
  const answer = m.error ? null : parseModelJson(m.content);
  const base = {
    task: task.id,
    intent: task.intent,
    kind: task.kind,
    live: LIVE[task.kind],
    provider: modelProvider(m.model),
    who: m.model,
    at: m.at,
    latencyMs: m.latencyMs,
    costUsd: 0,
    tokens: m.usage ? { prompt: m.usage.prompt_tokens, completion: m.usage.completion_tokens, total: m.usage.total_tokens } : undefined,
    answer,
  };
  if (m.error) return { ...base, value: null, usable: false, correct: false, fulfilled: false, mode: "error", detail: m.error };
  const bad = checkModel({ intent: task.intent, params: task.params }, answer, spec);
  const v = compare(task, truth, answer);
  let mode = bad?.mode ?? v.mode;
  // A model with no tools cannot see a live value; a confident wrong number is invented (or remembered and stale).
  if (!bad && !v.correct && v.mode === "wrong_value" && LIVE[task.kind]) mode = "invented";
  return { ...base, value: v.value, usable: !bad, correct: v.correct, fulfilled: !bad && v.correct, mode, detail: bad ? bad.reason : v.detail };
}

export function modelProvider(model: string): string {
  if (/lightning/.test(model)) return "nemotron-small";
  if (/ultra/.test(model)) return "nemotron-large";
  return `model:${model}`;
}

/** Kiosk-style routing: ranks 1..3 in order, stop at the first usable answer; you pay for every answer you bought. */
export function fallback(recs: Rec[]): Rec[] {
  const out: Rec[] = [];
  const byTask = new Map<string, Rec[]>();
  for (const r of recs.filter((r) => /^telegraph-r\d$/.test(r.provider))) byTask.set(r.task, [...(byTask.get(r.task) ?? []), r]);
  for (const [task, rs] of byTask) {
    rs.sort((a, b) => a.provider.localeCompare(b.provider));
    const tried: Rec[] = [];
    let pick: Rec | undefined;
    for (const r of rs) {
      tried.push(r);
      if (r.usable) {
        pick = r;
        break;
      }
    }
    const last = pick ?? tried[tried.length - 1];
    out.push({
      ...last,
      task,
      provider: "telegraph-routed",
      costUsd: round(tried.reduce((a, r) => a + r.costUsd, 0)),
      latencyMs: tried.every((r) => r.latencyMs !== null) ? tried.reduce((a, r) => a + (r.latencyMs ?? 0), 0) : null,
      detail: `${pick ? `rank ${pick.provider.slice(-1)} used` : "no usable answer in ranks 1-3"} after ${tried.length} paid ask(s): ${last.detail}`,
    });
  }
  return out;
}

export interface Cell {
  n: number;
  usable: number;
  correct: number;
  fulfilled: number;
  spendUsd: number;
  costPerFulfilledUsd: number | null;
  latencyP50Ms: number | null;
  latencyP90Ms: number | null;
  tokens: number;
  modes: Record<string, number>;
}

export function cell(rs: Rec[]): Cell {
  const lat = rs
    .map((r) => r.latencyMs)
    .filter((x): x is number => typeof x === "number")
    .sort((a, b) => a - b);
  const q = (p: number) => (lat.length ? Math.round(lat[Math.min(lat.length - 1, Math.floor(p * lat.length))]) : null);
  const spend = round(rs.reduce((a, r) => a + r.costUsd, 0));
  const fulfilled = rs.filter((r) => r.fulfilled).length;
  const modes: Record<string, number> = {};
  for (const r of rs) modes[r.mode] = (modes[r.mode] ?? 0) + 1;
  return {
    n: rs.length,
    usable: rs.filter((r) => r.usable).length,
    correct: rs.filter((r) => r.correct).length,
    fulfilled,
    spendUsd: spend,
    costPerFulfilledUsd: fulfilled ? round(spend / fulfilled) : null,
    latencyP50Ms: q(0.5),
    latencyP90Ms: q(0.9),
    tokens: rs.reduce((a, r) => a + (r.tokens?.total ?? 0), 0),
    modes,
  };
}

export const PROVIDERS = ["telegraph-r1", "telegraph-r2", "telegraph-r3", "telegraph-routed", "nemotron-small", "nemotron-large"];

export interface Scorecard {
  schema: "yardstick/1";
  generatedAt: string;
  runs: string[];
  providers: Record<string, string>;
  overall: Record<string, Cell>;
  byClass: Record<"live" | "static", Record<string, Cell>>;
  byIntent: Record<string, Record<string, Cell>>;
  records: Rec[];
}

export function scorecard(recs: Rec[], meta: { runs: string[]; providers: Record<string, string>; now?: Date }): Scorecard {
  const all = [...recs, ...fallback(recs)];
  const present = PROVIDERS.filter((p) => all.some((r) => r.provider === p));
  const by = (f: (r: Rec) => boolean) => Object.fromEntries(present.map((p) => [p, cell(all.filter((r) => r.provider === p && f(r)))]));
  const intents = [...new Set(all.map((r) => r.intent))];
  return {
    schema: "yardstick/1",
    generatedAt: (meta.now ?? new Date()).toISOString(),
    runs: meta.runs,
    providers: meta.providers,
    overall: by(() => true),
    byClass: { live: by((r) => r.live), static: by((r) => !r.live) },
    byIntent: Object.fromEntries(intents.map((i) => [i, by((r) => r.intent === i)])),
    records: all,
  };
}

const pct = (a: number, n: number) => (n ? `${Math.round((100 * a) / n)}%` : "n/a");
const usd = (x: number | null) => (x === null ? "n/a (0 fulfilled)" : `$${x.toFixed(4)}`);
const ms = (x: number | null) => (x === null ? "n/a" : x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${x} ms`);

export function markdown(sc: Scorecard): string {
  const ps = Object.keys(sc.overall);
  const L: string[] = [];
  L.push(`# Yardstick scorecard`, "", `Generated ${sc.generatedAt} from run(s) ${sc.runs.join(", ")}.`, "");
  L.push("Providers:", ...ps.map((p) => `- **${p}**: ${sc.providers[p] ?? ""}`), "");
  L.push("## Overall", "", "| Provider | Tasks | Usable | Correct | Fulfilled (usable and correct) | Spend | Cost per fulfilled task | Latency p50 / p90 | Tokens |", "|---|---|---|---|---|---|---|---|---|");
  for (const p of ps) {
    const c = sc.overall[p];
    L.push(`| ${p} | ${c.n} | ${c.usable} (${pct(c.usable, c.n)}) | ${c.correct} (${pct(c.correct, c.n)}) | ${c.fulfilled} (${pct(c.fulfilled, c.n)}) | $${c.spendUsd.toFixed(4)} | ${usd(c.costPerFulfilledUsd)} | ${ms(c.latencyP50Ms)} / ${ms(c.latencyP90Ms)} | ${c.tokens || "-"} |`);
  }
  L.push("", "## Live facts vs static facts (fulfilled / tasks)", "", `| Class | ${ps.join(" | ")} |`, `|---|${ps.map(() => "---").join("|")}|`);
  for (const k of ["static", "live"] as const) L.push(`| ${k} | ${ps.map((p) => `${sc.byClass[k][p].fulfilled}/${sc.byClass[k][p].n}`).join(" | ")} |`);
  L.push("", "## Per intent (fulfilled / tasks; cost per fulfilled task)", "", `| Intent | ${ps.join(" | ")} |`, `|---|${ps.map(() => "---").join("|")}|`);
  for (const [i, row] of Object.entries(sc.byIntent))
    L.push(`| ${i} | ${ps.map((p) => (row[p].n ? `${row[p].fulfilled}/${row[p].n}; ${row[p].costPerFulfilledUsd === null ? "-" : `$${row[p].costPerFulfilledUsd.toFixed(3)}`}` : "-")).join(" | ")} |`);
  L.push("", "## Failure modes", "", `| Provider | Modes |`, "|---|---|");
  for (const p of ps) L.push(`| ${p} | ${Object.entries(sc.overall[p].modes).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m} ${n}`).join(", ")} |`);
  L.push("", "## Every answer", "", "| Task | Provider | Who | Value | Mode | Detail | Cost | Latency | Receipt / signal |", "|---|---|---|---|---|---|---|---|---|");
  for (const r of sc.records.filter((r) => r.provider !== "telegraph-routed"))
    L.push(
      `| ${r.task} | ${r.provider} | ${r.who} | ${r.value === null ? "-" : String(r.value)} | ${r.fulfilled ? "**ok**" : r.mode} | ${r.detail.replace(/\|/g, "/").slice(0, 160)} | $${r.costUsd.toFixed(3)} | ${ms(r.latencyMs === null ? null : Math.round(r.latencyMs))} | ${r.receipt ? `${r.receipt.slice(0, 10)}… / ${r.signal?.slice(0, 10) ?? "-"}…` : "-"} |`,
    );
  return L.join("\n") + "\n";
}

export const round = (x: number) => Math.round(x * 1e6) / 1e6;
