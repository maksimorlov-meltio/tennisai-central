// ============================================================================
// Who reads the record and the match facts, and what neither ever carries.
//   GET /api/matches/stats                  player, coach, linked parent
//   GET /api/players/:id/match-facts        player and coach only (tag counts)
// Links live in a small world, so the real relationship helpers decide.
// ============================================================================
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("../test/harness")).createPrismaMock() }));

import { prisma } from "../db";
import { matchesRouter } from "./routes";
import { matchIssuesRouter } from "./issues.routes";
import { bearer, createTestApp, prismaMockFrom } from "../test/harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([
  ["/api/matches", matchesRouter],
  ["/api", matchIssuesRouter],
]);

const ROLES: Record<string, string> = {
  child: "player", otherChild: "player", coach: "coach", connectedCoach: "coach",
  strangerCoach: "coach", formerCoach: "coach", parent: "observer", otherParent: "observer",
};
const LINKS = [["connectedCoach", "child"], ["parent", "child"], ["otherParent", "otherChild"]];

/** More than any response may carry. */
const stored = (id: string, day: number, result: string | null, scoreSets: object[], tags: string[] = []) => ({
  id,
  playerId: "child",
  date: new Date(Date.UTC(2026, 4, day)),
  surface: "clay",
  indoorOutdoor: "outdoor",
  format: "best_of_3",
  result,
  scoreSets,
  aces: 3,
  opponentId: "o1",
  opponent: { firstName: "Rita", lastName: "Rival" },
  racketItemId: null,
  racketItem: null,
  academyId: null,
  competition: "COMPETITION-SECRET",
  conditions: "CONDITIONS-SECRET",
  notesBySet: { "1": "NOTE-SECRET" },
  momentumChanges: null,
  rallyLengthBuckets: null,
  createdBy: "child",
  createdAt: new Date(0),
  updatedAt: new Date(0),
  issues: tags.map((tag, i) => ({
    id: `${id}-${i}`, tag, note: "TAG-SECRET", authorId: "child", createdAt: new Date(0),
    author: { id: "child", firstName: "Chi", lastName: "Ld", role: "player" },
  })),
});

beforeEach(() => {
  vi.resetAllMocks();
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    ROLES[where.id]
      ? { id: where.id, role: ROLES[where.id], email: `${where.id}@example.com`, dateOfBirth: null, guardianConsentRequired: false }
      : null,
  );
  db.coachAssignment.findUnique.mockImplementation(
    async ({ where }: { where: { coachId_playerId: { coachId: string; playerId: string } } }) => {
      const { coachId, playerId } = where.coachId_playerId;
      if (playerId !== "child") return null;
      return coachId === "coach" ? { status: "active" } : coachId === "formerCoach" ? { status: "ended" } : null;
    },
  );
  db.connectionRequest.findFirst.mockImplementation(
    async ({ where }: { where: { OR: { fromUserId: string; toUserId: string }[] } }) =>
      LINKS.some(([from, to]) => where.OR.some((o) => o.fromUserId === from && o.toUserId === to)) ? { id: "link" } : null,
  );
  db.guardianship.findUnique.mockResolvedValue(null);
  db.stringSetup.findMany.mockResolvedValue([]);
  db.match.findMany.mockResolvedValue([
    stored("m2", 2, null, [{ player: 4, opponent: 6 }, { player: 6, opponent: 7 }], ["serve", "mental"]),
    stored("m1", 1, "win", [{ player: 6, opponent: 4 }, { player: 6, opponent: 3 }], ["serve"]),
  ]);
});

const get = (path: string, as: string) => request(app).get(`/api${path}`).set("Authorization", bearer(as));

describe("GET /api/matches/stats — the record", () => {
  const PATH = "/matches/stats?playerId=child";

  it.each(["child", "coach", "connectedCoach", "parent"])("gives %s the counts", async (who) => {
    const res = await get(PATH, who);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      wins: 1,
      losses: 1,
      record: {
        sets: { won: 2, total: 4, matches: 2 },
        games: { won: 22, total: 42, matches: 2 },
        tieBreaks: { won: 0, total: 1, matches: 1 },
        resultsFromScore: 1,
      },
    });
    expect(JSON.stringify(res.body)).not.toContain("SECRET");
  });

  it("names opponents to the player and the coach, not in a parent's figures", async () => {
    const names = async (who: string) =>
      (await get(PATH, who)).body.data.record.opponents.map((o: { name: string }) => o.name);
    expect(await names("child")).toEqual(["Rita Rival"]);
    expect(await names("coach")).toEqual(["Rita Rival"]);
    expect(await names("parent")).toEqual([]);
  });

  it.each(["strangerCoach", "formerCoach", "otherParent", "otherChild"])("refuses %s before reading a match", async (who) => {
    expect((await get(PATH, who)).status).toBe(403);
    expect(db.match.findMany).not.toHaveBeenCalled();
  });
});

describe("GET /api/matches — a result read from the score", () => {
  it("is returned as the result and marked; a recorded one is not marked", async () => {
    const [derived, recorded] = (await get("/matches?playerId=child", "parent")).body.data;
    expect(derived).toMatchObject({ id: "m2", result: "loss", resultFromScore: true });
    expect(recorded).toMatchObject({ id: "m1", result: "win" });
    expect(recorded).not.toHaveProperty("resultFromScore");
    expect(db.match.update).not.toHaveBeenCalled();
  });
});

describe("GET /api/players/:playerId/match-facts", () => {
  const PATH = "/players/child/match-facts";

  it.each(["child", "coach", "connectedCoach"])("gives %s every figure, with no name and no free text", async (who) => {
    const res = await get(PATH, who);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      playerId: "child",
      matchesPlayed: 2,
      wins: 1,
      record: { games: { won: 22, total: 42 }, resultsFromScore: 1 },
      serve: { aces: { value: 6, sample: 2 }, firstServePct: { value: null, sample: 0 } },
      issues: { window: { matchesWithIssues: 2, lossesWithIssues: 1 } },
    });
    expect(res.body.data.issues.byTag[0]).toMatchObject({ tag: "serve", matches: 2, losses: 1 });
    expect(res.body.data.trends.series).toHaveLength(6);
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET|Rita|Rival|"opponents"|"racquets"/);
  });

  it.each(["parent", "strangerCoach", "formerCoach", "otherParent", "otherChild"])(
    "refuses %s before reading a match",
    async (who) => {
      expect((await get(PATH, who)).status).toBe(403);
      expect(db.match.findMany).not.toHaveBeenCalled();
    },
  );

  it("needs a signed-in user", async () => {
    expect((await request(app).get(`/api${PATH}`)).status).toBe(401);
  });
});
