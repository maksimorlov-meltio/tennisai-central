// ============================================================
// TennisAI — What a set score says (PURE module, no I/O)
//
// The server's half of one rule set. The forms use the client copy
// (src/components/matches/setScores.ts) to fill in win or loss while the player
// types; this copy reads the same answer from matches that were stored without
// one. The two test files share the same table of scores — change both.
// ============================================================

export interface SetScore {
  player: number;
  opponent: number;
  tiebreak?: string;
}

/** Defensive read of the `scoreSets` JSON column: a bad entry is skipped, never a crash. */
export function readScoreSets(value: unknown): SetScore[] {
  if (!Array.isArray(value)) return [];
  const sets: SetScore[] = [];
  for (const entry of value as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { player, opponent, tiebreak } = entry as Record<string, unknown>;
    if (typeof player !== "number" || typeof opponent !== "number") continue;
    sets.push({ player, opponent, ...(typeof tiebreak === "string" ? { tiebreak } : {}) });
  }
  return sets;
}

/** Is this a score a set can END on? Regular, fast4, pro set, or match tie-break. */
export function isFinishedSet(set: SetScore, index: number): boolean {
  const high = Math.max(set.player, set.opponent);
  const low = Math.min(set.player, set.opponent);
  if (high === 1) return low === 0 && index >= 2; // a deciding tie-break written 1-0
  if (high === 7) return low === 5 || low === 6;
  if (high === 9) return low === 7 || low === 8;
  return (high === 4 || high === 6 || high === 8 || high >= 10) && high - low >= 2;
}

/**
 * A match tie-break played instead of a set: its points are not games. A side
 * on 10 or more is taken as one, which also leaves out a very long advantage set.
 */
export function isMatchTieBreak(set: SetScore, index: number): boolean {
  const high = Math.max(set.player, set.opponent);
  return high >= 10 || (high === 1 && isFinishedSet(set, index));
}

/** A finished set decided by a tie-break: 7-6, 9-8, or a match tie-break. */
export function isTieBreakSet(set: SetScore, index: number): boolean {
  if (!isFinishedSet(set, index)) return false;
  const high = Math.max(set.player, set.opponent);
  const low = Math.min(set.player, set.opponent);
  return isMatchTieBreak(set, index) || ((high === 7 || high === 9) && high - low === 1);
}

/**
 * Win or loss, when the score alone says so: every set finished and one side
 * ahead on sets. Anything else (3-2, one set each, retired mid-set) is null.
 */
export function resultFromSets(sets: readonly SetScore[]): "win" | "loss" | null {
  if (sets.length === 0 || !sets.every(isFinishedSet)) return null;
  const won = sets.filter((s) => s.player > s.opponent).length;
  const lost = sets.length - won;
  return won === lost ? null : won > lost ? "win" : "loss";
}

/** Whether the last set decided the match: finished, and sets were level before it. */
export function decidingSet(sets: readonly SetScore[]): SetScore | null {
  if (sets.length < 3 || !sets.every(isFinishedSet)) return null;
  const before = sets.slice(0, -1);
  const won = before.filter((s) => s.player > s.opponent).length;
  return won * 2 === before.length ? sets[sets.length - 1] : null;
}

/**
 * The result of a match: what was recorded, else what the finished score says.
 * `fromScore` marks the second kind, so every screen can say so.
 */
export function effectiveResult(row: { result?: string | null; scoreSets?: readonly SetScore[] }): {
  result: "win" | "loss" | null;
  fromScore: boolean;
} {
  if (row.result === "win" || row.result === "loss") return { result: row.result, fromScore: false };
  const result = resultFromSets(row.scoreSets ?? []);
  return { result, fromScore: result !== null };
}
