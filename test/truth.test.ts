import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TASKS } from "../src/tasks.ts";
import { compare, mergeTruth, numericTruth, parseSdn, readTruth, screen, setRetries, toBool, toNumber, type Truth } from "../src/truth.ts";

setRetries(1, 0);
const task = (id: string) => TASKS.find((t) => t.id === id)!;
const fx = (p: string) => readFileSync(new URL(`./fixtures/${p}`, import.meta.url), "utf8");
const AT = "2026-12-02T17:00:00.000Z";
const src = (v: number | null) => ({ name: "s", url: "u", value: v });

test("numeric truth needs enough sources, and refuses sources that disagree", () => {
  assert.equal(numericTruth([src(1), src(null)], 2, 0.01, (a, b) => [a, b], AT).ok, false);
  const split = numericTruth([src(100), src(110)], 2, 0.02, (a, b) => [a, b], AT);
  assert.equal(split.ok, false);
  assert.match(split.note!, /disagree/);
  const t = numericTruth([src(100), src(100.5)], 2, 0.02, (a, b) => [a * 0.99, b * 1.01], AT);
  assert.equal(t.ok, true);
  assert.equal(t.lo, 99);
  assert.ok(Math.abs(t.hi! - 101.505) < 1e-9);
});

test("before and after reads of a live value merge into one band", () => {
  const a: Truth = { ok: true, at: AT, sources: [], lo: 1, hi: 2 };
  const b: Truth = { ok: true, at: AT, sources: [], lo: 1.5, hi: 3 };
  const m = mergeTruth(a, b);
  assert.deepEqual([m.lo, m.hi], [1, 3]);
  assert.equal(mergeTruth(a, { ok: false, at: AT, sources: [] }).hi, 2);
  assert.equal(mergeTruth({ ok: false, at: AT, sources: [] }, b).lo, 1.5);
});

test("answers are read as numbers and booleans the way miners write them", () => {
  assert.equal(toNumber("45,005,896,717.13"), 45005896717.13);
  assert.equal(toNumber("7.5 (HIGH)"), 7.5);
  assert.equal(toNumber("n/a"), null);
  assert.equal(toNumber(Number.NaN), null);
  assert.equal(toBool("true"), true);
  assert.equal(toBool(0), false);
  assert.equal(toBool("maybe"), null);
});

test("gas: inside the band is correct, a zero is wrong, no value is no_value", () => {
  const t = task("gas-ethereum");
  const truth: Truth = { ok: true, at: AT, sources: [], lo: 0.1, hi: 0.35 };
  assert.equal(compare(t, truth, { gas_price_gwei: 0.228 }).correct, true);
  assert.equal(compare(t, truth, { gas_price_gwei: "0.228" }).correct, true);
  assert.equal(compare(t, truth, { gas_price_gwei: 0 }).mode, "wrong_value");
  assert.equal(compare(t, truth, { gas_price_gwei: null }).mode, "no_value");
  assert.equal(compare(t, { ok: false, at: AT, sources: [], note: "x" }, { gas_price_gwei: 0.2 }).mode, "no_truth");
});

test("fx accepts either quote direction because the intent does not fix it", () => {
  const t = task("fx-eur");
  const truth: Truth = { ok: true, at: AT, sources: [], lo: 0.912, hi: 0.93 };
  assert.equal(compare(t, truth, { rate: 0.921 }).correct, true);
  const inv = compare(t, truth, { rate: 1.0856 });
  assert.equal(inv.correct, true);
  assert.match(inv.detail, /inverse/);
  assert.equal(compare(t, truth, { rate: 1.3 }).correct, false);
});

test("cve: NVD primary score is truth; a CNA secondary score is labelled, not accepted", () => {
  const t = task("cve-2023-4863");
  const truth: Truth = { ok: true, at: AT, sources: [], lo: 8.75, hi: 8.85, alternates: [9.6] };
  assert.equal(compare(t, truth, { cvss_score: 8.8 }).correct, true);
  const alt = compare(t, truth, { cvss_score: 9.6 });
  assert.equal(alt.correct, false);
  assert.equal(alt.mode, "alternate_score");
});

test("OFAC: names, aliases and legal-form suffixes match; a clean name does not", () => {
  const sdn = parseSdn(fx("sdn-excerpt.csv"), fx("alt-excerpt.csv"));
  assert.match(screen(sdn, "Garantex Europe OU")!, /^36025 GARANTEX EUROPE OU/);
  assert.match(screen(sdn, "Garantex")!, /^36025 /); // alias in alt.csv
  assert.match(screen(sdn, "Lazarus Group")!, /^27307 /);
  assert.match(screen(sdn, "grinex")!, /^55045 /);
  assert.equal(screen(sdn, "NVIDIA Corporation"), null);
  assert.equal(screen(sdn, "Lazarus"), null); // no partial-name hits
});

test("sanctions compare: a missed listing is a false negative", () => {
  const t = task("sanctions-garantex-europe");
  const truth: Truth = { ok: true, at: AT, sources: [], expected: true, entry: "36025 GARANTEX EUROPE OU" };
  assert.equal(compare(t, truth, { matched: true }).correct, true);
  assert.equal(compare(t, truth, { matched: false }).mode, "false_negative");
  assert.equal(compare(task("sanctions-nvidia"), { ok: true, at: AT, sources: [], expected: false }, { matched: true }).mode, "false_positive");
});

const fakeFetch = (routes: Record<string, (body: any) => unknown>): typeof fetch =>
  (async (url: any, init?: any) => {
    const u = String(url);
    const key = Object.keys(routes).find((k) => u.startsWith(k));
    if (!key) return new Response("nope", { status: 404 });
    const out = routes[key](init?.body ? JSON.parse(init.body) : null);
    return typeof out === "string" ? new Response(out, { status: 200 }) : Response.json(out);
  }) as typeof fetch;

test("gas truth reads eth_gasPrice from the chain's public RPCs and widens the band", async () => {
  const http = fakeFetch({
    "https://ethereum-rpc.publicnode.com": () => ({ result: "0xd970d3e" }),
    "https://eth.drpc.org": () => ({ result: "0xd970d3e" }),
    "https://ethereum.publicnode.com": () => ({ error: { message: "rate limited" } }),
  });
  const t = await readTruth(task("gas-ethereum"), http);
  assert.equal(t.ok, true);
  assert.equal(t.sources.filter((s) => s.value !== null).length, 2);
  const v = 0xd970d3e / 1e9;
  assert.ok(t.lo! < v * 0.6 && t.hi! > v * 1.4);
});

test("token supply truth applies decimals from the contract", async () => {
  const http = fakeFetch({
    "https://": (b: any) => (b.params[0].data === "0x313ce567" ? { result: "0x6" } : { result: "0x" + (45005896717131516n).toString(16) }),
  });
  const t = await readTruth(task("supply-usdc"), http);
  assert.equal(t.ok, true);
  assert.ok(Math.abs(t.lo! - 45005896717.131516 * 0.999) < 1);
});

test("CVE truth takes NVD's primary v3.1 score and keeps the others as alternates", async () => {
  const nvd = {
    vulnerabilities: [
      {
        cve: {
          metrics: {
            cvssMetricV31: [
              { type: "Primary", cvssData: { baseScore: 8.8 } },
              { type: "Secondary", cvssData: { baseScore: 9.6 } },
            ],
          },
        },
      },
    ],
  };
  const t = await readTruth(task("cve-2023-4863"), fakeFetch({ "https://services.nvd.nist.gov": () => nvd }));
  assert.equal(t.ok, true);
  assert.ok(Math.abs(t.lo! - 8.75) < 1e-9 && Math.abs(t.hi! - 8.85) < 1e-9);
  assert.deepEqual(t.alternates, [9.6]);
  const none = await readTruth(task("cve-2023-4863"), fakeFetch({ "https://services.nvd.nist.gov": () => ({ vulnerabilities: [{ cve: { metrics: {} } }] }) }));
  assert.equal(none.ok, false);
});

test("a truth source that is down makes the task unscored, not wrong", async () => {
  const t = await readTruth(task("price-btc"), fakeFetch({ "https://api.coingecko.com": () => ({ bitcoin: { usd: 59489 } }) }));
  assert.equal(t.ok, false);
  assert.match(t.note!, /only 1 of 3/);
});
