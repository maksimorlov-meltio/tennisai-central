import { describe, expect, it } from "vitest";
import { feedbackBy, mergeRoster, pastSessionsOf, stringAgeDays } from "@/lib/roster/playerFile";
import type { CoachPlayer, ConnectedPlayer, TrainingSession } from "@/types";

const NOW = new Date(2026, 11, 23, 12);

function session(over: Partial<TrainingSession>): TrainingSession {
  return {
    id: "s", title: "Session", trainingType: "individual", coachId: "c1", playerIds: ["p1"],
    startDate: new Date(2026, 11, 20, 17).toISOString(), endDate: new Date(2026, 11, 20, 18).toISOString(),
    createdAt: "2026-12-01T00:00:00.000Z", ...over,
  };
}
const said = (submittedBy?: string) => ({ feeling: "good" as const, energyLevel: 4, tags: [], submittedAt: "2026-12-20T19:00:00Z", submittedBy });

describe("mergeRoster", () => {
  it("adds an assigned player without inventing a connection date, and never lists anyone twice", () => {
    const connected: ConnectedPlayer[] = [{ id: "p1", playerPublicId: "A", firstName: "Sam", lastName: "One", connectedSince: "2026-01-01" }];
    const roster: CoachPlayer[] = [
      { id: "p1", playerPublicId: "A", firstName: "Sam", lastName: "One", lastLogged: null },
      { id: "p2", playerPublicId: "B", firstName: "Ana", lastName: "Two", lastLogged: null },
    ];
    const out = mergeRoster(connected, roster);
    expect(out.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(out[1].connectedSince).toBe("");
  });
});

describe("pastSessionsOf", () => {
  it("is this player's finished, uncancelled sessions, newest first", () => {
    const old = session({ id: "old", startDate: new Date(2026, 10, 1).toISOString(), endDate: new Date(2026, 10, 1, 1).toISOString() });
    const out = pastSessionsOf("p1", [
      old,
      session({ id: "recent" }),
      session({ id: "off", status: "cancelled" }),
      session({ id: "other", playerIds: ["p2"] }),
      session({ id: "future", endDate: new Date(2026, 11, 30).toISOString() }),
    ], NOW);
    expect(out.map((s) => s.id)).toEqual(["recent", "old"]);
  });
});

describe("feedbackBy", () => {
  it("never credits one player's words on a team session to another", () => {
    const team = session({ playerIds: ["p1", "p2"], sessionCheckIns: [said("p2")] });
    expect(feedbackBy("p1", team)).toBeNull();
    expect(feedbackBy("p2", team)?.feeling).toBe("good");
  });
  it("finds each player's own among several on one session", () => {
    const team = session({ playerIds: ["p1", "p2"], sessionCheckIns: [said("p1"), { ...said("p2"), feeling: "good", energyLevel: 1 }] });
    expect(feedbackBy("p1", team)?.energyLevel).toBe(4);
    expect(feedbackBy("p2", team)?.energyLevel).toBe(1);
    expect(feedbackBy("p3", team)).toBeNull();
  });
  it("takes an unsigned answer only when nobody else was there", () => {
    expect(feedbackBy("p1", session({ sessionCheckIns: [said()] }))).not.toBeNull();
    expect(feedbackBy("p1", session({ playerIds: ["p1", "p2"], sessionCheckIns: [said()] }))).toBeNull();
  });
});

describe("stringAgeDays", () => {
  it("counts calendar days, and gives nothing for a future or broken date", () => {
    expect(stringAgeDays({ strungAt: new Date(2026, 11, 22, 23).toISOString() }, NOW)).toBe(1);
    expect(stringAgeDays({ strungAt: new Date(2026, 11, 23, 1).toISOString() }, NOW)).toBe(0);
    expect(stringAgeDays({ strungAt: new Date(2027, 0, 5).toISOString() }, NOW)).toBeNull();
    expect(stringAgeDays({ strungAt: "x" }, NOW)).toBeNull();
  });
});
