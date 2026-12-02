// Buying one Telegraph answer from a named miner through the escrow rail, timed, with a spend gate that sees the
// quote before anything is signed. Adapted from Kiosk (src/telegraph.ts), which adapted Ballast's escrow flow.
// Miners are addressed by registration id (`id` in /api/miners); old YAML ids answer 400 retired_miner_id.
type Fetch = typeof fetch;

export const DEVNODE = "https://devnode.telegraphprotocol.com";

export interface Signer {
  address: string;
  personalSign(message: string): Promise<string>;
}

export interface Ranked {
  minerId: string;
  slug: string;
  name: string;
  rank: number;
  score: number;
  epoch: number;
}

export interface Bought {
  minerId: string;
  result: Record<string, unknown>;
  quoteUsd: number;
  costUsd: number;
  receiptHash: string;
  signalHash?: string;
  rail?: string;
  latencyMs: number;
}

export class AskError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly quoteUsd?: number,
    readonly latencyMs?: number,
    /** True when the payment was signed and sent, so the quote may have been charged. */
    readonly paidSent = false,
  ) {
    super(message);
  }
}

/** Miners with a positive score on this intent in the latest epoch anyone was scored on it, best rank first. */
export function rankFor(intent: string, miners: any[]): Ranked[] {
  const rows: Ranked[] = [];
  for (const m of miners) {
    for (const s of m.scores ?? []) {
      if (s.intent_id !== intent || !(s.score > 0)) continue;
      rows.push({ minerId: String(m.id), slug: String(m.slug ?? ""), name: String(m.name ?? ""), rank: Number(s.rank), score: Number(s.score), epoch: Number(s.epoch_id) });
    }
  }
  const latest = Math.max(-1, ...rows.map((r) => r.epoch));
  return rows.filter((r) => r.epoch === latest).sort((a, b) => a.rank - b.rank || b.score - a.score);
}

export async function fetchMiners(http: Fetch = fetch): Promise<any[]> {
  const r = await http(`${DEVNODE}/api/miners`, { signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new AskError(`miners list answered ${r.status}`, r.status);
  const j = (await r.json()) as any;
  return Array.isArray(j) ? j : (j.miners ?? j.data ?? []);
}

const fromBase64Json = (text: string): any => JSON.parse(Buffer.from(text, "base64").toString("utf8"));

/** Parse a 402 challenge: the escrow option and its quoted amount. */
export function readChallenge(header: string | null): { escrow: any; template: string; value: string; quoteUsd: number } {
  if (!header) throw new AskError("402 without a Payment-Required header", 402);
  const escrow = (fromBase64Json(header).accepts ?? []).find((a: any) => a.scheme === "escrow");
  const template: string | undefined = escrow?.extra?.message;
  if (!escrow || !template) throw new AskError("the node offered no escrow payment option", 402);
  const value = /Amount:\s*(\d+)\s*uUSDC/.exec(template)?.[1];
  if (!value) throw new AskError("escrow challenge has no Amount line", 402);
  return { escrow, template, value, quoteUsd: Number(value) / 1e6 };
}

/** Free: the unpaid POST returns the 402 challenge with the quote. Nothing is signed. */
export async function quote(minerId: string, intent: string, params: Record<string, unknown>, http: Fetch = fetch): Promise<number> {
  const r = await http(`${DEVNODE}/engine/v1/ask/${encodeURIComponent(minerId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ intent, params }),
    signal: AbortSignal.timeout(30_000),
  });
  if (r.status !== 402) throw new AskError(`expected a 402 challenge, got ${r.status}`, r.status);
  return readChallenge(r.headers.get("payment-required")).quoteUsd;
}

/**
 * POST, read the 402 challenge, ask `approve(quote)` (the spend gate; it reserves budget or refuses), sign, retry
 * with X-PAYMENT, read the receipt. Latency is measured from the first POST to the paid answer.
 */
export async function askPaid(
  signer: Signer,
  minerId: string,
  intent: string,
  params: Record<string, unknown>,
  approve: (quoteUsd: number) => string | null,
  http: Fetch = fetch,
  now = () => Date.now(),
): Promise<Bought> {
  const url = `${DEVNODE}/engine/v1/ask/${encodeURIComponent(minerId)}`;
  const body = JSON.stringify({ intent, params });
  const send = (headers: Record<string, string>) =>
    http(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body, signal: AbortSignal.timeout(65_000) });

  const t0 = performance.now();
  const first = await send({});
  if (first.status !== 402) throw new AskError(`expected a 402 challenge, got ${first.status}`, first.status, undefined, performance.now() - t0);
  const { escrow, template, value, quoteUsd } = readChallenge(first.headers.get("payment-required"));
  const refused = approve(quoteUsd);
  if (refused) throw new AskError(refused, 402, quoteUsd);

  const validAfter = Math.floor(now() / 1000) - 30;
  const validBefore = validAfter + 90;
  const nonce = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex")}`;
  const from = signer.address.toLowerCase();
  const message = template
    .replace("{from}", from)
    .replace("{nonce}", nonce)
    .replace("{validAfter}", String(validAfter))
    .replace("{validBefore}", String(validBefore));
  const signature = await signer.personalSign(message);
  const payment = {
    x402Version: 2,
    scheme: "escrow",
    network: escrow.network,
    payload: { signature, authorization: { from, to: escrow.payTo, value, validAfter: String(validAfter), validBefore: String(validBefore), nonce } },
  };
  let paid: Response;
  try {
    paid = await send({ "x-payment": Buffer.from(JSON.stringify(payment)).toString("base64") });
  } catch (e) {
    throw new AskError(`paid ask failed: ${(e as Error).message}`, undefined, quoteUsd, performance.now() - t0, true);
  }
  const latencyMs = performance.now() - t0;
  if (paid.status !== 200) {
    const reason = await paid
      .text()
      .then((t) => {
        try {
          const b = JSON.parse(t);
          return String(b.reason ?? b.error ?? b.message ?? t);
        } catch {
          return t;
        }
      })
      .catch(() => "");
    throw new AskError(`paid ask answered ${paid.status}${reason ? `: ${reason.slice(0, 200)}` : ""}`, paid.status, quoteUsd, latencyMs, true);
  }
  const json = (await paid.json()) as { result?: Record<string, unknown>; signal_hash?: string; cost_usd?: number };
  const raw = paid.headers.get("x-payment-response");
  const receipt = raw ? fromBase64Json(raw) : {};
  if (!json.result || !receipt.receipt_hash) throw new AskError("answer came back without a result or a receipt", 200, quoteUsd, latencyMs, true);
  return {
    minerId,
    result: json.result,
    quoteUsd,
    costUsd: receipt.amount_uusdc !== undefined ? receipt.amount_uusdc / 1e6 : (json.cost_usd ?? quoteUsd),
    receiptHash: receipt.receipt_hash,
    signalHash: json.signal_hash,
    rail: receipt.rail,
    latencyMs,
  };
}

/** What an intent asks for and which answer fields Telegraph scores, from the node's own intent schema. */
export interface IntentSpec {
  params: string[];
  scored: string[];
}

export async function intentSpec(intent: string, http: Fetch = fetch): Promise<IntentSpec | null> {
  const r = await http(`${DEVNODE}/engine/v1/intents/${encodeURIComponent(intent)}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json()) as any;
  return {
    params: (j.request?.params ?? []).map((p: any) => String(p.name)),
    scored: (j.response?.fields ?? []).filter((f: any) => f.scored).map((f: any) => String(f.name)),
  };
}

/** Telegraph's public record of a signal: which miner, which intent, and the raw response it stored. */
export async function lookupSignal(hash: string, http: Fetch = fetch): Promise<any | null> {
  const r = await http(`${DEVNODE}/engine/v1/signal/${hash}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!r?.ok) return null;
  return r.json();
}

/** The node's escrow ledger for a wallet (keyless). Amounts in micro-USDC. */
export async function readLedger(address: string, http: Fetch = fetch): Promise<{ available: number; charged: number; unbilled: number }> {
  const r = await http(`${DEVNODE}/v1/ledger/account/${address}`, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new AskError(`ledger read answered ${r.status}`, r.status);
  const j = (await r.json()) as any;
  return { available: Number(j.available) / 1e6, charged: Number(j.charged) / 1e6, unbilled: Number(j.unbilled ?? 0) / 1e6 };
}

/** The Telegraph testnet burner key, from the environment only. Never printed. */
export async function signerFromKey(raw: string): Promise<Signer> {
  let key = raw.trim();
  if (!key.startsWith("0x")) key = `0x${key}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("signer key is not a 32-byte hex key");
  const { privateKeyToAccount } = await import("viem/accounts");
  const account = privateKeyToAccount(key as `0x${string}`);
  return { address: account.address, personalSign: (message) => account.signMessage({ message }) };
}
