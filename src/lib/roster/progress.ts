// ============================================================
// Change over time, for one player and for a group: this 28 days beside the 28
// before. Pure and free of i18n, like playerFile.ts beside it.
//
// Counts are always true, so they are always given. An average or an
// attendance figure over one session says nothing about a month, so those have
// a minimum, and below it the answer is null: "not enough data yet".
// ============================================================
import type { MatchCount, MatchView, TeamMemberOverview, TrainingSession } from "@/types";
import { feedbackBy, pastSessionsOf } from "./playerFile";

const DAY_MS = 86_400_000;
export const PERIOD_DAYS = 28;
/** Sessions with a mark before attendance is compared between periods. */
export const MIN_REGISTERS = 2;
/** Answers from the player before their energy is averaged. */
export const MIN_ANSWERS = 3;
/** The brief reads "who has not logged" once a week. */
export const QUIET_DAYS = 7;

export interface PlayerPeriod {
  sessions: number;
  attended: number;
  marked: number;
  /** Sessions this player themselves gave feedback on. */
  answers: number;
  /** Mean of their energy answers, or null below MIN_ANSWERS. */
  energy: number | null;
  goodOrGreat: number;
  matches: MatchCount;
}

export interface PlayerProgress {
  current: PlayerPeriod;
  previous: PlayerPeriod;
  /** Start of the current period: "before" means before this. */
  since: Date;
}

/** Null: the date is unreadable, in the future, or older than both periods. */
function periodOf(iso: string, now: Date): "current" | "previous" | null {
  const age = now.getTime() - new Date(iso).getTime();
  if (!(age >= 0)) return null;
  if (age <= PERIOD_DAYS * DAY_MS) return "current";
  return age <= 2 * PERIOD_DAYS * DAY_MS ? "previous" : null;
}

export function playerProgress(
  playerId: string,
  trainings: readonly TrainingSession[],
  matches: readonly MatchView[],
  now: Date,
): PlayerProgress {
  const sessions = pastSessionsOf(playerId, trainings, now);
  const build = (period: "current" | "previous"): PlayerPeriod => {
    const own = sessions.filter((s) => periodOf(s.startDate, now) === period);
    const marks = own.map((s) => s.attendance?.find((a) => a.playerId === playerId)?.status).filter(Boolean);
    const feedback = own.map((s) => feedbackBy(playerId, s)).filter((f) => f !== null);
    const played = matches.filter((m) => m.playerId === playerId && periodOf(m.date, now) === period);
    return {
      sessions: own.length,
      attended: marks.filter((m) => m === "present" || m === "late").length,
      marked: marks.length,
      answers: feedback.length,
      energy: feedback.length >= MIN_ANSWERS ? feedback.reduce((sum, f) => sum + f.energyLevel, 0) / feedback.length : null,
      goodOrGreat: feedback.filter((f) => f.feeling === "good" || f.feeling === "great").length,
      matches: {
        played: played.length,
        won: played.filter((m) => m.result === "win").length,
        lost: played.filter((m) => m.result === "loss").length,
      },
    };
  };
  return { current: build("current"), previous: build("previous"), since: new Date(now.getTime() - PERIOD_DAYS * DAY_MS) };
}

/** Nothing logged for a week or more, longest silence first; never logged leads. */
export function quietMembers<T extends Pick<TeamMemberOverview, "lastLogged">>(members: readonly T[], now: Date): T[] {
  return byLastLogged(members).filter(
    (m) => !m.lastLogged || now.getTime() - new Date(m.lastLogged.at).getTime() >= QUIET_DAYS * DAY_MS,
  );
}

export const MEMBER_SORTS = ["lastLogged", "name", "sessions", "strings"] as const;
export type MemberSort = (typeof MEMBER_SORTS)[number];

function byLastLogged<T extends Pick<TeamMemberOverview, "lastLogged">>(members: readonly T[]): T[] {
  const at = (m: T) => (m.lastLogged ? new Date(m.lastLogged.at).getTime() : -Infinity);
  return [...members].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));
}

/** Whoever needs the coach first. There is deliberately no sort by results. */
export function sortMembers(members: readonly TeamMemberOverview[], sort: MemberSort): TeamMemberOverview[] {
  const named = [...members].sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  if (sort === "lastLogged") return byLastLogged(named);
  if (sort === "sessions") return named.sort((a, b) => a.sessions - b.sessions);
  if (sort === "strings") return named.sort((a, b) => b.strings.due - a.strings.due);
  return named;
}
