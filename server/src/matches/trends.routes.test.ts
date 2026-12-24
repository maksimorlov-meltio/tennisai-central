// ============================================================================
// GET /api/matches/stats/trends — who may read it, and what it never carries.
// Links live in a small world, so the real relationship helpers decide.
// Also: an opponent may be recorded with one name (the quick score sheet).
// ============================================================================
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("../test/harness")).createPrismaMock() }));

import { prisma } from "../db";
import { matchesRouter } from "./routes";
import { opponentsRouter } from "../opponents/routes";
import { bearer, createTestApp, firstCallArg, prismaMockFrom } from "../test/harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([
  ["/api/matches", matchesRouter],
  ["/api/opponents", opponentsRouter],
]);

const ROLES: Record<string, string> = {
  child: "player",
  otherChild: "player",
  coach: "coach",
  connectedCoach: "coach",
  strangerCoach: "coach",
  formerCoach: "coach",
  parent: "observer",
  otherParent: "observer",
};
/** [from, to, status] */
let connections: [string, string, string][];
let assignments: Record<string, string>;

beforeEach(() => {
  vi.resetAllMocks();
  assignments = { "coach:child": "active", "formerCoach:child": "ended" };
  connections = [
    ["connectedCoach", "child", "active"],
    ["formerCoach", "child", "revoked"],
    ["parent", "child", "active"],
    ["otherParent", "otherChild", "active"],
  ];
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    ROLES[where.id]
      ? { id: where.id, role: ROLES[where.id], email: `${where.id}@example.com`, dateOfBirth: null, guardianConsentRequired: false }
      : null,
  );
  db.coachAssignment.findUnique.mockImplementation(
    async ({ where }: { where: { coachId_playerId: { coachId: string; playerId: string } } }) => {
      const status = assignments[`${where.coachId_playerId.coachId}:${where.coachId_playerId.playerId}`];
      return status ? { status } : null;
    },
  );
  db.connectionRequest.findFirst.mockImplementation(
    async ({ where }: { where: { status: string; OR: { fromUserId: string; toUserId: string }[] } }) =>
      connections.some(
        ([from, to, status]) =>
          status === where.status && where.OR.some((o) => o.fromUserId === from && o.toUserId === to),
      )
        ? { id: "link" }
        : null,
  );
  db.guardianship.findUnique.mockResolvedValue(null);
  // More than the route selects: whatever it is handed must not come out.
  db.match.findMany.mockResolvedValue(
    Array.from({ length: 15 }, (_, i) => ({
      id: `m${i}`,
      playerId: "child",
      date: new Date(Date.UTC(2026, Math.floor(i / 5), (i % 5) + 1)),
      surface: "clay",
      result: i % 5 < 2 ? "win" : "loss",
      scoreSets: [{ player: 6, opponent: 4 }],
      notesBySet: { "1": "NOTE-SECRET" },
      momentumChanges: [{ set: 1, note: "MOMENTUM-SECRET" }],
      conditions: "CONDITIONS-SECRET",
      competition: "COMPETITION-SECRET",
      createdBy: "coach",
    })),
  );
});

const get = (as: string, query = "?playerId=child") =>
  request(app).get(`/api/matches/stats/trends${query}`).set("Authorization", bearer(as));

describe("GET /api/matches/stats/trends", () => {
  it.each(["child", "coach", "connectedCoach", "parent"])("lets %s read the child's trends", async (who) => {
    const res = await get(who);
    expect(res.status).toBe(200);
    expect(firstCallArg(db.match.findMany).where).toEqual({ playerId: "child" });
    expect(res.body.data).toMatchObject({
      playerId: "child",
      minimum: { results: 5, points: 40, matches: 2, buckets: 3 },
    });
    expect(res.body.data.series[0]).toMatchObject({ metric: "winRatePct", granularity: "month", enough: true, matches: 15 });
    expect(res.body.data.series[0].buckets[0]).toEqual({ start: "2026-01-01", value: 40, matches: 5, won: 2, total: 5 });
  });

  it.each(["strangerCoach", "formerCoach", "otherParent", "otherChild"])("refuses %s before reading a match", async (who) => {
    expect((await get(who)).status).toBe(403);
    expect(db.match.findMany).not.toHaveBeenCalled();
  });

  it("closes to the parent and the coach once their link ends", async () => {
    connections = [["parent", "child", "revoked"]];
    assignments = { "coach:child": "ended" };
    expect((await get("parent")).status).toBe(403);
    expect((await get("coach")).status).toBe(403);
  });

  it("answers for the caller when no player is named", async () => {
    expect((await get("otherChild", "")).status).toBe(200);
    expect(firstCallArg(db.match.findMany).where).toEqual({ playerId: "otherChild" });
  });

  it("carries no note, free text or match identity, and does not even select notes", async () => {
    const res = await get("parent");
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET|"m\d+"|createdBy/);
    const { select } = firstCallArg(db.match.findMany);
    for (const field of ["notesBySet", "momentumChanges", "conditions", "competition", "opponent"]) {
      expect(select).not.toHaveProperty(field);
    }
  });

  it("needs a signed-in user", async () => {
    expect((await request(app).get("/api/matches/stats/trends?playerId=child")).status).toBe(401);
  });
});

describe("POST /api/opponents", () => {
  const post = (body: object) => request(app).post("/api/opponents").set("Authorization", bearer("child")).send(body);

  it("accepts one name, stored as given and owned by the caller", async () => {
    db.opponent.create.mockImplementation(async ({ data }: { data: object }) => ({
      id: "o1",
      observations: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    }));
    const res = await post({ firstName: "Marta", lastName: "" });
    expect(res.status).toBe(201);
    expect(firstCallArg(db.opponent.create).data).toMatchObject({ ownerId: "child", firstName: "Marta", lastName: "" });
  });

  it("still refuses no name at all", async () => {
    expect((await post({ firstName: "", lastName: "" })).status).toBe(400);
  });
});
