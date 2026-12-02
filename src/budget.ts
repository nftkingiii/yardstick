// Hard spend caps on Telegraph test USDC, persisted across runs so `schedule` mode cannot drift past them.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** Approved by the user for this build: $0.80 of test USDC in total, $0.05 per ask. Code refuses anything above. */
export const HARD_CAP_USD = 0.8;
export const HARD_PER_ASK_USD = 0.05;

export interface SpendEntry {
  at: string;
  task: string;
  minerId: string;
  quoteUsd: number;
  /** committed: payment signed and sent (counted against the cap even if the miner then failed). */
  status: "committed" | "refused";
  reason?: string;
}

export class Budget {
  entries: SpendEntry[] = [];
  readonly capUsd: number;
  readonly perAskUsd: number;
  constructor(
    readonly path: string | null,
    capUsd = HARD_CAP_USD,
    perAskUsd = HARD_PER_ASK_USD,
    private now = () => new Date(),
  ) {
    // Caps can be lowered from the environment, never raised.
    this.capUsd = Math.min(capUsd, HARD_CAP_USD);
    this.perAskUsd = Math.min(perAskUsd, HARD_PER_ASK_USD);
    if (path && existsSync(path)) this.entries = JSON.parse(readFileSync(path, "utf8")).entries ?? [];
  }
  get committed(): number {
    return round(this.entries.filter((e) => e.status === "committed").reduce((a, e) => a + e.quoteUsd, 0));
  }
  /** The gate askPaid calls with the quote, before signing. Null approves (and commits); a string refuses. */
  approve(task: string, minerId: string, quoteUsd: number): string | null {
    let reason: string | null = null;
    if (!(quoteUsd >= 0)) reason = "unreadable quote";
    else if (quoteUsd > this.perAskUsd + 1e-9) reason = `quote $${quoteUsd} is above the $${this.perAskUsd} per-ask cap`;
    else if (this.committed + quoteUsd > this.capUsd + 1e-9) reason = `total cap $${this.capUsd} reached ($${this.committed} committed)`;
    this.entries.push({ at: this.now().toISOString(), task, minerId, quoteUsd, status: reason ? "refused" : "committed", ...(reason ? { reason } : {}) });
    this.save();
    return reason;
  }
  save() {
    if (this.path) writeFileSync(this.path, JSON.stringify({ capUsd: this.capUsd, perAskUsd: this.perAskUsd, committedUsd: this.committed, entries: this.entries }, null, 1));
  }
}

export const round = (x: number) => Math.round(x * 1e6) / 1e6;
