import { describe, expect, it } from "vitest";
import { latestPerPlayer, type LoggedFact } from "./lastLogged";

const NOW = new Date("2026-12-23T12:00:00.000Z");
const fact = (over: Partial<LoggedFact>): LoggedFact => ({
  playerId: "p1", authorId: "p1", at: new Date("2026-12-01T10:00:00.000Z"), kind: "match", ...over,
});

describe("latestPerPlayer", () => {
  it("keeps the newest fact per player, with what it was", () => {
    const out = latestPerPlayer(
      [
        fact({}),
        fact({ at: new Date("2026-12-20T10:00:00.000Z"), kind: "expense" }),
        fact({ playerId: "p2", authorId: "p2", kind: "equipment" }),
      ],
      NOW,
    );
    expect(out.get("p1")).toEqual({ at: "2026-12-20T10:00:00.000Z", kind: "expense" });
    expect(out.get("p2")).toEqual({ at: "2026-12-01T10:00:00.000Z", kind: "equipment" });
  });

  it("does not count what somebody else wrote about the player", () => {
    expect(latestPerPlayer([fact({ authorId: "coach-1" })], NOW).size).toBe(0);
  });

  it("skips a missing, broken or future moment instead of inventing a date", () => {
    const out = latestPerPlayer(
      [fact({ at: null }), fact({ at: new Date("nonsense") }), fact({ at: new Date("2027-01-01T00:00:00.000Z") })],
      NOW,
    );
    expect(out.has("p1")).toBe(false);
  });
});
