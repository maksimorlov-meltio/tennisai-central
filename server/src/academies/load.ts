// ============================================================================
// Coach load — how much each of an academy's coaches is doing for the academy.
//
// What leaves this module is counts and hours per coach, nothing else. The
// queries select only who coaches, when it starts and when it ends; titles,
// notes, places and participants are never read.
//
// WHAT COUNTS
//   * A training the coach owns with at least one of the academy's joined
//     players in it, or a "training" calendar event the coach put on one of
//     those players' schedules (an approved training request is one of these).
//   * Cancelled ones do not count. The register is not consulted: a session
//     that was not called off is time the coach set aside.
//   * A coach's work with people outside the academy does NOT count. It is not
//     the academy's, and counting it would tell an admin about non-members.
//
// A "session" is one distinct start-and-end slot per coach, so a group of four
// (or the same slot entered as both a training and a calendar event) is one.
// Hours are the time covered by those slots, overlaps counted once. A session
// belongs to the window its start falls in; windows are rolling 24-hour days.
// ============================================================================

import { prisma } from "../db";
import { expandRecurrence, type PresentedEvent } from "../calendar/recurrence";
import { COACHING_ROLES, JOINED_MEMBERSHIP } from "./membership";

const DAY = 24 * 60 * 60 * 1000;

export interface Slot {
  start: number;
  end: number;
}

export interface Volume {
  sessions: number;
  hours: number;
}

export interface LoadFigures {
  assignedPlayers: number;
  last7: Volume;
  last28: Volume;
  next7: Volume;
}

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

/** Distinct slots starting in [from, to), and the time they cover. */
export function volume(slots: readonly Slot[], from: number, to: number): Volume {
  const distinct = new Map<string, Slot>();
  for (const s of slots) {
    if (s.start >= from && s.start < to) distinct.set(`${s.start}-${s.end}`, s);
  }
  let covered = 0;
  let until = -Infinity;
  for (const s of [...distinct.values()].sort((a, b) => a.start - b.start)) {
    covered += Math.max(0, s.end - Math.max(s.start, until));
    until = Math.max(until, s.end);
  }
  return { sessions: distinct.size, hours: oneDecimal(covered / (60 * 60 * 1000)) };
}

function average(rows: readonly LoadFigures[]): LoadFigures | null {
  if (!rows.length) return null;
  const mean = (pick: (r: LoadFigures) => number) => oneDecimal(rows.reduce((sum, r) => sum + pick(r), 0) / rows.length);
  const of = (key: "last7" | "last28" | "next7"): Volume => ({
    sessions: mean((r) => r[key].sessions),
    hours: mean((r) => r[key].hours),
  });
  return { assignedPlayers: mean((r) => r.assignedPlayers), last7: of("last7"), last28: of("last28"), next7: of("next7") };
}

export async function academyCoachLoad(academyId: string, now: Date) {
  const members = await prisma.academyMembership.findMany({
    where: { academyId, ...JOINED_MEMBERSHIP },
    select: { userId: true, role: true, user: { select: { role: true } } },
  });
  const coachIds = members
    .filter((m) => COACHING_ROLES.includes(m.role) && m.user.role === "coach")
    .map((m) => m.userId);
  const playerIds = members.filter((m) => m.role === "player").map((m) => m.userId);

  const t = now.getTime();
  const anyone = coachIds.length > 0 && playerIds.length > 0;

  const [assignments, trainings, events] = anyone
    ? await Promise.all([
        prisma.coachAssignment.findMany({
          where: { status: "active", coachId: { in: coachIds }, playerId: { in: playerIds } },
          select: { coachId: true },
        }),
        prisma.training.findMany({
          where: {
            coachId: { in: coachIds },
            status: { not: "cancelled" },
            startDate: { gte: new Date(t - 28 * DAY), lt: new Date(t + 7 * DAY) },
            participants: { some: { playerId: { in: playerIds } } },
          },
          select: { coachId: true, startDate: true, endDate: true },
        }),
        // No date filter: a repeating event's occurrences exist only as a rule.
        prisma.calendarEvent.findMany({
          where: { type: "training", createdBy: { in: coachIds }, playerId: { in: playerIds } },
          select: { id: true, createdBy: true, state: true, startDate: true, endDate: true, recurrence: true },
        }),
      ])
    : [[], [], []];

  const slots = new Map<string, Slot[]>(coachIds.map((id) => [id, []]));
  for (const row of trainings) {
    slots.get(row.coachId)?.push({ start: row.startDate.getTime(), end: row.endDate.getTime() });
  }
  for (const e of events) {
    // Filtered here because `state` is nullable, and SQL "not equal" drops nulls.
    if (e.state === "cancelled" || !e.createdBy) continue;
    const presented: PresentedEvent = {
      id: e.id,
      startDate: e.startDate.toISOString(),
      endDate: e.endDate.toISOString(),
      recurrence: (e.recurrence ?? null) as PresentedEvent["recurrence"],
    };
    for (const occ of expandRecurrence(presented, now)) {
      slots.get(e.createdBy)?.push({ start: Date.parse(occ.startDate), end: Date.parse(occ.endDate) });
    }
  }

  const coaches = coachIds.map((coachId) => {
    const own = slots.get(coachId) ?? [];
    return {
      coachId,
      assignedPlayers: assignments.filter((a) => a.coachId === coachId).length,
      last7: volume(own, t - 7 * DAY, t),
      last28: volume(own, t - 28 * DAY, t),
      next7: volume(own, t, t + 7 * DAY),
    };
  });

  return { coaches, average: average(coaches) };
}
