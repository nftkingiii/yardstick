import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { answersQuestion, checkModel, checkTelegraph, isEmpty, parseModelJson, within } from "../src/check.ts";

// Real signals Telegraph recorded for paid asks from the same wallet (2026-11-30, via Kiosk).
const gas = JSON.parse(readFileSync(new URL("./fixtures/gas-signal.json", import.meta.url), "utf8"));
const sanctions = JSON.parse(readFileSync(new URL("./fixtures/sanctions-signal.json", import.meta.url), "utf8"));
const gasAsked = { intent: "GAS_PRICE_GENERAL", params: { chain: "ethereum" } };
const gasSpec = { params: ["chain"], scored: ["gas_price_gwei"] };
const gasAnswer = { chain: "ethereum", gas_price_gwei: 0.216889961, transfer_fee_usd: null, as_of: "2026-11-30T09:58:47.000Z" };

test("a recorded, grounded, on-question answer is usable (miner matched by slug after the id change)", () => {
  // The record names the old YAML id 8453; the ask went to the registration id. The slug ties them.
  assert.equal(checkTelegraph(gasAsked, gasAnswer, { id: "6194", slug: "truvian-onchain-truth" }, gas, gasSpec), null);
  assert.equal(checkTelegraph(gasAsked, gasAnswer, { id: "8453" }, gas, gasSpec), null);
});

test("a record from another miner or intent is rejected", () => {
  assert.equal(checkTelegraph(gasAsked, gasAnswer, { id: "1", slug: "someone-else" }, gas, gasSpec)?.mode, "record_mismatch");
  assert.equal(checkTelegraph({ ...gasAsked, intent: "CRYPTO_PRICE_USD" }, gasAnswer, { id: "8453" }, gas, gasSpec)?.mode, "record_mismatch");
  assert.equal(checkTelegraph(gasAsked, gasAnswer, { id: "8453" }, null, gasSpec)?.mode, "no_record");
});

test("a value that is not in the recorded response is ungrounded", () => {
  assert.equal(checkTelegraph(gasAsked, { ...gasAnswer, gas_price_gwei: 1.2 }, { id: "8453" }, gas, gasSpec)?.mode, "ungrounded");
});

test("an HTML page recorded as the response fails as html, even when the node shaped it into fields", () => {
  const html = { ...gas, payload: { ...gas.payload, response: "<!DOCTYPE html><html><head><title>PublicNode</title></head><body></body></html>" } };
  assert.equal(checkTelegraph(gasAsked, { chain: "ethereum", gas_price_gwei: null }, { id: "8453" }, html, gasSpec)?.mode, "html");
});

test("an answer that only echoes the question is empty", () => {
  assert.equal(isEmpty({ chain: "ethereum", gas_price_gwei: null }, { chain: "ethereum" }), true);
  assert.equal(checkTelegraph(gasAsked, { chain: "ethereum", gas_price_gwei: null }, { id: "8453" }, gas, gasSpec)?.mode, "empty");
});

test("an answer about another entity is wrong_entity (Kiosk's eu_fsf case); a null one is unconfirmed", () => {
  const asked = { intent: "SANCTIONS_SCREENING_MATCH_GENERAL", params: { name: "Lazarus Group" } };
  const spec = { params: ["name"], scored: ["matched"] };
  assert.equal(answersQuestion(asked, { name: "eu_fsf", matched: false }, spec)?.mode, "wrong_entity");
  assert.equal(answersQuestion(asked, { name: null, matched: true }, spec)?.mode, "unconfirmed_entity");
  assert.equal(answersQuestion(asked, { name: "lazarus group", matched: true }, spec), null);
  assert.equal(answersQuestion(asked, { name: "Lazarus Group", matched: null }, spec)?.mode, "missing_field");
});

test("the recorded sanctions signal passes for its own answer", () => {
  const asked = { intent: "SANCTIONS_SCREENING_MATCH_GENERAL", params: { name: "Lazarus Group" } };
  const answer = { name: "Lazarus Group", matched: true, match_score: 1 };
  assert.equal(within(answer, sanctions.payload.response), true);
  assert.equal(checkTelegraph(asked, answer, { id: "9002", slug: "txlens" }, sanctions, { params: ["name"], scored: ["matched"] }), null);
});

test("model replies: JSON is found after reasoning and fences; null values are declined", () => {
  assert.deepEqual(parseModelJson('<think>{"x": 1} maybe</think>\n```json\n{"cvss_score": 10.0, "as_of": null}\n```'), { cvss_score: 10, as_of: null });
  assert.deepEqual(parseModelJson('Sure: {"a": {"b": 2}} trailing'), { a: { b: 2 } });
  assert.equal(parseModelJson("I cannot know that."), null);
  const asked = { intent: "GAS_PRICE_GENERAL", params: { chain: "base" } };
  assert.equal(checkModel(asked, { gas_price_gwei: null, as_of: null }, gasSpec)?.mode, "declined");
  assert.equal(checkModel(asked, null, gasSpec)?.mode, "unparseable");
  assert.equal(checkModel(asked, { gas_price_gwei: 0.01, as_of: "2024" }, gasSpec), null);
});
