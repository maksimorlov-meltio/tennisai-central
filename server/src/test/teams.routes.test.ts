// ============================================================================
// HTTP route tests — /api/teams (coach-owned teams + membership)
//
// The membership route is the interesting one: the caller must own the team AND
// the target must be an actual player they may act on. Each refusal is asserted
// to stop BEFORE the membership write, so a 403 can never be a "wrote it anyway
// but returned an error" bug.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));

import { prisma } from "../db";
import { teamsRouter } from "../teams/routes";
import { bearer, createTestApp, firstCallArg, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/teams", teamsRouter]]);

const COACH = "user-coach";
const OTHER_COACH = "user-other-coach";
const PLAYER = "user-player";
const TEAM = "team-1";

function teamRow(overrides: Record<string, unknown> = {}) {
  return {
    id: TEAM,
    name: "Squad A",
    coachId: COACH,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    members: [],
    ...overrides,
  };
}

function memberRow(playerId: string) {
  return {
    id: `tm-${playerId}`,
    teamId: TEAM,
    playerId,
    joinedAt: new Date("2026-02-01T00:00:00.000Z"),
    player: { id: playerId, publicId: "TAI-P-001", firstName: "Ana", lastName: "Perez" },
  };
}

function noRelationship() {
  db.coachAssignment.findUnique.mockResolvedValue(null);
  db.connectionRequest.findFirst.mockResolvedValue(null);
  db.guardianship.findUnique.mockResolvedValue(null);
}

beforeEach(() => {
  vi.resetAllMocks();
});

// ── POST /api/teams/:id/members ─────────────────────────────────────────────
describe("POST /api/teams/:id/members", () => {
  it("401s an unauthenticated caller and never reads the team", async () => {
    const res = await request(app).post(`/api/teams/${TEAM}/members`).send({ playerUserId: PLAYER });
    expect(res.status).toBe(401);
    expect(db.team.findUnique).not.toHaveBeenCalled();
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("403s a caller who does NOT own the team, before looking the player up", async () => {
    db.team.findUnique.mockResolvedValue(teamRow({ coachId: OTHER_COACH }));

    const res = await request(app)
      .post(`/api/teams/${TEAM}/members`)
      .set("Authorization", bearer(COACH))
      .send({ playerUserId: PLAYER });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/do not own this team/i);
    expect(db.user.findUnique).not.toHaveBeenCalled();
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("404s a missing team", async () => {
    db.team.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post(`/api/teams/${TEAM}/members`)
      .set("Authorization", bearer(COACH))
      .send({ playerUserId: PLAYER });

    expect(res.status).toBe(404);
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("404s a missing target user", async () => {
    db.team.findUnique.mockResolvedValue(teamRow());
    db.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post(`/api/teams/${TEAM}/members`)
      .set("Authorization", bearer(COACH))
      .send({ playerUserId: "ghost" });

    expect(res.status).toBe(404);
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("400s adding a non-player (e.g. another coach) to the team", async () => {
    db.team.findUnique.mockResolvedValue(teamRow());
    db.user.findUnique.mockResolvedValue({ id: OTHER_COACH, role: "coach" });

    const res = await request(app)
      .post(`/api/teams/${TEAM}/members`)
      .set("Authorization", bearer(COACH))
      .send({ playerUserId: OTHER_COACH });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/only players/i);
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("403s adding a player the coach has NO relationship with (cross-user injection guard)", async () => {
    db.team.findUnique.mockResolvedValue(teamRow());
    db.user.findUnique.mockResolvedValue({ id: PLAYER, role: "player" });
    noRelationship();

    const res = await request(app)
      .post(`/api/teams/${TEAM}/members`)
      .set("Authorization", bearer(COACH))
      .send({ playerUserId: PLAYER });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/only the player and their coach/i);
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("adds a related player (200) writing exactly this team + player pair", async () => {
    db.team.findUnique.mockResolvedValue(teamRow({ members: [memberRow(PLAYER)] }));
    db.user.findUnique.mockResolvedValue({ id: PLAYER, role: "player" });
    db.coachAssignment.findUnique.mockResolvedValue({ status: "active" });
    db.teamMember.upsert.mockResolvedValue(memberRow(PLAYER));

    const res = await request(app)
      .post(`/api/teams/${TEAM}/members`)
      .set("Authorization", bearer(COACH))
      .send({ playerUserId: PLAYER });

    expect(res.status).toBe(200);
    const arg = firstCallArg<{
      where: { teamId_playerId: { teamId: string; playerId: string } };
      create: { teamId: string; playerId: string };
    }>(db.teamMember.upsert);
    expect(arg.where.teamId_playerId).toEqual({ teamId: TEAM, playerId: PLAYER });
    expect(arg.create).toEqual({ teamId: TEAM, playerId: PLAYER });
  });

  it("400s a missing playerUserId (validation before any team read)", async () => {
    const res = await request(app)
      .post(`/api/teams/${TEAM}/members`)
      .set("Authorization", bearer(COACH))
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invalid request data");
    expect(db.team.findUnique).not.toHaveBeenCalled();
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });
});

// ── DELETE /api/teams/:id/members/:playerId ─────────────────────────────────
describe("DELETE /api/teams/:id/members/:playerId", () => {
  it("403s a non-owner and does NOT remove the membership", async () => {
    db.team.findUnique.mockResolvedValue(teamRow({ coachId: OTHER_COACH }));

    const res = await request(app)
      .delete(`/api/teams/${TEAM}/members/${PLAYER}`)
      .set("Authorization", bearer(COACH));

    expect(res.status).toBe(403);
    expect(db.teamMember.deleteMany).not.toHaveBeenCalled();
  });

  it("lets the owning coach remove a member (200), scoped to that team", async () => {
    db.team.findUnique.mockResolvedValue(teamRow());
    db.teamMember.deleteMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .delete(`/api/teams/${TEAM}/members/${PLAYER}`)
      .set("Authorization", bearer(COACH));

    expect(res.status).toBe(200);
    expect(firstCallArg(db.teamMember.deleteMany)).toEqual({
      where: { teamId: TEAM, playerId: PLAYER },
    });
  });

  it("401s an unauthenticated caller", async () => {
    const res = await request(app).delete(`/api/teams/${TEAM}/members/${PLAYER}`);
    expect(res.status).toBe(401);
    expect(db.teamMember.deleteMany).not.toHaveBeenCalled();
  });
});

// ── Team ownership triad (read / rename / delete) ───────────────────────────
describe("team ownership", () => {
  it("GET /api/teams scopes the list to the caller's own teams", async () => {
    db.team.findMany.mockResolvedValue([]);

    const res = await request(app).get("/api/teams").set("Authorization", bearer(COACH));

    expect(res.status).toBe(200);
    expect(firstCallArg<{ where: unknown }>(db.team.findMany).where).toEqual({ coachId: COACH });
  });

  it("GET /api/teams/:id 403s another coach's team", async () => {
    db.team.findUnique.mockResolvedValue(teamRow({ coachId: OTHER_COACH }));
    const res = await request(app).get(`/api/teams/${TEAM}`).set("Authorization", bearer(COACH));
    expect(res.status).toBe(403);
  });

  it("PATCH /api/teams/:id 403s a non-owner and does not write", async () => {
    db.team.findUnique.mockResolvedValue(teamRow({ coachId: OTHER_COACH }));

    const res = await request(app)
      .patch(`/api/teams/${TEAM}`)
      .set("Authorization", bearer(COACH))
      .send({ name: "hijacked" });

    expect(res.status).toBe(403);
    expect(db.team.update).not.toHaveBeenCalled();
  });

  it("DELETE /api/teams/:id 403s a non-owner, 200s the owner, 404s a missing team", async () => {
    db.team.findUnique.mockResolvedValue(teamRow({ coachId: OTHER_COACH }));
    const refused = await request(app).delete(`/api/teams/${TEAM}`).set("Authorization", bearer(COACH));
    expect(refused.status).toBe(403);
    expect(db.team.delete).not.toHaveBeenCalled();

    db.team.findUnique.mockResolvedValue(teamRow());
    db.team.delete.mockResolvedValue({ id: TEAM });
    const okRes = await request(app).delete(`/api/teams/${TEAM}`).set("Authorization", bearer(COACH));
    expect(okRes.status).toBe(200);
    expect(firstCallArg(db.team.delete)).toEqual({ where: { id: TEAM } });

    db.team.findUnique.mockResolvedValue(null);
    const missing = await request(app).delete("/api/teams/ghost").set("Authorization", bearer(COACH));
    expect(missing.status).toBe(404);
  });

  it("POST /api/teams pins coachId to the token's user, ignoring a client-supplied coachId", async () => {
    db.user.findUnique.mockResolvedValue({ id: COACH, role: "coach" });
    db.team.create.mockImplementation((args: { data: Record<string, unknown> }) =>
      Promise.resolve(teamRow({ coachId: args.data.coachId, name: args.data.name })),
    );

    const res = await request(app)
      .post("/api/teams")
      .set("Authorization", bearer(COACH))
      .send({ name: "Squad A", coachId: OTHER_COACH });

    expect(res.status).toBe(201);
    const arg = firstCallArg<{ data: Record<string, unknown> }>(db.team.create);
    expect(arg.data.coachId).toBe(COACH);
    expect(JSON.stringify(arg.data)).not.toContain(OTHER_COACH);
  });
});

// ── POST /api/teams — who is allowed to create one ──────────────────────────
//
// The route used to make whoever was signed in the team's coach. The Teams page
// is hidden from players and observers in the UI, which is not a control: a
// player with a token could create teams and own them.
describe("POST /api/teams — role gate", () => {
  it("lets a coach create a team", async () => {
    db.user.findUnique.mockResolvedValue({ id: COACH, role: "coach" });
    db.team.create.mockResolvedValue(teamRow());

    const res = await request(app)
      .post("/api/teams")
      .set("Authorization", bearer(COACH))
      .send({ name: "Squad A" });

    expect(res.status).toBe(201);
    expect(db.team.create).toHaveBeenCalled();
  });

  it("403s a PLAYER, and writes nothing", async () => {
    db.user.findUnique.mockResolvedValue({ id: PLAYER, role: "player" });

    const res = await request(app)
      .post("/api/teams")
      .set("Authorization", bearer(PLAYER))
      .send({ name: "Not mine to make" });

    expect(res.status).toBe(403);
    expect(db.team.create).not.toHaveBeenCalled();
  });

  it("403s an OBSERVER, and writes nothing", async () => {
    db.user.findUnique.mockResolvedValue({ id: "user-observer", role: "observer" });

    const res = await request(app)
      .post("/api/teams")
      .set("Authorization", bearer("user-observer"))
      .send({ name: "Not mine either" });

    expect(res.status).toBe(403);
    expect(db.team.create).not.toHaveBeenCalled();
  });
});

// ── Several players at once ─────────────────────────────────────────────────
describe("POST /api/teams/:id/members with several players", () => {
  const add = (playerUserIds: string[]) =>
    request(app).post(`/api/teams/${TEAM}/members`).set("Authorization", bearer(COACH)).send({ playerUserIds });

  /** The coach is assigned to `assigned` and to nobody else. */
  function coachOf(...assigned: string[]) {
    db.team.findUnique.mockResolvedValue(teamRow());
    db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({ id: where.id, role: where.id === COACH ? "coach" : "player" }));
    db.coachAssignment.findUnique.mockImplementation(async ({ where }: { where: { coachId_playerId: { playerId: string } } }) =>
      assigned.includes(where.coachId_playerId.playerId) ? { status: "active" } : null,
    );
    db.connectionRequest.findFirst.mockResolvedValue(null);
  }

  it("adds each of them once, in one transaction", async () => {
    coachOf("p1", "p2");
    const res = await add(["p1", "p2", "p1"]);
    expect(res.status).toBe(200);
    expect(db.teamMember.upsert.mock.calls.map((c) => c[0].create)).toEqual([
      { teamId: TEAM, playerId: "p1" },
      { teamId: TEAM, playerId: "p2" },
    ]);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("one player who is not the coach's: 403, and nobody is added", async () => {
    coachOf("p1");
    expect((await add(["p1", "stranger"])).status).toBe(403);
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("being only the player's guardian does not make them the coach's player", async () => {
    coachOf();
    db.guardianship.findUnique.mockResolvedValue({ parentalConsent: true });
    expect((await add(["p1"])).status).toBe(403);
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("an ended assignment is not a link", async () => {
    coachOf();
    db.coachAssignment.findUnique.mockResolvedValue({ status: "ended" });
    expect((await add(["p1"])).status).toBe(403);
  });

  it.each([[[]], [Array.from({ length: 51 }, (_, i) => `p${i}`)]])("refuses an empty or oversized list", async (ids) => {
    expect((await add(ids)).status).toBe(400);
    expect(db.team.findUnique).not.toHaveBeenCalled();
  });
});

// ── A member whose link has ended ───────────────────────────────────────────
//
// The database below holds rows about BOTH players and honours the `where` it
// is given, so what is proved is what the coach would actually receive.
describe("a member whose link to the coach has ended", () => {
  const recent = new Date(Date.now() - 3 * 86_400_000);
  type Scoped = { where: { playerId?: { in: string[] } } };
  const scoped = <T extends { playerId: string }>(rows: T[]) =>
    async ({ where }: Scoped) => rows.filter((r) => !where.playerId || where.playerId.in.includes(r.playerId));

  beforeEach(() => {
    db.team.findUnique.mockResolvedValue(teamRow({ members: [memberRow("p1"), memberRow("gone")] }));
    db.team.findMany.mockResolvedValue([teamRow({ members: [memberRow("p1"), memberRow("gone")] })]);
    db.user.findUnique.mockResolvedValue({ role: "coach" });
    db.coachAssignment.findMany.mockResolvedValue([{ playerId: "p1" }]);
    db.connectionRequest.findMany.mockResolvedValue([]);
    db.user.findMany.mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => ({ id })));
    db.match.findMany.mockImplementation(scoped([
      { playerId: "p1", date: recent, result: null, scoreSets: [{ player: 6, opponent: 4 }] /* read as a win */ },
      { playerId: "gone", date: recent, result: "loss" },
    ]));
    db.stringSetup.findMany.mockImplementation(scoped([
      { playerId: "gone", racketItemId: "r1", id: "s1", strungAt: recent, retiredAt: null, retiredReason: null, hoursPlayed: 3 },
    ]));
    db.training.findMany.mockImplementation(async ({ select }: { select: { participants?: Scoped } }) => {
      // The last-logged read asks who was in a session, not for this team's rows.
      if (!select.participants?.where) return [];
      const inside = select.participants.where.playerId!.in;
      return [{ startDate: recent, teamId: TEAM, participants: [{ playerId: "p1", attendance: "absent" }, { playerId: "gone", attendance: "present" }].filter((p) => inside.includes(p.playerId)) }];
    });
  });

  const get = (path: string, as = COACH) => request(app).get(path).set("Authorization", bearer(as));

  it("is missing from the team list and from the team", async () => {
    const list = await get("/api/teams");
    expect(list.body.data[0].players.map((p: { id: string }) => p.id)).toEqual(["p1"]);
    const one = await get(`/api/teams/${TEAM}`);
    expect(one.body.data.players.map((p: { id: string }) => p.id)).toEqual(["p1"]);
  });

  it("is missing from every number on the team page, and nothing of theirs is asked for", async () => {
    const res = await get(`/api/teams/${TEAM}/overview`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain("gone");
    expect(res.body.data.team.players).toHaveLength(1);
    expect(res.body.data.current).toEqual({
      sessions: 1,
      registers: 1,
      attendance: { attended: 0, marked: 1 },
      matches: { played: 1, won: 1, lost: 0 },
    });
    for (const read of [db.match.findMany, db.stringSetup.findMany, db.match.groupBy, db.financeEntry.groupBy, db.equipmentItem.groupBy, db.stringSetup.groupBy]) {
      expect(firstCallArg(read)).toMatchObject({ where: { playerId: { in: ["p1"] } } });
    }
  });

  it("with every link ended: an empty group, and no record is read", async () => {
    db.coachAssignment.findMany.mockResolvedValue([]);
    const res = await get(`/api/teams/${TEAM}/overview`);
    expect(res.status).toBe(200);
    expect(res.body.data.members).toEqual([]);
    expect(db.match.findMany).not.toHaveBeenCalled();
    expect(db.training.findMany).not.toHaveBeenCalled();
  });
});

describe("GET /api/teams/:id/overview — who may open it", () => {
  const open = (as: string) => request(app).get(`/api/teams/${TEAM}/overview`).set("Authorization", bearer(as));

  it("403s another coach's team before reading anything about its players", async () => {
    db.user.findUnique.mockResolvedValue({ role: "coach" });
    db.team.findUnique.mockResolvedValue(teamRow({ coachId: OTHER_COACH, members: [memberRow(PLAYER)] }));
    expect((await open(COACH)).status).toBe(403);
    expect(db.match.findMany).not.toHaveBeenCalled();
    expect(db.financeEntry.groupBy).not.toHaveBeenCalled();
  });

  it.each(["player", "observer", "admin"])("403s a %s", async (role) => {
    db.user.findUnique.mockResolvedValue({ role });
    expect((await open("someone")).status).toBe(403);
    expect(db.team.findUnique).not.toHaveBeenCalled();
  });

  it("404s a missing team and 401s without a token", async () => {
    db.user.findUnique.mockResolvedValue({ role: "coach" });
    db.team.findUnique.mockResolvedValue(null);
    expect((await open(COACH)).status).toBe(404);
    expect((await request(app).get(`/api/teams/${TEAM}/overview`)).status).toBe(401);
  });

  it("reads only sessions this coach ran, finished and not called off", async () => {
    db.user.findUnique.mockResolvedValue({ role: "coach" });
    db.team.findUnique.mockResolvedValue(teamRow({ members: [memberRow(PLAYER)] }));
    db.coachAssignment.findMany.mockResolvedValue([{ playerId: PLAYER }]);
    db.connectionRequest.findMany.mockResolvedValue([]);
    db.user.findMany.mockResolvedValue([{ id: PLAYER }]);
    expect((await open(COACH)).status).toBe(200);
    const wheres = db.training.findMany.mock.calls.map((c) => c[0].where);
    expect(wheres).toContainEqual(expect.objectContaining({ coachId: COACH, status: { not: "cancelled" }, endDate: { lte: expect.any(Date) } }));
  });
});
