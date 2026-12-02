import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Budget, HARD_CAP_USD } from "../src/budget.ts";
import { cell, fallback, markdown, scorecard, scoreModel, scoreTelegraph, type Rec, type TelegraphAttempt } from "../src/score.ts";
import { TASKS } from "../src/tasks.ts";
import { askPaid, rankFor } from "../src/telegraph.ts";
import type { Truth } from "../src/truth.ts";

const gas = JSON.parse(readFileSync(new URL("./fixtures/gas-signal.json", import.meta.url), "utf8"));
const task = (id: string) => TASKS.find((t) => t.id === id)!;
const AT = "2026-11-30T10:00:00.000Z";
const gasTruth: Truth = { ok: true, at: AT, sources: [], lo: 0.1, hi: 0.35 };
const spec = { params: ["chain"], scored: ["gas_price_gwei"] };
const miner = { id: "6194", slug: "truvian-onchain-truth", name: "Truvian", rank: 2, score: 0.2, epoch: 102 };
const attempt = (over: Partial<TelegraphAttempt>): TelegraphAttempt => ({
  task: "gas-ethereum", provider: "telegraph-r1", miner, at: AT, latencyMs: 1000, quoteUsd: 0.01, costUsd: 0.01,
  result: { chain: "ethereum", gas_price_gwei: 0.216889961, transfer_fee_usd: null, as_of: "2026-11-30T09:58:47.000Z" },
  receipt: "0x" + "a".repeat(64), signal: gas.signal_hash, signalRecord: gas, ...over,
});

test("a usable, in-band Telegraph answer is fulfilled", () => {
  const r = scoreTelegraph(task("gas-ethereum"), attempt({}), gasTruth, spec);
  assert.deepEqual([r.usable, r.correct, r.fulfilled, r.mode], [true, true, true, "ok"]);
});

test("transport failures, budget refusals and missing ranks are labelled", () => {
  assert.equal(scoreTelegraph(task("gas-ethereum"), attempt({ result: null, error: "expected a 402 challenge, got 503", status: 503, costUsd: 0 }), gasTruth, spec).mode, "error_503");
  assert.equal(scoreTelegraph(task("gas-ethereum"), attempt({ result: null, error: "total cap $0.8 reached", status: 402 }), gasTruth, spec).mode, "budget_skip");
  assert.equal(scoreTelegraph(task("gas-ethereum"), attempt({ miner: null, result: null, error: "none" }), gasTruth, spec).mode, "no_ranked_miner");
});

test("a wrong live value with an old as_of is stale", () => {
  const later: Truth = { ...gasTruth, at: "2026-11-30T12:00:00.000Z", lo: 0.5, hi: 0.9 };
  assert.equal(scoreTelegraph(task("gas-ethereum"), attempt({}), later, spec).mode, "stale");
});

test("models: null is declined, a confident wrong live number is invented, a remembered static fact can be right", () => {
  const m = (content: string, id = "gas-ethereum") => ({ task: id, model: "nvidia/nemotron-3-ultra-550b-a55b", at: AT, latencyMs: 900, content, usage: { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100 } });
  assert.equal(scoreModel(task("gas-ethereum"), m('{"gas_price_gwei": null}'), gasTruth, spec).mode, "declined");
  const inv = scoreModel(task("gas-ethereum"), m('{"gas_price_gwei": 1.2, "as_of": "2024"}'), gasTruth, spec);
  assert.deepEqual([inv.mode, inv.provider, inv.costUsd, inv.tokens?.total], ["invented", "nemotron-large", 0, 100]);
  const cveTruth: Truth = { ok: true, at: AT, sources: [], lo: 9.95, hi: 10.05 };
  assert.equal(scoreModel(task("cve-2021-44228"), m('{"cvss_score": 10.0}', "cve-2021-44228"), cveTruth, { params: ["cve_id"], scored: ["cvss_score"] }).fulfilled, true);
});

const rec = (provider: string, usable: boolean, correct: boolean, cost: number): Rec => ({
  task: "t", intent: "I", kind: "gas", live: true, provider, who: "x", at: AT, latencyMs: 100, costUsd: cost, answer: null, value: null,
  usable, correct, fulfilled: usable && correct, mode: usable && correct ? "ok" : "html", detail: "",
});

test("routing pays for every answer it bought until the first usable one", () => {
  const [r] = fallback([rec("telegraph-r2", true, true, 0.01), rec("telegraph-r1", false, false, 0.01), rec("telegraph-r3", true, false, 0.01)]);
  assert.equal(r.provider, "telegraph-routed");
  assert.equal(r.costUsd, 0.02);
  assert.equal(r.fulfilled, true);
  assert.equal(r.latencyMs, 200);
  const [none] = fallback([rec("telegraph-r1", false, false, 0.01), rec("telegraph-r2", false, false, 0)]);
  assert.equal(none.fulfilled, false);
  assert.match(none.detail, /no usable answer/);
});

test("cost per fulfilled task is total spend over fulfilled answers, n/a when none", () => {
  const c = cell([rec("p", true, true, 0.01), rec("p", false, false, 0.01), rec("p", true, true, 0.01)]);
  assert.deepEqual([c.n, c.fulfilled, c.spendUsd, c.costPerFulfilledUsd], [3, 2, 0.03, 0.015]);
  assert.equal(cell([rec("p", false, false, 0.01)]).costPerFulfilledUsd, null);
  const sc = scorecard([rec("telegraph-r1", true, true, 0.01)], { runs: ["x"], providers: {}, now: new Date(AT) });
  assert.deepEqual(Object.keys(sc.overall), ["telegraph-r1", "telegraph-routed"]);
  assert.match(markdown(sc), /\| telegraph-r1 \| 1 \| 1 \(100%\)/);
});

test("budget: per-ask cap, total cap, persisted, and never raised above the approved $0.80", () => {
  const p = join(mkdtempSync(join(tmpdir(), "ys-")), "spend.json");
  const b = new Budget(p, 5, 1);
  assert.equal(b.capUsd, HARD_CAP_USD);
  assert.equal(b.perAskUsd, 0.05);
  assert.match(b.approve("t", "m", 0.06)!, /per-ask/);
  for (let i = 0; i < 16; i++) assert.equal(b.approve("t", "m", 0.05), null);
  assert.match(b.approve("t", "m", 0.01)!, /total cap/);
  const again = new Budget(p);
  assert.equal(again.committed, 0.8);
  assert.notEqual(again.approve("t", "m", 0.01), null);
});

test("ranking uses registration ids and the latest scored epoch", () => {
  const miners = [
    { id: "6194", miner_id: "8453", slug: "a", scores: [{ intent_id: "X", epoch_id: 102, rank: 2, score: 0.2 }] },
    { id: "4756", slug: "b", scores: [{ intent_id: "X", epoch_id: 102, rank: 1, score: 0.8 }] },
    { id: "9", slug: "c", scores: [{ intent_id: "X", epoch_id: 101, rank: 1, score: 0.9 }] },
    { id: "10", slug: "d", scores: [{ intent_id: "X", epoch_id: 102, rank: 3, score: 0 }] },
  ];
  assert.deepEqual(rankFor("X", miners).map((r) => r.minerId), ["4756", "6194"]);
});

test("a refused quote is never signed or paid", async () => {
  const challenge = Buffer.from(JSON.stringify({ accepts: [{ scheme: "escrow", network: "sepolia", payTo: "0x1", extra: { message: "Amount: 60000 uUSDC\nFrom: {from}\nNonce: {nonce}" } }] })).toString("base64");
  let posts = 0;
  let signed = 0;
  const http = (async () => {
    posts++;
    return new Response("", { status: 402, headers: { "payment-required": challenge } });
  }) as typeof fetch;
  const signer = { address: "0xd2A44aae0251330302FCd8F47fd071de86bBEaE0", personalSign: async () => (signed++, "0xsig") };
  const b = new Budget(null);
  await assert.rejects(askPaid(signer, "6194", "GAS_PRICE_GENERAL", { chain: "base" }, (q) => b.approve("t", "6194", q), http), /per-ask cap/);
  assert.deepEqual([posts, signed, b.committed], [1, 0, 0]);
});
