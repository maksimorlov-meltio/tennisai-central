// ============================================================================
// HTTP route tests — /api/academies
//
// An academy can give a coach access to a player's record, so these specs are
// about who is refused: a member who is not an admin, the admin of a different
// academy, an admin reaching for a stranger, an assignment across academies,
// and the removal of the last admin.
//
// The academy tables are backed by a small in-memory list that honours the
// `where` clauses the routes send, so "admin of A" and "member of B" are real
// differences in the data rather than one canned answer per test.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));

import { prisma } from "../db";
import { academiesRouter } from "../academies/routes";
import { connectionsRouter } from "../connections/routes";
import { readablePlayerIds, assertSameAcademy } from "../authz";
import { bearer, createTestApp, firstCallArg, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([
  ["/api/academies", academiesRouter],
  ["/api/connections", connectionsRouter],
]);

type Membership = { academyId: string; userId: string; role: string };
type Where = Record<string, unknown>;

const USERS: Record<string, string> = {
  headA: "coach",
  coachA: "coach",
  playerA: "player",
  headB: "coach",
  coachB: "coach",
  playerB: "player",
  stranger: "player",
  parent: "observer",
  newCoach: "coach",
};
const person = (id: string) => ({ id, publicId: `TAI-${id}`, firstName: id, lastName: "Test", role: USERS[id] });

let memberships: Membership[] = [];
/** Unordered pairs with an ACTIVE connection. */
let connections: Array<[string, string]> = [];
let assignments: Array<{ coachId: string; playerId: string }> = [];

const matches = (value: string, cond: unknown): boolean => {
  if (cond === undefined) return true;
  if (typeof cond === "string") return value === cond;
  const c = cond as { in?: string[]; notIn?: string[]; not?: string };
  if (c.in) return c.in.includes(value);
  if (c.notIn) return !c.notIn.includes(value);
  return value !== c.not;
};
const rows = (where: Where) =>
  memberships.filter(
    (m) => matches(m.academyId, where.academyId) && matches(m.userId, where.userId) && matches(m.role, where.role),
  );
const withUser = (m: Membership) => ({ ...m, user: person(m.userId) });
const keyed = (where: { academyId_userId: { academyId: string; userId: string } }) =>
  memberships.find(
    (m) => m.academyId === where.academyId_userId.academyId && m.userId === where.academyId_userId.userId,
  );

beforeEach(() => {
  vi.resetAllMocks();
  memberships = [
    { academyId: "A", userId: "headA", role: "admin" },
    { academyId: "A", userId: "coachA", role: "coach" },
    { academyId: "A", userId: "playerA", role: "player" },
    { academyId: "B", userId: "headB", role: "admin" },
    { academyId: "B", userId: "coachB", role: "coach" },
    { academyId: "B", userId: "playerB", role: "player" },
  ];
  connections = [["headA", "newCoach"]];
  assignments = [];

  db.$transaction.mockImplementation((work: ((tx: unknown) => unknown) | Promise<unknown>[]) =>
    typeof work === "function" ? work(db) : Promise.all(work),
  );
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    USERS[where.id] ? person(where.id) : null,
  );
  db.academyMembership.findUnique.mockImplementation(async ({ where }) => {
    const m = keyed(where);
    return m ? withUser(m) : null;
  });
  db.academyMembership.findFirst.mockImplementation(async ({ where }) => rows(where)[0] ?? null);
  db.academyMembership.findMany.mockImplementation(async ({ where }) => rows(where).map(withUser));
  db.academyMembership.count.mockImplementation(async ({ where }) => rows(where).length);
  db.academyMembership.deleteMany.mockImplementation(async ({ where }) => ({ count: rows(where).length }));
  db.academy.create.mockImplementation(async ({ data }) => ({ id: "NEW", name: data.name }));
  db.connectionRequest.findFirst.mockImplementation(async ({ where }) => {
    const [from, to] = where.OR;
    const others: string[] = from.toUserId.in;
    const hit = connections.some(
      ([a, b]) =>
        (a === from.fromUserId && others.includes(b)) || (b === to.toUserId && others.includes(a)),
    );
    return hit ? { id: "c1" } : null;
  });
  db.connectionRequest.findMany.mockResolvedValue([]);
  db.coachAssignment.findMany.mockImplementation(async ({ where }) =>
    assignments.filter((a) => {
      const ok = (w: Where) => matches(a.coachId, w.coachId) && matches(a.playerId, w.playerId);
      return ok(where) && (!where.OR || (where.OR as Where[]).some(ok));
    }),
  );
  db.coachAssignment.updateMany.mockResolvedValue({ count: 1 });
});

const as = (user: string) => ({
  get: (url: string) => request(app).get(url).set("Authorization", bearer(user)),
  post: (url: string, body: object = {}) => request(app).post(url).set("Authorization", bearer(user)).send(body),
  patch: (url: string, body: object) => request(app).patch(url).set("Authorization", bearer(user)).send(body),
  del: (url: string) => request(app).delete(url).set("Authorization", bearer(user)),
});

const nothingWritten = () => {
  for (const fn of [
    db.academyMembership.create,
    db.academyMembership.update,
    db.academyMembership.delete,
    db.coachAssignment.upsert,
    db.coachAssignment.updateMany,
  ]) {
    expect(fn).not.toHaveBeenCalled();
  }
};

const ADMIN_ACTIONS: Array<[string, (u: string) => request.Test]> = [
  ["read the academy", (u) => as(u).get("/api/academies/A")],
  ["invite", (u) => as(u).post("/api/academies/A/invitations", { userId: "newCoach" })],
  ["change a role", (u) => as(u).patch("/api/academies/A/members/coachA", { role: "admin" })],
  // The head coach is the target: nobody here is removing themselves.
  ["remove a member", (u) => as(u).del("/api/academies/A/members/headA")],
  ["assign", (u) => as(u).post("/api/academies/A/assignments", { coachId: "coachA", playerId: "playerA" })],
  ["end an assignment", (u) => as(u).del("/api/academies/A/assignments/coachA/playerA")],
];

describe.each(ADMIN_ACTIONS)("who may %s", (_name, call) => {
  it.each([
    ["a non-admin coach of the academy", "coachA"],
    ["a player of the academy", "playerA"],
    ["the admin of ANOTHER academy", "headB"],
    ["a stranger", "stranger"],
  ])("refuses %s", async (_who, user) => {
    const res = await call(user);
    expect(res.status).toBe(403);
    nothingWritten();
  });

  it("refuses a caller with no token", async () => {
    expect((await request(app).get("/api/academies/A")).status).toBe(401);
  });
});

describe("POST /api/academies", () => {
  it("lets a coach found an academy and become its admin", async () => {
    const res = await as("newCoach").post("/api/academies", { name: "  Baseline  " });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ id: "NEW", name: "Baseline" });
    expect(firstCallArg(db.academy.create)).toEqual({
      data: { name: "Baseline", memberships: { create: { userId: "newCoach", role: "admin" } } },
    });
  });

  it.each(["playerA", "parent"])("refuses %s", async (user) => {
    expect((await as(user).post("/api/academies", { name: "Mine" })).status).toBe(403);
    expect(db.academy.create).not.toHaveBeenCalled();
  });

  it("refuses a second academy for the same founder", async () => {
    expect((await as("headA").post("/api/academies", { name: "Second" })).status).toBe(409);
    expect(db.academy.create).not.toHaveBeenCalled();
  });

  it("validates the name", async () => {
    expect((await as("newCoach").post("/api/academies", { name: " " })).status).toBe(400);
  });
});

describe("invitations", () => {
  it.each(["stranger", "nobody-at-all"])("refuses to invite %s, who is not connected", async (userId) => {
    const res = await as("headA").post("/api/academies/A/invitations", { userId });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/connected/);
    nothingWritten();
  });

  it("does not accept someone ELSE's connection to the target", async () => {
    connections = [["headB", "stranger"]];
    expect((await as("headA").post("/api/academies/A/invitations", { userId: "stranger" })).status).toBe(403);
    nothingWritten();
  });

  it("invites a connected coach as pending, never as a member", async () => {
    const res = await as("headA").post("/api/academies/A/invitations", { userId: "newCoach" });
    expect(res.status).toBe(201);
    expect(firstCallArg(db.academyMembership.create)).toEqual({
      data: { academyId: "A", userId: "newCoach", role: "invited_coach" },
    });
  });

  it("refuses to invite a parent", async () => {
    connections = [["headA", "parent"]];
    expect((await as("headA").post("/api/academies/A/invitations", { userId: "parent" })).status).toBe(400);
    nothingWritten();
  });

  it("lets only the invitee accept", async () => {
    memberships.push({ academyId: "A", userId: "newCoach", role: "invited_coach" });
    expect((await as("headA").post("/api/academies/A/invitations/accept")).status).toBe(404);
    nothingWritten();

    expect((await as("newCoach").post("/api/academies/A/invitations/accept")).status).toBe(200);
    expect(firstCallArg(db.academyMembership.update)).toMatchObject({ data: { role: "coach" } });
  });

  it("refuses acceptance once the connection has ended", async () => {
    memberships.push({ academyId: "A", userId: "newCoach", role: "invited_coach" });
    connections = [];
    expect((await as("newCoach").post("/api/academies/A/invitations/accept")).status).toBe(403);
    nothingWritten();
  });

  it("declines only the caller's own invitation", async () => {
    memberships.push({ academyId: "A", userId: "newCoach", role: "invited_coach" });
    expect((await as("newCoach").post("/api/academies/A/invitations/decline")).status).toBe(200);
    expect(firstCallArg(db.academyMembership.deleteMany)).toMatchObject({ where: { userId: "newCoach" } });
    expect((await as("stranger").post("/api/academies/A/invitations/decline")).status).toBe(404);
  });

  it("gives a pending invitee no academy-based access", async () => {
    memberships.push({ academyId: "A", userId: "stranger", role: "invited_player" });
    await expect(assertSameAcademy("headA", "stranger")).rejects.toMatchObject({ status: 403 });
    db.user.findUnique.mockResolvedValue({ role: "admin" });
    expect(await readablePlayerIds("headA")).toEqual(["playerA"]);
  });
});

describe("assignments", () => {
  it.each([
    ["a player from another academy", "coachA", "playerB"],
    ["a coach from another academy", "coachB", "playerA"],
    ["a stranger", "coachA", "stranger"],
    ["a player as the coach", "playerA", "playerA"],
  ])("refuses %s", async (_name, coachId, playerId) => {
    const res = await as("headA").post("/api/academies/A/assignments", { coachId, playerId });
    expect(res.status).toBe(403);
    nothingWritten();
  });

  it("refuses a player who has only been invited", async () => {
    memberships.push({ academyId: "A", userId: "stranger", role: "invited_player" });
    const res = await as("headA").post("/api/academies/A/assignments", { coachId: "coachA", playerId: "stranger" });
    expect(res.status).toBe(403);
    nothingWritten();
  });

  it("assigns a member coach to a member player", async () => {
    const res = await as("headA").post("/api/academies/A/assignments", { coachId: "coachA", playerId: "playerA" });
    expect(res.status).toBe(201);
    expect(firstCallArg(db.coachAssignment.upsert)).toMatchObject({
      create: { coachId: "coachA", playerId: "playerA", status: "active" },
    });
  });

  it("holds the three-coach limit", async () => {
    assignments = ["x", "y", "z"].map((coachId) => ({ coachId, playerId: "playerA" }));
    const res = await as("headA").post("/api/academies/A/assignments", { coachId: "coachA", playerId: "playerA" });
    expect(res.status).toBe(409);
    nothingWritten();
  });

  it("counts assigned coaches against the limit on the connection flow too", async () => {
    db.connectionRequest.count.mockResolvedValue(2);
    db.coachAssignment.count.mockResolvedValue(1);
    db.connectionRequest.findFirst.mockResolvedValue(null);
    const res = await as("newCoach").post("/api/connections", { toUserId: "playerA" });
    expect(res.status).toBe(409);
    expect(db.connectionRequest.upsert).not.toHaveBeenCalled();
  });

  it("ends an assignment between two members", async () => {
    const res = await as("headA").del("/api/academies/A/assignments/coachA/playerA");
    expect(res.status).toBe(200);
    expect(firstCallArg(db.coachAssignment.updateMany)).toEqual({
      where: { coachId: "coachA", playerId: "playerA", status: "active" },
      data: { status: "ended" },
    });
  });

  it("will not end another academy's assignment", async () => {
    expect((await as("headA").del("/api/academies/A/assignments/coachB/playerB")).status).toBe(403);
    nothingWritten();
  });

  it("is ended when either of the two revokes their connection", async () => {
    db.connectionRequest.findUnique.mockResolvedValue({
      id: "c1",
      fromUserId: "coachA",
      toUserId: "playerA",
      status: "active",
      fromUser: person("coachA"),
      toUser: person("playerA"),
    });
    expect((await as("playerA").del("/api/connections/c1")).status).toBe(200);
    expect(firstCallArg(db.coachAssignment.updateMany)).toMatchObject({
      where: { OR: [{ coachId: "coachA", playerId: "playerA" }, { coachId: "playerA", playerId: "coachA" }] },
      data: { status: "ended" },
    });
  });
});

describe("removing and leaving", () => {
  it.each(["headA", "playerA"])("ends the member's academy assignments when %s removes them", async (actor) => {
    assignments = [
      { coachId: "coachA", playerId: "playerA" },
      { coachId: "outsider", playerId: "playerA" },
    ];
    const res = await as(actor).del("/api/academies/A/members/playerA");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ endedAssignments: 1 });
    // The coach from outside the academy is untouched.
    expect(firstCallArg(db.coachAssignment.updateMany)).toEqual({
      where: { OR: [{ coachId: "coachA", playerId: "playerA" }] },
      data: { status: "ended" },
    });
    expect(db.academyMembership.delete).toHaveBeenCalledTimes(1);
  });

  it("keeps an assignment a second academy also justifies", async () => {
    assignments = [{ coachId: "coachA", playerId: "playerA" }];
    memberships.push(
      { academyId: "B", userId: "coachA", role: "coach" },
      { academyId: "B", userId: "playerA", role: "player" },
    );
    const res = await as("headA").del("/api/academies/A/members/playerA");
    expect(res.body.data).toEqual({ endedAssignments: 0 });
    expect(db.coachAssignment.updateMany).not.toHaveBeenCalled();
  });

  it("does not let one member remove another", async () => {
    expect((await as("playerA").del("/api/academies/A/members/coachA")).status).toBe(403);
    nothingWritten();
  });

  it("protects the last admin from leaving", async () => {
    const res = await as("headA").del("/api/academies/A/members/headA");
    expect(res.status).toBe(409);
    nothingWritten();
  });

  it("protects the last admin from being demoted", async () => {
    const res = await as("headA").patch("/api/academies/A/members/headA", { role: "coach" });
    expect(res.status).toBe(409);
    nothingWritten();
  });

  it("lets an admin leave once there is a second one", async () => {
    memberships[1].role = "admin";
    expect((await as("headA").del("/api/academies/A/members/headA")).status).toBe(200);
  });

  it("promotes a member coach, but not a player", async () => {
    expect((await as("headA").patch("/api/academies/A/members/coachA", { role: "admin" })).status).toBe(200);
    expect((await as("headA").patch("/api/academies/A/members/playerA", { role: "admin" })).status).toBe(404);
  });
});

describe("reading", () => {
  it("returns members to the admin without emails or secrets", async () => {
    db.academy.findUnique.mockResolvedValue({ id: "A", name: "A", memberships: rows({ academyId: "A" }).map(withUser) });
    const res = await as("headA").get("/api/academies/A");
    expect(res.status).toBe(200);
    expect(res.body.data.members).toHaveLength(3);
    expect(JSON.stringify(res.body)).not.toMatch(/email|passwordHash/);
    expect(firstCallArg(db.academy.findUnique)).toMatchObject({
      include: { memberships: { include: { user: { select: { id: true, publicId: true } } } } },
    });
  });

  it("shows an invitee the invitation and no member names beyond the admins", async () => {
    db.academyMembership.findMany.mockResolvedValue([
      {
        role: "invited_player",
        academy: {
          id: "A",
          name: "Academy A",
          memberships: [...rows({ academyId: "A" }), { academyId: "A", userId: "stranger", role: "invited_player" }].map(withUser),
        },
      },
    ]);
    const res = await as("stranger").get("/api/academies/mine");
    expect(res.body.data.academies).toEqual([]);
    expect(res.body.data.invitations).toEqual([
      { id: "A", name: "Academy A", admins: ["headA Test"], role: "player" },
    ]);
    expect(res.body.data.canCreate).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain("playerA");
  });

  it("lists assigned players only to a coach, scoped to the caller", async () => {
    db.coachAssignment.findMany.mockResolvedValue([{ createdAt: new Date(0), player: person("playerA") }]);
    const res = await as("coachA").get("/api/academies/assigned-players");
    expect(res.body.data[0]).toMatchObject({ id: "playerA", playerPublicId: "TAI-playerA" });
    expect(firstCallArg(db.coachAssignment.findMany)).toMatchObject({ where: { coachId: "coachA" } });
    expect((await as("playerA").get("/api/academies/assigned-players")).body.data).toEqual([]);
  });
});
