// ============================================================================
// The group at a glance: counts of what was recorded, over the last 28 days and
// the 28 before. Pure: no Prisma, no clock.
//
// "Progress of a group" here is participation: sessions run, who turned up,
// matches played. It is not a level or a score. Nothing recorded today can
// support one: a team win rate mostly says who they drew, and check-ins are
// each player's own word about one session, not a measure of the group.
//
// Counts only, never percentages, and never a judgement: the client decides
// whether there is enough behind a pair of counts to put them side by side.
// ============================================================================

import { currentSetOf, restringStatus, type DatedSet } from "../recommend/restringDue";

export const WINDOW_DAYS = 28;
const DAY_MS = 86_400_000;

export interface Windows {
  now: Date;
  current: { from: Date };
  previous: { from: Date };
}

export function windowsAt(now: Date): Windows {
  return {
    now,
    current: { from: new Date(now.getTime() - WINDOW_DAYS * DAY_MS) },
    previous: { from: new Date(now.getTime() - 2 * WINDOW_DAYS * DAY_MS) },
  };
}

export interface AttendanceCount {
  /** Present or late. */
  attended: number;
  /** Every mark, excused absences included. Unmarked is not a mark. */
  marked: number;
}

export interface MatchCount {
  played: number;
  won: number;
  lost: number;
}

export interface GroupWindow {
  /** Sessions created for THIS team with at least one current member in them. */
  sessions: number;
  /** How many of those had the register taken for at least one current member. */
  registers: number;
  attendance: AttendanceCount;
  matches: MatchCount;
}

export interface MemberSummary {
  /** Every session this coach ran with the player, team or not. */
  sessions: number;
  attendance: AttendanceCount;
  matches: MatchCount;
  /** Rackets with a set in them now, by whether that set is due. */
  strings: { due: number; ok: number; unknown: number };
}

export interface TeamFacts {
  teamId: string;
  /** Linked members only. Rows about anybody else are ignored. */
  playerIds: readonly string[];
  windows: Windows;
  sessions: readonly {
    startDate: Date;
    teamId: string | null;
    participants: readonly { playerId: string; attendance: string | null }[];
  }[];
  matches: readonly { playerId: string; date: Date; result: string | null }[];
  setups: readonly (DatedSet & { playerId: string; racketItemId: string })[];
}

const noMatches = (): MatchCount => ({ played: 0, won: 0, lost: 0 });
const noAttendance = (): AttendanceCount => ({ attended: 0, marked: 0 });
const emptyWindow = (): GroupWindow => ({ sessions: 0, registers: 0, attendance: noAttendance(), matches: noMatches() });

function countMark(into: AttendanceCount, mark: string | null) {
  if (!mark) return;
  into.marked += 1;
  if (mark === "present" || mark === "late") into.attended += 1;
}

function countMatch(into: MatchCount, result: string | null) {
  into.played += 1;
  if (result === "win") into.won += 1;
  if (result === "loss") into.lost += 1;
}

export function summariseTeam(facts: TeamFacts) {
  const { windows } = facts;
  const current = emptyWindow();
  const previous = emptyWindow();
  const members = new Map<string, MemberSummary>(
    facts.playerIds.map((id) => [
      id,
      { sessions: 0, attendance: noAttendance(), matches: noMatches(), strings: { due: 0, ok: 0, unknown: 0 } },
    ]),
  );

  const windowOf = (at: Date): GroupWindow | null => {
    if (at > windows.now || at < windows.previous.from) return null;
    return at >= windows.current.from ? current : previous;
  };

  for (const session of facts.sessions) {
    const window = windowOf(session.startDate);
    const present = session.participants.filter((p) => members.has(p.playerId));
    if (!window || present.length === 0) continue;

    if (session.teamId === facts.teamId) {
      window.sessions += 1;
      if (present.some((p) => p.attendance)) window.registers += 1;
      for (const p of present) countMark(window.attendance, p.attendance);
    }
    if (window === current) {
      for (const p of present) {
        const member = members.get(p.playerId)!;
        member.sessions += 1;
        countMark(member.attendance, p.attendance);
      }
    }
  }

  for (const match of facts.matches) {
    const window = windowOf(match.date);
    const member = members.get(match.playerId);
    if (!window || !member) continue;
    countMatch(window.matches, match.result);
    if (window === current) countMatch(member.matches, match.result);
  }

  const frames = new Map<string, TeamFacts["setups"][number][]>();
  for (const setup of facts.setups) {
    const frame = frames.get(setup.racketItemId);
    if (frame) frame.push(setup);
    else frames.set(setup.racketItemId, [setup]);
  }
  for (const history of frames.values()) {
    const member = members.get(history[0].playerId);
    // A frame with no strings in it has nothing to be due.
    if (!member || !currentSetOf(history)) continue;
    member.strings[restringStatus(history).state] += 1;
  }

  return { windowDays: WINDOW_DAYS, current, previous, members };
}
