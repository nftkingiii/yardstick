// Is an answer usable? The Kiosk buyer's check (Kiosk src/kiosk.ts: judge, answersQuestion, within, isEmpty),
// adapted to direct asks: no kiosk/1 delivery wrapper, the miner is matched by registration id or slug, and every
// failure carries a failure-mode label for the scorecard.
import type { IntentSpec } from "./telegraph.ts";

export interface Asked {
  intent: string;
  params: Record<string, unknown>;
}

export interface Unusable {
  /** empty | html | wrong_entity | missing_field | ungrounded | no_record | record_mismatch | not_object */
  mode: string;
  reason: string;
}

/** True when every field is null/empty or just repeats one of the request's own param values. */
export function isEmpty(result: Record<string, unknown> | null | undefined, params: Record<string, unknown>): boolean {
  const echoes = new Set(Object.values(params).map((v) => JSON.stringify(v)));
  return Object.values(result ?? {}).every((v) => v === null || v === undefined || v === "" || echoes.has(JSON.stringify(v)));
}

function numberIn(text: string, x: unknown): boolean {
  const n = String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^0-9.])${n}($|[^0-9])`).test(text);
}

export const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

const sameValue = (a: unknown, b: unknown): boolean => {
  if (typeof a === "string" && typeof b === "string") {
    if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
    const ta = Date.parse(a);
    const tb = Date.parse(b);
    return /\d{4}-\d\d-\d\d/.test(a) && /\d{4}-\d\d-\d\d/.test(b) && !Number.isNaN(ta) && ta === tb;
  }
  return canon(a) === canon(b);
};

/**
 * Does the answer address the question? Any answer field that restates a request parameter must match what was
 * asked, and every field Telegraph scores for this intent must carry a value.
 */
export function answersQuestion(asked: Asked, answer: any, spec: IntentSpec): Unusable | null {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return { mode: "not_object", reason: "answer is not an object" };
  for (const p of spec.params) {
    if (!(p in answer) || !(p in asked.params)) continue;
    // Kiosk rejects this too: the answer does not say which entity it is about (the node filled the field with null).
    if (answer[p] === null || answer[p] === undefined) return { mode: "unconfirmed_entity", reason: `answer leaves ${p} empty, so it does not confirm what it is about` };
    if (!sameValue(answer[p], asked.params[p]))
      return { mode: "wrong_entity", reason: `answer is about ${p}=${JSON.stringify(answer[p]).slice(0, 60)}, asked ${JSON.stringify(asked.params[p]).slice(0, 60)}` };
  }
  const missing = spec.scored.filter((f) => answer[f] === null || answer[f] === undefined);
  if (missing.length) return { mode: "missing_field", reason: `answer has no value for ${missing.join(", ")}` };
  return null;
}

/**
 * Telegraph records the miner's raw response; the caller gets the node's intent-shaped answer built from it. Each
 * answer field must equal the recorded field of the same name, or every value inside it must appear in the record.
 */
export function within(answer: unknown, recorded: unknown): boolean {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return canon(answer) === canon(recorded);
  if (!recorded || typeof recorded !== "object" || Array.isArray(recorded)) return false;
  const text = JSON.stringify(recorded).toLowerCase();
  const leaves = (v: unknown): unknown[] => (v && typeof v === "object" ? Object.values(v).flatMap(leaves) : [v]);
  const appears = (x: unknown) =>
    x === null || x === undefined || typeof x === "boolean" || (typeof x === "string" ? x === "" || text.includes(x.toLowerCase()) : numberIn(text, x));
  let valued = 0;
  for (const [k, v] of Object.entries(answer)) {
    if (v === null || v === undefined) continue;
    valued++;
    if (k in (recorded as any) && canon(v) === canon((recorded as any)[k])) continue;
    if (!leaves(v).every(appears)) return false;
  }
  return valued > 0;
}

/** A recorded raw response that is a page, not data. */
export function looksHtml(rec: unknown): boolean {
  const s = typeof rec === "string" ? rec : JSON.stringify(rec ?? "");
  return /<!doctype html|<html[\s>]|<head[\s>]|<body[\s>]/i.test(s);
}

/**
 * Telegraph answer usability: something beyond our own question came back, Telegraph's public signal record names
 * the same intent and miner, the miner returned structured data (not HTML), the answer is grounded in that record,
 * and it addresses the question (params restated correctly, every scored field valued).
 */
export function checkTelegraph(asked: Asked, answer: Record<string, unknown>, miner: { id: string; slug?: string }, signal: any | null, spec: IntentSpec | null): Unusable | null {
  const rec = signal?.payload?.response;
  if (signal && looksHtml(rec ?? signal?.payload)) return { mode: "html", reason: "the miner returned an HTML page (Telegraph recorded it)" };
  if (isEmpty(answer, asked.params)) return { mode: "empty", reason: "every field is empty or echoes the question" };
  if (!signal) return { mode: "no_record", reason: "Telegraph has no record of that signal" };
  const s = signal.signal ?? {};
  if (s.intent_id !== asked.intent) return { mode: "record_mismatch", reason: `signal is for intent ${s.intent_id}` };
  const sameMiner = String(s.subnet_id) === String(miner.id) || (!!miner.slug && s.miner_slug === miner.slug);
  if (!sameMiner) return { mode: "record_mismatch", reason: `signal is from ${s.miner_slug ?? s.subnet_id}, asked miner ${miner.id}` };
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return { mode: "html", reason: "the miner returned no structured data (Telegraph recorded a non-JSON response)" };
  if (!within(answer, rec)) return { mode: "ungrounded", reason: "answer is not grounded in the response Telegraph recorded" };
  return spec ? answersQuestion(asked, answer, spec) : null;
}

/**
 * Model answer usability (no receipt or record to check): it parsed as a JSON object, is not empty, and addresses
 * the question.
 */
export function checkModel(asked: Asked, answer: Record<string, unknown> | null, spec: IntentSpec | null): Unusable | null {
  if (!answer) return { mode: "unparseable", reason: "no JSON object in the reply" };
  if (isEmpty(answer, asked.params)) return { mode: "declined", reason: "the model gave no value (null or echoed the question)" };
  return spec ? answersQuestion(asked, answer, spec) : null;
}

/** First JSON object in a model reply (after any reasoning block), or null. */
export function parseModelJson(text: string): Record<string, unknown> | null {
  const t = text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "");
  for (let i = t.indexOf("{"); i >= 0; i = t.indexOf("{", i + 1)) {
    let depth = 0;
    for (let j = i; j < t.length; j++) {
      if (t[j] === "{") depth++;
      else if (t[j] === "}" && --depth === 0) {
        try {
          const v = JSON.parse(t.slice(i, j + 1));
          if (v && typeof v === "object" && !Array.isArray(v)) return v;
        } catch {
          /* try the next brace */
        }
        break;
      }
    }
  }
  return null;
}
