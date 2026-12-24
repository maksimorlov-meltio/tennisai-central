// ============================================================
// Facts for the coach's one page on a player. Pure and free of i18n, like
// nextUp.ts beside it: these return what the records say, or null.
// ============================================================

import type { CoachPlayer, ConnectedPlayer, PlayerSessionFeedback, StringSetup, TrainingSession } from "@/types";

const DAY_MS = 86_400_000;

/**
 * The coach's players from both sources: accepted connections, then anyone the
 * server lists who has no connection (assigned by an academy). An assigned
 * player has no connection date, so `connectedSince` is empty, not invented.
 */
export function mergeRoster(connected: readonly ConnectedPlayer[], roster: readonly CoachPlayer[] = []): ConnectedPlayer[] {
  const known = new Set(connected.map((p) => p.id));
  return [
    ...connected,
    ...roster
      .filter((p) => !known.has(p.id))
      .map((p) => ({
        id: p.id,
        playerPublicId: p.playerPublicId,
        firstName: p.firstName,
        lastName: p.lastName,
        connectedSince: "",
      })),
  ];
}

/** Sessions this player was in that have ended and were not called off, newest first. */
export function pastSessionsOf(playerId: string, trainings: readonly TrainingSession[], now: Date): TrainingSession[] {
  return trainings
    .filter((s) => s.playerIds.includes(playerId) && s.status !== "cancelled" && new Date(s.endDate).getTime() <= now.getTime())
    .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
}

/** Every check-in the server sent for a session that has something to show. */
export function checkInsOf(session: TrainingSession): PlayerSessionFeedback[] {
  return (session.sessionCheckIns ?? [])
    .filter((c) => c.feeling !== undefined && c.energyLevel !== undefined)
    .map((c) => ({ ...c, tags: c.tags ?? [] }));
}

/**
 * This player's own word on a session, or null. Showing anyone else's under
 * their name would put words in a teenager's mouth, so it counts only when
 * signed by this player, or unsigned on a session nobody else was in.
 */
export function feedbackBy(playerId: string, session: TrainingSession): PlayerSessionFeedback | null {
  const alone = session.playerIds.length === 1 && session.playerIds[0] === playerId;
  return checkInsOf(session).find((c) => (c.submittedBy ? c.submittedBy === playerId : alone)) ?? null;
}

/** Whole calendar days since the racket was strung, or null for a bad or future date. */
export function stringAgeDays(setup: Pick<StringSetup, "strungAt">, now: Date): number | null {
  const strung = new Date(setup.strungAt);
  if (!Number.isFinite(strung.getTime())) return null;
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(strung)) / DAY_MS);
  return days < 0 ? null : days;
}
