import { describe, expect, it } from "vitest";
import { summariseTeam, windowsAt, type TeamFacts } from "./overview";

const NOW = new Date("2026-12-23T12:00:00.000Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const run = (over: Partial<TeamFacts>) =>
  summariseTeam({ teamId: "t1", playerIds: ["p1", "p2"], windows: windowsAt(NOW), sessions: [], matches: [], setups: [], ...over });
const session = (days: number, marks: Record<string, string | null>, teamId: string | null = "t1") => ({
  startDate: daysAgo(days),
  teamId,
  participants: Object.entries(marks).map(([playerId, attendance]) => ({ playerId, attendance })),
});

describe("summariseTeam", () => {
  it("splits team sessions into the last 28 days and the 28 before, and ignores anything else", () => {
    const { current, previous } = run({
      sessions: [session(1, { p1: null }), session(27, { p1: null }), session(29, { p1: null }), session(57, { p1: null }), session(-1, { p1: null })],
    });
    expect([current.sessions, previous.sessions]).toEqual([2, 1]);
  });

  it("late counts as there, excused does not, and an unmarked player is not a mark", () => {
    const { current } = run({ sessions: [session(2, { p1: "late", p2: "excused" }), session(3, { p1: "present", p2: null }), session(4, { p1: null, p2: null })] });
    expect(current).toMatchObject({ sessions: 3, registers: 2, attendance: { attended: 2, marked: 3 } });
  });

  it("a member's sessions include their individual ones; the group's do not", () => {
    const { current, members } = run({ sessions: [session(2, { p1: "present" }, null), session(3, { p1: "absent" })] });
    expect(current.sessions).toBe(1);
    expect(members.get("p1")).toMatchObject({ sessions: 2, attendance: { attended: 1, marked: 2 } });
    expect(members.get("p2")).toMatchObject({ sessions: 0, attendance: { attended: 0, marked: 0 } });
  });

  it("someone who is not a member is in no number, even if their rows arrive", () => {
    const { current, members } = run({
      sessions: [session(2, { gone: "present" }), session(3, { p1: "absent", gone: "present" })],
      matches: [{ playerId: "gone", date: daysAgo(1), result: "win" }],
      setups: [{ playerId: "gone", racketItemId: "r9", strungAt: daysAgo(9) }],
    });
    expect(current).toEqual({ sessions: 1, registers: 1, attendance: { attended: 0, marked: 1 }, matches: { played: 0, won: 0, lost: 0 } });
    expect(members.has("gone")).toBe(false);
  });

  it("a match with no result is played, not lost", () => {
    const { current, previous, members } = run({
      matches: [
        { playerId: "p1", date: daysAgo(1), result: "win" },
        { playerId: "p1", date: daysAgo(2), result: null },
        { playerId: "p2", date: daysAgo(40), result: "loss" },
      ],
    });
    expect(current.matches).toEqual({ played: 2, won: 1, lost: 0 });
    expect(previous.matches).toEqual({ played: 1, won: 0, lost: 1 });
    expect(members.get("p2")!.matches.played).toBe(0);
  });

  it("strings: due by the shared rule, unknown without history, and an empty frame is not counted", () => {
    const worn = (hours: number) => ({ playerId: "p1", racketItemId: "r1", strungAt: daysAgo(90), retiredAt: daysAgo(60), retiredReason: "broke", hoursPlayed: hours });
    const { members } = run({
      setups: [
        worn(10), worn(12), { playerId: "p1", racketItemId: "r1", strungAt: daysAgo(20), hoursPlayed: 14 },
        { playerId: "p1", racketItemId: "r2", strungAt: daysAgo(20), hoursPlayed: 14 },
        { playerId: "p1", racketItemId: "r3", strungAt: daysAgo(90), retiredAt: daysAgo(1), retiredReason: "broke" },
      ],
    });
    expect(members.get("p1")!.strings).toEqual({ due: 1, ok: 0, unknown: 1 });
    expect(members.get("p2")!.strings).toEqual({ due: 0, ok: 0, unknown: 0 });
  });
});
