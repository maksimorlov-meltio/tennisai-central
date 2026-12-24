import { describe, expect, it } from "vitest";
import { playerProgress, quietMembers, sortMembers } from "@/lib/roster/progress";
import type { MatchView, TeamMemberOverview, TrainingSession } from "@/types";

const NOW = new Date("2026-12-23T12:00:00.000Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const session = (days: number, over: Partial<TrainingSession> = {}): TrainingSession => ({
  id: `s${days}`, title: "S", trainingType: "individual", coachId: "c1", playerIds: ["p1"], startDate: ago(days), endDate: ago(days), createdAt: ago(99), ...over,
});
const felt = (days: number, energyLevel: number, feeling: "good" | "bad", submittedBy = "p1") =>
  session(days, { playerIds: ["p1", "p2"], sessionCheckIns: [{ feeling, energyLevel, tags: [], submittedAt: ago(days), submittedBy }] });
const match = (days: number, result?: "win" | "loss") => ({ id: `m${days}`, playerId: "p1", date: ago(days), result }) as MatchView;

describe("playerProgress", () => {
  it("puts each record in its own 28 days, and leaves out older and future ones", () => {
    const { current, previous } = playerProgress("p1", [session(1), session(28), session(29), session(56), session(57), session(-1)], [match(3, "win"), match(4), match(30, "loss"), match(-2, "win")], NOW);
    expect([current.sessions, previous.sessions]).toEqual([2, 2]);
    expect(current.matches).toEqual({ played: 2, won: 1, lost: 0 });
    expect(previous.matches).toEqual({ played: 1, won: 0, lost: 1 });
  });

  it("averages energy from three answers up, and not from two", () => {
    const two = [felt(1, 2, "bad"), felt(2, 4, "good")];
    expect(playerProgress("p1", two, [], NOW).current).toMatchObject({ answers: 2, energy: null });
    expect(playerProgress("p1", [...two, felt(3, 3, "good")], [], NOW).current).toMatchObject({ answers: 3, energy: 3, goodOrGreat: 2 });
  });

  it("counts each player's own answer on a shared session", () => {
    const both = session(1, {
      playerIds: ["p1", "p2"],
      sessionCheckIns: [
        { feeling: "good", energyLevel: 5, tags: [], submittedBy: "p1" },
        { feeling: "bad", energyLevel: 1, tags: [], submittedBy: "p2" },
      ],
    });
    expect(playerProgress("p1", [both], [], NOW).current).toMatchObject({ answers: 1, goodOrGreat: 1 });
    expect(playerProgress("p2", [both], [], NOW).current).toMatchObject({ answers: 1, goodOrGreat: 0 });
  });

  it("does not count a team-mate's feedback, or a called-off session", () => {
    const { current } = playerProgress("p1", [felt(1, 1, "bad", "p2"), session(2, { status: "cancelled" })], [], NOW);
    expect(current).toMatchObject({ sessions: 1, answers: 0 });
  });

  it("counts late as there, and an unmarked session as no mark", () => {
    const marked = (days: number, status?: "late" | "excused") => session(days, { attendance: [{ playerId: "p1", status }] as TrainingSession["attendance"] });
    expect(playerProgress("p1", [marked(1, "late"), marked(2, "excused"), marked(3)], [], NOW).current).toMatchObject({ attended: 1, marked: 2 });
  });
});

const member = (id: string, days: number | null, over: Partial<TeamMemberOverview> = {}): TeamMemberOverview => ({
  id, firstName: id, lastName: "", lastLogged: days === null ? null : { at: ago(days), kind: "match" },
  sessions: 0, attendance: { attended: 0, marked: 0 }, matches: { played: 0, won: 0, lost: 0 }, strings: { due: 0, ok: 0, unknown: 0 }, ...over,
});

describe("team members", () => {
  it("quiet: a week or more, never-logged first, then the longest silence", () => {
    expect(quietMembers([member("a", 6), member("b", 7), member("c", null), member("d", 40)], NOW).map((m) => m.id)).toEqual(["c", "d", "b"]);
  });

  it("sorts by who needs the coach", () => {
    const all = [member("b", 1, { sessions: 4 }), member("a", 3, { sessions: 9, strings: { due: 1, ok: 0, unknown: 0 } }), member("c", null, { sessions: 1 })];
    const ids = (sort: Parameters<typeof sortMembers>[1]) => sortMembers(all, sort).map((m) => m.id).join("");
    expect([ids("lastLogged"), ids("name"), ids("sessions"), ids("strings")]).toEqual(["cab", "abc", "cba", "abc"]);
  });
});
