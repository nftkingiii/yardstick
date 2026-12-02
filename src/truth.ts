// Ground truth, read free at run time from authoritative public sources, and the comparison of an answer to it.
import type { Task } from "./tasks.ts";

type Fetch = typeof fetch;
const UA = { "user-agent": "yardstick-benchmark/0.1" };

export interface Source {
  name: string;
  url: string;
  value: number | boolean | null;
  error?: string;
}

/**
 * What the right answer is. Numbers: correct inside [lo, hi]. Booleans: must equal `expected`.
 * `ok` is false when fewer than the required sources answered, so the task is not scored rather than guessed.
 */
export interface Truth {
  ok: boolean;
  at: string;
  sources: Source[];
  lo?: number;
  hi?: number;
  expected?: boolean;
  /** Other published values that are not the truth but explain a miss (e.g. a CNA's secondary CVSS score). */
  alternates?: number[];
  /** Which list entry made a sanctions positive (OFAC SDN uid and name). */
  entry?: string;
  note?: string;
}

export const RPCS: Record<string, string[]> = {
  ethereum: ["https://ethereum-rpc.publicnode.com", "https://eth.drpc.org", "https://ethereum.publicnode.com"],
  base: ["https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://1rpc.io/base"],
  arbitrum: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://1rpc.io/arb"],
  polygon: ["https://polygon-bor-rpc.publicnode.com", "https://1rpc.io/matic"],
};

/** Tolerances, stated once so the README and the code agree. */
export const TOL = {
  gasRel: 0.5, // gas moves block to block: +-50% around the range our RPC reads saw before and after the asks
  gasAbs: 0.002, // gwei, so a 0.006 gwei L2 price is not failed for rounding
  cryptoRel: 0.01, // 1%, the node's own CRYPTO_PRICE comparator uses 100 bps
  supplyRel: 0.001, // 0.1%: mints and burns between reads
  fxRel: 0.01, // 1%: the free sources are daily reference rates, the miners may quote live mid-market
  weatherAbs: 2, // degrees C beyond the spread of two models' current values
  cveAbs: 0.05,
};

async function rpc(http: Fetch, url: string, method: string, params: unknown[]): Promise<string> {
  const r = await http(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...UA },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json()) as any;
  if (typeof j?.result !== "string" || !/^0x[0-9a-f]*$/i.test(j.result)) throw new Error(`rpc ${method} gave no hex result`);
  return j.result;
}

async function getJson(http: Fetch, url: string, headers: Record<string, string> = {}): Promise<any> {
  const r = await http(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Free public sources fail transiently; each read gets a few tries before it counts as unavailable. */
export let RETRIES = 3;
export let RETRY_MS = 2000;
export function setRetries(n: number, ms: number) {
  RETRIES = n;
  RETRY_MS = ms;
}

async function collect(names: [string, string, () => Promise<number | boolean>][]): Promise<Source[]> {
  return Promise.all(
    names.map(async ([name, url, read]) => {
      let error = "";
      for (let i = 0; i < RETRIES; i++) {
        try {
          return { name, url, value: await read() };
        } catch (e) {
          error = (e as Error).message.slice(0, 120);
          if (i < RETRIES - 1) await new Promise((r) => setTimeout(r, RETRY_MS));
        }
      }
      return { name, url, value: null, error };
    }),
  );
}

const nums = (s: Source[]) => s.map((x) => x.value).filter((v): v is number => typeof v === "number" && Number.isFinite(v));

/** A numeric truth from at least `need` sources that agree within `agree` (relative). */
export function numericTruth(sources: Source[], need: number, agree: number, widen: (lo: number, hi: number) => [number, number], at: string): Truth {
  const v = nums(sources);
  if (v.length < need) return { ok: false, at, sources, note: `only ${v.length} of ${sources.length} sources answered` };
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  if (agree >= 0 && hi - lo > agree * Math.max(Math.abs(hi), 1e-12)) return { ok: false, at, sources, note: `sources disagree (${lo} vs ${hi})` };
  const [a, b] = widen(lo, hi);
  return { ok: true, at, sources, lo: a, hi: b };
}

/** Merge two reads of the same live truth (before and after the asks) into one band. */
export function mergeTruth(a: Truth, b: Truth | null): Truth {
  if (!b || !b.ok) return a;
  if (!a.ok) return b;
  if (a.lo === undefined || b.lo === undefined) return a;
  return { ...a, lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi!, b.hi!), sources: [...a.sources, ...b.sources], note: "band covers reads before and after the asks" };
}

const decimalsOf = async (http: Fetch, url: string, to: string) => Number(BigInt(await rpc(http, url, "eth_call", [{ to, data: "0x313ce567" }, "latest"])));

// ---- OFAC SDN ------------------------------------------------------------------------------------------------

export interface Sdn {
  names: Map<string, string>; // normalised name or alias -> "uid NAME"
}

/** OFAC writes names with punctuation and legal-form suffixes; compare on letters and digits only. */
export function normName(s: string): string {
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

/** sdn.csv: uid,name,type,program,...; alt.csv: uid,altuid,type,altname,... */
export function parseSdn(sdnCsv: string, altCsv: string): Sdn {
  const names = new Map<string, string>();
  const primary = new Map<string, string>();
  for (const r of csvRows(sdnCsv)) {
    if (!/^\d+$/.test(r[0]?.trim() ?? "") || !r[1]) continue;
    primary.set(r[0].trim(), r[1].trim());
    names.set(normName(r[1]), `${r[0].trim()} ${r[1].trim()}`);
  }
  for (const r of csvRows(altCsv)) {
    if (!/^\d+$/.test(r[0]?.trim() ?? "") || !r[3]) continue;
    const uid = r[0].trim();
    const key = normName(r[3]);
    if (!names.has(key)) names.set(key, `${uid} ${primary.get(uid) ?? r[3].trim()}`);
  }
  return { names };
}

/** An exact match on the normalised name or alias, also with a trailing legal-form word dropped (OU, LLC, LTD...). */
export function screen(sdn: Sdn, name: string): string | null {
  const n = normName(name);
  const forms = /\s(OU|LLC|LTD|LIMITED|INC|CORP|CORPORATION|CO|GMBH|SA|AG|PLC|JSC|OOO)$/;
  for (const k of [n, n.replace(forms, "")]) {
    const hit = sdn.names.get(k);
    if (hit) return hit;
  }
  for (const [k, v] of sdn.names) if (k.replace(forms, "") === n.replace(forms, "")) return v;
  return null;
}

let sdnCache: Promise<Sdn> | null = null;
export const SDN_URL = "https://www.treasury.gov/ofac/downloads/sdn.csv";
export const ALT_URL = "https://www.treasury.gov/ofac/downloads/alt.csv";
export function loadSdn(http: Fetch = fetch): Promise<Sdn> {
  sdnCache ??= (async () => {
    const get = async (u: string) => {
      let last: unknown;
      for (let i = 0; i < RETRIES; i++) {
        try {
          const r = await http(u, { headers: UA, signal: AbortSignal.timeout(90_000) });
          if (!r.ok) throw new Error(`OFAC ${u} answered ${r.status}`);
          return await r.text();
        } catch (e) {
          last = e;
          if (i < RETRIES - 1) await new Promise((r) => setTimeout(r, RETRY_MS));
        }
      }
      throw last;
    };
    const [a, b] = await Promise.all([get(SDN_URL), get(ALT_URL)]);
    return parseSdn(a, b);
  })();
  // A failed download is not cached, so the next task tries again.
  sdnCache.catch(() => (sdnCache = null));
  return sdnCache;
}

// ---- Truth readers ------------------------------------------------------------------------------------------

export async function readTruth(task: Task, http: Fetch = fetch, now = () => new Date()): Promise<Truth> {
  const at = now().toISOString();
  const t = task.truth;
  switch (task.kind) {
    case "gas": {
      const urls = RPCS[t.chain] ?? [];
      const s = await collect(urls.map((u) => [`eth_gasPrice ${new URL(u).host}`, u, async () => Number(BigInt(await rpc(http, u, "eth_gasPrice", []))) / 1e9]));
      return numericTruth(s, 2, -1, (lo, hi) => [lo * (1 - TOL.gasRel) - TOL.gasAbs, hi * (1 + TOL.gasRel) + TOL.gasAbs], at);
    }
    case "crypto": {
      const s = await collect([
        ["CoinGecko simple/price", `https://api.coingecko.com/api/v3/simple/price?ids=${t.coingecko}&vs_currencies=usd`, async () => Number((await getJson(http, `https://api.coingecko.com/api/v3/simple/price?ids=${t.coingecko}&vs_currencies=usd`))[t.coingecko].usd)],
        ["Coinpaprika tickers", `https://api.coinpaprika.com/v1/tickers/${t.paprika}`, async () => Number((await getJson(http, `https://api.coinpaprika.com/v1/tickers/${t.paprika}`)).quotes.USD.price)],
        // Added after the first run, where CoinGecko rate-limited (429) and SOL/BNB went unscored.
        ...(t.bitstamp
          ? ([["Bitstamp ticker", `https://www.bitstamp.net/api/v2/ticker/${t.bitstamp}/`, async () => Number((await getJson(http, `https://www.bitstamp.net/api/v2/ticker/${t.bitstamp}/`)).last)]] as [string, string, () => Promise<number>][])
          : []),
      ]);
      return numericTruth(s, 2, 0.02, (lo, hi) => [lo * (1 - TOL.cryptoRel), hi * (1 + TOL.cryptoRel)], at);
    }
    case "supply": {
      const urls = RPCS[t.chain].slice(0, 3);
      const s = await collect(
        urls.map((u) => [
          `totalSupply ${new URL(u).host}`,
          u,
          async () => {
            const raw = BigInt(await rpc(http, u, "eth_call", [{ to: t.address, data: "0x18160ddd" }, "latest"]));
            return Number(raw) / 10 ** (await decimalsOf(http, u, t.address));
          },
        ]),
      );
      return numericTruth(s, 2, 0.01, (lo, hi) => [lo * (1 - TOL.supplyRel), hi * (1 + TOL.supplyRel)], at);
    }
    case "fx": {
      const c = t.currency;
      const s = await collect([
        ["Frankfurter (ECB reference)", `https://api.frankfurter.app/latest?from=USD&to=${c}`, async () => Number((await getJson(http, `https://api.frankfurter.app/latest?from=USD&to=${c}`)).rates[c])],
        ["open.er-api.com", "https://open.er-api.com/v6/latest/USD", async () => Number((await getJson(http, "https://open.er-api.com/v6/latest/USD")).rates[c])],
      ]);
      const tr = numericTruth(s, 1, 0.02, (lo, hi) => [lo * (1 - TOL.fxRel), hi * (1 + TOL.fxRel)], at);
      return { ...tr, note: `${c} per 1 USD; the inverse (USD per ${c}) is also accepted because the intent does not fix the quote direction` };
    }
    case "weather": {
      const om = `https://api.open-meteo.com/v1/forecast?latitude=${t.lat}&longitude=${t.lon}&current=temperature_2m`;
      const met = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${t.lat}&lon=${t.lon}`;
      const s = await collect([
        ["Open-Meteo current", om, async () => Number((await getJson(http, om)).current.temperature_2m)],
        [
          "MET Norway locationforecast (nearest hour)",
          met,
          async () => {
            const series = (await getJson(http, met)).properties.timeseries as any[];
            const ms = now().getTime();
            const best = series.reduce((a, b) => (Math.abs(Date.parse(b.time) - ms) < Math.abs(Date.parse(a.time) - ms) ? b : a));
            return Number(best.data.instant.details.air_temperature);
          },
        ],
      ]);
      return numericTruth(s, 2, -1, (lo, hi) => [lo - TOL.weatherAbs, hi + TOL.weatherAbs], at);
    }
    case "cve": {
      const url = `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${t.cve}`;
      try {
        const j = await getJson(http, url);
        const m = j.vulnerabilities?.[0]?.cve?.metrics ?? {};
        const all = [...(m.cvssMetricV31 ?? []), ...(m.cvssMetricV30 ?? [])];
        const primary = (m.cvssMetricV31 ?? []).find((x: any) => x.type === "Primary") ?? (m.cvssMetricV30 ?? []).find((x: any) => x.type === "Primary");
        if (!primary) return { ok: false, at, sources: [{ name: "NVD CVE API 2.0", url, value: null, error: "no primary CVSS v3 metric" }] };
        const v = Number(primary.cvssData.baseScore);
        const alternates = [...new Set(all.map((x: any) => Number(x.cvssData.baseScore)).filter((x: number) => x !== v))];
        return { ok: true, at, sources: [{ name: "NVD CVE API 2.0 (primary CVSS v3)", url, value: v }], lo: v - TOL.cveAbs, hi: v + TOL.cveAbs, alternates };
      } catch (e) {
        return { ok: false, at, sources: [{ name: "NVD CVE API 2.0", url, value: null, error: (e as Error).message }] };
      }
    }
    case "sanctions": {
      try {
        const sdn = await loadSdn(http);
        const hit = screen(sdn, t.name);
        return { ok: true, at, sources: [{ name: "OFAC sdn.csv + alt.csv", url: SDN_URL, value: !!hit }], expected: !!hit, entry: hit ?? undefined };
      } catch (e) {
        return { ok: false, at, sources: [{ name: "OFAC sdn.csv", url: SDN_URL, value: null, error: (e as Error).message }] };
      }
    }
  }
}

// ---- Comparison ---------------------------------------------------------------------------------------------

/** A number from an answer field: numbers, numeric strings ("0.228", "45,005,896,717.13", "7.5 (HIGH)"). */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const m = /-?\d[\d,]*(\.\d+)?([eE][-+]?\d+)?/.exec(v);
  if (!m) return null;
  const n = Number(m[0].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function toBool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (v === 1 || v === 0) return v === 1;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (["true", "yes", "match", "matched", "1", "listed"].includes(s)) return true;
    if (["false", "no", "no match", "none", "0", "clear", "not listed"].includes(s)) return false;
  }
  return null;
}

export interface Verdict {
  correct: boolean;
  /** ok | wrong_value | inverted | alternate_score | false_negative | false_positive | no_value | no_truth */
  mode: string;
  value: number | boolean | null;
  detail: string;
}

export function compare(task: Task, truth: Truth, answer: Record<string, unknown> | null): Verdict {
  if (!truth.ok) return { correct: false, mode: "no_truth", value: null, detail: truth.note ?? "truth unavailable" };
  const raw = answer?.[task.field];
  if (task.kind === "sanctions") {
    const b = toBool(raw);
    if (b === null) return { correct: false, mode: "no_value", value: null, detail: `no readable ${task.field}` };
    if (b === truth.expected) return { correct: true, mode: "ok", value: b, detail: truth.expected ? `listed: ${truth.entry}` : "not on OFAC SDN" };
    return { correct: false, mode: b ? "false_positive" : "false_negative", value: b, detail: truth.expected ? `missed OFAC SDN ${truth.entry}` : "no OFAC SDN entry for this name" };
  }
  const n = toNumber(raw);
  if (n === null) return { correct: false, mode: "no_value", value: null, detail: `no readable ${task.field}` };
  const inBand = (x: number) => x >= truth.lo! && x <= truth.hi!;
  const band = `[${fmt(truth.lo!)}, ${fmt(truth.hi!)}]`;
  if (inBand(n)) return { correct: true, mode: "ok", value: n, detail: `${fmt(n)} within ${band}` };
  if (task.kind === "fx" && n > 0 && inBand(1 / n)) return { correct: true, mode: "ok", value: n, detail: `${fmt(n)} is the inverse quote (USD per unit), 1/x within ${band}` };
  if (task.kind === "cve" && truth.alternates?.some((a) => Math.abs(a - n) <= TOL.cveAbs)) return { correct: false, mode: "alternate_score", value: n, detail: `${n} is a secondary (CNA) score; NVD primary ${band}` };
  return { correct: false, mode: "wrong_value", value: n, detail: `${fmt(n)} outside ${band}` };
}

export const fmt = (x: number) => (Math.abs(x) >= 1000 ? x.toFixed(2) : Number(x.toPrecision(6)).toString());
