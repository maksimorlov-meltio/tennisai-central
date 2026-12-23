import { describe, it, expect } from "vitest";
import { checkInOf, checkInsFor, signedCheckIns, withCheckIn } from "./sessionFeedback";

const entry = (over: Record<string, unknown> = {}) => ({
  feeling: "good",
  energyLevel: 4,
  tags: ["Good pace"],
  submittedAt: "2026-06-01T10:00:00.000Z",
  ...over,
});
const GROUP = ["a", "b"];
const coach = { id: "coach", seesAll: true };

describe("the per-player shape", () => {
  const raw = { byPlayer: { a: entry({ note: "mine" }), b: entry({ feeling: "bad" }) } };

  it("gives each player their own, stamped with the key it is stored under", () => {
    expect(checkInOf(raw, GROUP, "a")).toMatchObject({ note: "mine", submittedBy: "a" });
    expect(checkInOf(raw, GROUP, "b")).toMatchObject({ feeling: "bad", submittedBy: "b" });
    expect(checkInOf(raw, GROUP, "c")).toBeNull();
  });

  it("sends a coach every current participant's, and a player only their own", () => {
    expect(checkInsFor(raw, GROUP, coach).map((c) => c.submittedBy)).toEqual(["a", "b"]);
    expect(checkInsFor(raw, GROUP, { id: "a", seesAll: false }).map((c) => c.submittedBy)).toEqual(["a"]);
    expect(checkInsFor(raw, GROUP, { id: "stranger", seesAll: false })).toEqual([]);
    expect(checkInsFor(raw, GROUP, { id: undefined, seesAll: false })).toEqual([]);
  });

  it("does not show a player taken off the session, but keeps what they wrote", () => {
    expect(checkInsFor(raw, ["a"], coach).map((c) => c.submittedBy)).toEqual(["a"]);
    expect(checkInsFor(raw, ["a"], { id: "b", seesAll: false })).toEqual([]);
    expect(signedCheckIns(raw, ["a"]).map((c) => c.submittedBy)).toEqual(["a", "b"]);
  });

  it("replaces one entry and keeps the others", () => {
    const next = withCheckIn(raw, GROUP, "a", entry({ feeling: "great" }));
    expect(next.byPlayer.a).toMatchObject({ feeling: "great" });
    expect(next.byPlayer.b).toEqual(raw.byPlayer.b);
  });
});

describe("legacy single-object rows", () => {
  const signed = entry({ submittedBy: "b", note: "b's words" });
  const unsigned = entry({ note: "whose?" });

  it("belong to the player who signed them, and to nobody else", () => {
    expect(checkInOf(signed, GROUP, "b")).toMatchObject({ note: "b's words", submittedBy: "b" });
    expect(checkInOf(signed, GROUP, "a")).toBeNull();
    expect(checkInsFor(signed, GROUP, { id: "a", seesAll: false })).toEqual([]);
    expect(checkInsFor(signed, GROUP, coach)).toHaveLength(1);
  });

  it("unsigned: the sole participant's", () => {
    expect(checkInOf(unsigned, ["a"], "a")).toMatchObject({ note: "whose?", submittedBy: "a" });
  });

  it("unsigned on a group session: no player's, though the coach still reads it", () => {
    expect(checkInOf(unsigned, GROUP, "a")).toBeNull();
    expect(checkInOf(unsigned, GROUP, "b")).toBeNull();
    expect(signedCheckIns(unsigned, GROUP)).toEqual([]);
    expect(checkInsFor(unsigned, GROUP, coach)).toEqual([expect.objectContaining({ submittedBy: undefined })]);
  });

  it("survive a team-mate checking in on the same session", () => {
    const next = withCheckIn(signed, GROUP, "a", entry({ submittedBy: "a" }));
    expect(next.byPlayer.b).toEqual(signed);
    expect(checkInOf(next, GROUP, "b")).toMatchObject({ note: "b's words" });

    const kept = withCheckIn(unsigned, GROUP, "a", entry());
    expect(kept.unsigned).toEqual(unsigned);
    expect(checkInsFor(kept, GROUP, coach)).toHaveLength(2);
    expect(checkInOf(withCheckIn(kept, GROUP, "b", entry()), GROUP, "a")).not.toBeNull();
  });
});

describe("malformed values", () => {
  it.each<[string, unknown]>([
    ["null", null],
    ["undefined", undefined],
    ["a number", 42],
    ["a string", "great"],
    ["an array", [entry()]],
    ["an empty object", {}],
    ["a map that is not an object", { byPlayer: "a" }],
    ["entries that are not objects", { byPlayer: { a: "good", b: 3 } }],
    ["nothing readable", { byPlayer: { a: { tags: "nope", energyLevel: "4" } } }],
  ])("reads %s as no check-in, without throwing", (_name, raw) => {
    expect(checkInOf(raw, ["a"], "a")).toBeNull();
    expect(checkInsFor(raw, ["a"], coach)).toEqual([]);
    expect(withCheckIn(raw, ["a"], "a", entry()).byPlayer.a).toEqual(entry());
  });

  it("drops wrong-typed fields from an otherwise readable entry", () => {
    const raw = { byPlayer: { a: { feeling: "good", energyLevel: "4", tags: ["Fun session", 7], note: 9 } } };
    expect(checkInOf(raw, ["a"], "a")).toEqual({ feeling: "good", tags: ["Fun session"], submittedBy: "a" });
  });
});
