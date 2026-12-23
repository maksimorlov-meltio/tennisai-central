// ============================================================================
// TennisAI — how long a set lasts in this racket, and whether it is due
//
// One definition, used by the strings engine (the interval it quotes), by the
// string log (the "due" state on the racket) and by the reminder. Three copies
// would drift, and a reminder that disagrees with the page is worse than none.
//
// The interval is the player's OWN: the average hours at which sets in this
// frame broke or went dead. Sets taken out for another reason (switched, other)
// say nothing about how long strings last, so they count only when there are
// not yet two that broke or died. With fewer than two finished sets with hours
// there is no interval and nothing is ever "due" — no number is invented.
//
// Pure: no Prisma, no clock.
// ============================================================================

import { mean } from "./types";

/** Finished sets with hours needed before an interval is quoted. */
export const CADENCE_MIN_JOBS = 2;

export interface DatedSet {
  strungAt: Date | string;
  retiredAt?: Date | string | null;
  retiredReason?: string | null;
  hoursPlayed?: number | null;
}

export interface Cadence {
  hours: number;
  /** How many finished sets it is based on. */
  jobs: number;
  /** True when some finished sets were left out because they neither broke nor died. */
  onlyWornOut: boolean;
}

export function cadenceOf(history: readonly DatedSet[]): Cadence | null {
  const finished = history.filter((s) => s.retiredAt && (s.hoursPlayed ?? 0) > 0);
  const wornOut = finished.filter((s) => s.retiredReason === "broke" || s.retiredReason === "dead");
  const used = wornOut.length >= CADENCE_MIN_JOBS ? wornOut : finished;
  if (used.length < CADENCE_MIN_JOBS) return null;
  // At least one hour, so rounding can never make a brand-new set "due".
  const hours = Math.max(1, Math.round(mean(used.map((s) => s.hoursPlayed!))!));
  return { hours, jobs: used.length, onlyWornOut: used.length < finished.length };
}

/** The set in the frame now: not retired, most recently strung. */
export function currentSetOf<T extends DatedSet>(history: readonly T[]): T | null {
  let latest: T | null = null;
  for (const s of history) {
    if (s.retiredAt) continue;
    if (!latest || new Date(s.strungAt) >= new Date(latest.strungAt)) latest = s;
  }
  return latest;
}

export interface RestringStatus {
  /** `unknown` = no interval yet, or no hours logged on the current set. */
  state: "due" | "ok" | "unknown";
  dueAtHours?: number;
  basedOnJobs?: number;
}

/** `history` is every job on ONE frame. */
export function restringStatus(history: readonly DatedSet[]): RestringStatus {
  const cadence = cadenceOf(history);
  if (!cadence) return { state: "unknown" };
  const known = { dueAtHours: cadence.hours, basedOnJobs: cadence.jobs };
  const hours = currentSetOf(history)?.hoursPlayed;
  if (hours === undefined || hours === null) return { state: "unknown", ...known };
  return { state: hours >= cadence.hours ? "due" : "ok", ...known };
}
