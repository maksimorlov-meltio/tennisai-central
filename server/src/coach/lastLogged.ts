// ============================================================================
// The newest thing each player logged themselves. Pure: no Prisma, no clock.
//
// A fact counts only when its author IS the player it is about, and its moment
// is real: a missing, unparseable or future timestamp is skipped rather than
// shown. A player with nothing left is absent from the result, which the
// client renders as "nothing logged yet" — never as a guessed date.
// ============================================================================

export type LoggedKind = "session_feedback" | "match" | "match_note" | "expense" | "equipment" | "stringing";

export interface LoggedFact {
  playerId: string;
  authorId: string;
  at: Date | null | undefined;
  kind: LoggedKind;
}

export interface LastLogged {
  /** ISO instant the record was written. */
  at: string;
  kind: LoggedKind;
}

export function latestPerPlayer(facts: readonly LoggedFact[], now: Date): Map<string, LastLogged> {
  const best = new Map<string, { ms: number; kind: LoggedKind }>();
  for (const f of facts) {
    if (!f.playerId || f.authorId !== f.playerId || !f.at) continue;
    const ms = f.at.getTime();
    if (!Number.isFinite(ms) || ms > now.getTime()) continue;
    const current = best.get(f.playerId);
    if (!current || ms > current.ms) best.set(f.playerId, { ms, kind: f.kind });
  }
  return new Map([...best].map(([id, b]) => [id, { at: new Date(b.ms).toISOString(), kind: b.kind }]));
}
