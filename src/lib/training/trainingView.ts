// What the Trainings page opens on, and what "to review" means. Pure.

import { nudgeSession } from "@/lib/sessionCheckIn";
import type { TrainingSession, UserRole } from "@/types";

export type TrainingView = "upcoming" | "past" | "all";

const hasEnded = (s: TrainingSession, now: Date) => new Date(s.endDate).getTime() < now.getTime();

/** A finished session the coach has not written up. A cancelled one never happened. */
export function needsReview(session: TrainingSession, now: Date): boolean {
  return session.status !== "cancelled" && !session.review && hasEnded(session, now);
}

/**
 * The tab to open when the address does not ask for one.
 *
 *  1. Something waits on this person → Past. For a coach: any session to
 *     review (the menu badge). For a player: the latest session, for a few
 *     days, while it has no check-in — the same rule as the home screen, so an
 *     ignored one stops coming back.
 *  2. Otherwise Upcoming, if there is anything in it.
 *  3. Otherwise Past, if there is anything at all: never an empty tab while
 *     the other one has sessions.
 */
export function defaultTrainingView(
  trainings: readonly TrainingSession[],
  role: UserRole,
  userId: string,
  now: Date,
): TrainingView {
  const waiting =
    role === "coach"
      ? trainings.some((s) => needsReview(s, now))
      : role === "player" && nudgeSession(userId, trainings, now) !== null;
  if (waiting) return "past";
  if (trainings.some((s) => !hasEnded(s, now))) return "upcoming";
  return trainings.length > 0 ? "past" : "upcoming";
}
