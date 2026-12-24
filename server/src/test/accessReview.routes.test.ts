// ============================================================================
// Access review, 2026-12-23 — one test per hole found in the wave-1 changes.
//
// Everything answers from one small world of synthetic accounts, links and
// grants, so "may X reach Y" is decided by the real helpers.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import express from "express";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));
// Mail pinned as working: with none, a new email address is refused outright.
vi.mock("../env", async (importOriginal) => ({ ...(await importOriginal<typeof import("../env")>()), emailEnabled: true }));
vi.mock("../email/mailer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../email/mailer")>()),
  sendVerificationEmail: vi.fn(async () => ({ sent: true })),
}));

import { prisma } from "../db";
import { errorHandler } from "../http";
import { bearer, createTestApp, prismaMockFrom } from "./harness";
import { parentReadOnly } from "../parent/readOnly";
import { parentRouter } from "../parent/routes";
import { homeCountryRouter } from "../profile/homeCountry";
import { profileRouter } from "../profile/routes";
import { equipmentRouter } from "../equipment/routes";
import { stringSetupsRouter } from "../stringSetups/routes";
import { recommendRouter } from "../recommend/routes";
import { financeRouter } from "../finance/routes";
import { connectionsRouter } from "../connections/routes";
import { matchesRouter } from "../matches/routes";
import { calendarRouter } from "../calendar/routes";
import { playerTournamentsRouter } from "../tournaments/routes";
import { sessionsRouter } from "../sessions/routes";
import { matchIssuesRouter } from "../matches/issues.routes";
import { trainingPlansRouter } from "../trainingPlans/routes";
import { trainingRequestsRouter } from "../trainingRequests/routes";
import { academiesRouter } from "../academies/routes";
import { usersRouter } from "../users/routes";
import { assertCanViewPlayerPhoto, coachIdsOfPlayer } from "../authz";

const db = prismaMockFrom(prisma);

const app = express();
app.use(express.json());
app.use("/api", parentReadOnly);
app.use(
  createTestApp([
    ["/api/parent", parentRouter],
    ["/api/connections", connectionsRouter],
    ["/api/matches", matchesRouter],
    ["/api/calendar", calendarRouter],
    ["/api/player-tournaments", playerTournamentsRouter],
    ["/api/me", profileRouter],
    ["/api/sessions", sessionsRouter],
    ["/api/training-plans", trainingPlansRouter],
    ["/api/training-requests", trainingRequestsRouter],
    ["/api/academies", academiesRouter],
    ["/api/users", usersRouter],
    ["/api", matchIssuesRouter],
    ["/api", stringSetupsRouter],
    ["/api", recommendRouter],
    ["/api", homeCountryRouter],
    ["/api", financeRouter],
    ["/api", equipmentRouter],
  ]),
);
app.use(errorHandler);

type Row = Record<string, unknown>;
type Link = { id: string; fromUserId: string; toUserId: string; status: string; createdAt: Date; updatedAt: Date };

const year = new Date().getUTCFullYear();
const at = new Date("2027-01-05T10:00:00Z");
const user = (id: string, role: string, extra: Row = {}): Row => ({
  id, role, firstName: id, lastName: "Test", publicId: `TAI-${id}`, email: `${id}@example.com`, emailVerified: true,
  dateOfBirth: role === "player" ? `${year - 15}-01-01` : "1980-01-01",
  guardianConsentRequired: false, guardianConsentAt: null, guardianEmail: null, ...extra,
});
const link = (fromUserId: string, toUserId: string, status = "active"): Link => ({
  id: `${fromUserId}-${toUserId}`, fromUserId, toUserId, status, createdAt: new Date(), updatedAt: new Date(),
});

let users: Row[];
let links: Link[];
let grants: Array<{ playerId: string; granteeId: string; level: string }>;
let assignments: Array<{ coachId: string; playerId: string; status: string }>;
let memberships: Array<{ academyId: string; userId: string; role: string }>;

/** Just enough of Prisma's `where`. */
function hit(row: Row, where: Row | undefined): boolean {
  return Object.entries(where ?? {}).every(([k, c]) => {
    if (k === "OR") return (c as Row[]).some((w) => hit(row, w));
    if (c && typeof c === "object") {
      const o = c as { in?: unknown[]; notIn?: unknown[] };
      if (o.in) return o.in.includes(row[k]);
      if (o.notIn) return !o.notIn.includes(row[k]);
    }
    return row[k] === c;
  });
}
const byId = (id: string) => users.find((u) => u.id === id) ?? null;

beforeEach(() => {
  vi.resetAllMocks();
  users = [
    user("mum", "observer"), user("otherMum", "observer"),
    user("ana", "player"), user("leo", "player"),
    user("coachA", "coach"), user("coachB", "coach"), user("boss", "admin"),
  ];
  links = [link("mum", "ana"), link("otherMum", "leo")];
  grants = [];
  assignments = [];
  memberships = [];

  db.user.findUnique.mockImplementation(async ({ where }) => byId(where.id));
  db.user.findMany.mockImplementation(async ({ where }) => users.filter((u) => hit(u, where)));
  db.user.update.mockImplementation(async ({ where, data }) =>
    Object.assign(byId(where.id)!, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))),
  );
  db.connectionRequest.findFirst.mockImplementation(async ({ where }) => links.find((l) => hit(l, where)) ?? null);
  db.connectionRequest.findMany.mockImplementation(async ({ where }) => links.filter((l) => hit(l, where)).map(withUsers));
  const withUsers = (l: Link | undefined) =>
    l ? { ...l, fromUser: byId(l.fromUserId), toUser: byId(l.toUserId) } : null;
  db.connectionRequest.findUnique.mockImplementation(async ({ where }) => withUsers(links.find((l) => l.id === where.id)));
  db.connectionRequest.update.mockImplementation(async ({ where, data }) =>
    withUsers(Object.assign(links.find((l) => l.id === where.id)!, data, { updatedAt: new Date() })),
  );
  db.connectionRequest.updateMany.mockImplementation(async ({ where, data }) => {
    const found = links.filter((l) => hit(l, where));
    for (const l of found) Object.assign(l, data, { updatedAt: new Date() });
    return { count: found.length };
  });
  db.connectionRequest.upsert.mockImplementation(async ({ create, update }) => {
    const old = links.find((l) => l.fromUserId === create.fromUserId && l.toUserId === create.toUserId);
    if (old) return withUsers(Object.assign(old, update, { updatedAt: new Date() }));
    const l = link(create.fromUserId, create.toUserId, create.status);
    links.push(l);
    return withUsers(l);
  });
  db.connectionRequest.count.mockResolvedValue(0);
  db.financeAccessGrant.findUnique.mockImplementation(async ({ where }) =>
    grants.find((g) => hit(g, where.playerId_granteeId)) ?? null,
  );
  db.financeAccessGrant.findMany.mockImplementation(async ({ where }) => grants.filter((g) => hit(g, where)));
  db.financeAccessGrant.deleteMany.mockImplementation(async ({ where }) => {
    const before = grants.length;
    grants = grants.filter((g) => !hit(g, where));
    return { count: before - grants.length };
  });
  db.coachAssignment.findUnique.mockImplementation(async ({ where }) =>
    assignments.find((a) => hit(a, where.coachId_playerId)) ?? null,
  );
  db.coachAssignment.findMany.mockImplementation(async ({ where }) => assignments.filter((a) => hit(a, where)));
  db.guardianship.findMany.mockResolvedValue([]);
  db.guardianship.findUnique.mockResolvedValue(null);
  db.academyMembership.findMany.mockImplementation(async ({ where }) => memberships.filter((m) => hit(m, where)));

  db.financeEntry.findMany.mockResolvedValue([]);
  db.equipmentItem.findMany.mockResolvedValue([]);
  db.equipmentItem.findFirst.mockResolvedValue({ id: "eq", playerId: "ana", name: "Racket", brand: null, model: null, product: null });
  db.stringSetup.findMany.mockResolvedValue([]);
  db.equipmentProduct.findMany.mockResolvedValue([]);
  db.tournament.findMany.mockResolvedValue([]);
  db.tournament.findUnique.mockResolvedValue(null);
  db.playerTournament.findMany.mockResolvedValue([]);
  db.hiddenTournament.findMany.mockResolvedValue([]);
  db.calendarEvent.findMany.mockResolvedValue([]);
  db.training.findMany.mockResolvedValue([]);
  db.match.findMany.mockResolvedValue([]);
  db.playerProfile.upsert.mockResolvedValue({ homeCountry: "FR" });
});

const get = (path: string, as: string) => request(app).get(path).set("Authorization", bearer(as));

describe("the read-only guard parses the token exactly as requireAuth does", () => {
  const token = bearer("mum").slice("Bearer ".length);
  it.each([
    ["one space", `Bearer ${token}`],
    ["two spaces", `Bearer  ${token}`],
    ["a tab after the space", `Bearer \t${token}`],
  ])("refuses a parent's write with %s", async (_n, header) => {
    const res = await request(app).put("/api/players/ana/home-country").set("Authorization", header).send({ homeCountry: "FR" });
    expect(res.status).toBe(403);
    expect(db.playerProfile.upsert).not.toHaveBeenCalled();
  });

  it.each([
    "/api/PLAYERS/ana/home-country",
    "/api/players/ana/home-country/",
    "/API/players/ana/home-country",
    "/api/players/ana/home%2Dcountry",
    "/api/players/ana%2Ffinance/home-country",
  ])("refuses %s", async (path) => {
    await request(app).put(path).set("Authorization", bearer("mum")).send({ homeCountry: "FR" });
    expect(db.playerProfile.upsert).not.toHaveBeenCalled();
  });
});

describe("what a parent reads outside the routes written for parents", () => {
  const PATHS = ["equipment", "string-setups", "home-country", "recommendations/strings", "recommendations/tournaments"].map(
    (p) => `/api/players/ana/${p}`,
  );
  it.each(PATHS)("%s: the linked parent yes; another parent, a pending or a revoked link no", async (path) => {
    expect((await get(path, "mum")).status).toBe(200);
    expect((await get(path, "otherMum")).status).toBe(403);
    for (const status of ["pending", "revoked"]) {
      links = [link("mum", "ana", status)];
      expect((await get(path, "mum")).status).toBe(403);
    }
  });

  const job = {
    id: "s1", playerId: "ana", racketItemId: "eq", tensionMainsKg: 23, costEur: 41.5, strungAt: at, retiredAt: null, createdAt: at, updatedAt: at,
  };
  it("shows what a string job cost only to a parent the player granted", async () => {
    db.stringSetup.findMany.mockResolvedValue([job]);
    expect(JSON.stringify((await get("/api/players/ana/string-setups", "mum")).body)).not.toContain("41.5");
    grants = [{ playerId: "ana", granteeId: "mum", level: "view" }];
    expect((await get("/api/players/ana/string-setups", "mum")).body.data[0].costEur).toBe(41.5);
    links.push(link("coachA", "ana"));
    expect((await get("/api/players/ana/string-setups", "coachA")).body.data[0].costEur).toBe(41.5);
    expect((await get("/api/players/ana/string-setups", "ana")).body.data[0].costEur).toBe(41.5);
  });

  it("does not work spending averages into tournament advice for a parent without a grant", async () => {
    db.financeEntry.findMany.mockResolvedValue(
      Array.from({ length: 5 }, () => ({ category: "travel", amount: 777, currency: "EUR", tournamentId: null })),
    );
    db.tournament.findMany.mockResolvedValue([
      {
        id: "t1", name: "Open", city: "Lyon", country: "France", surface: "clay", indoorOutdoor: "outdoor",
        startDate: new Date(Date.now() + 20 * 86_400_000), endDate: new Date(Date.now() + 22 * 86_400_000), entryDeadline: null,
        level: null, category: null, federation: null, ageCategory: null, latitude: null, longitude: null, utrRangeMin: null, utrRangeMax: null,
      },
    ]);
    const path = "/api/players/ana/recommendations/tournaments";
    expect(JSON.stringify((await get(path, "ana")).body)).toContain("777");
    expect(JSON.stringify((await get(path, "mum")).body)).not.toContain("777");
  });

  it("drops the free text of a team event, which may name other children", async () => {
    db.calendarEvent.findMany.mockResolvedValue([
      {
        id: "e1", title: "Squad", type: "training", state: null, startDate: at, endDate: at, location: null, description: "Pair with leo",
        playerId: "ana", playerName: "ana", teamId: "team", tournamentId: null, coachNotes: null, createdBy: "coachA",
        createdByRole: "coach", trainingRequestId: null, recurrence: null,
      },
    ]);
    const res = await get("/api/calendar/events", "mum");
    expect(res.body.data).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain("leo");
  });
});

describe("a finance grant ends with the link it was given over", () => {
  beforeEach(() => {
    grants = [{ playerId: "ana", granteeId: "mum", level: "full" }];
  });

  it("a revoked parent reads and writes nothing, even where the old grant row survives", async () => {
    expect((await get("/api/players/ana/finance", "mum")).status).toBe(200);
    links = [link("mum", "ana", "revoked")];
    db.financeEntry.findMany.mockClear();
    for (const p of ["", "/summary", "/expenses", "/insights", "/budget"]) {
      expect((await get(`/api/players/ana/finance${p}`, "mum")).status).toBe(403);
    }
    expect(db.financeEntry.findMany).not.toHaveBeenCalled();
    db.financeEntry.findUnique.mockResolvedValue({ id: "f1", playerId: "ana", createdById: "mum" });
    expect((await request(app).delete("/api/finance/f1").set("Authorization", bearer("mum"))).status).toBe(403);
    expect(db.financeEntry.delete).not.toHaveBeenCalled();
  });

  it("ending the connection removes the grant, so reconnecting does not restore it", async () => {
    const res = await request(app).delete("/api/connections/mum-ana").set("Authorization", bearer("ana"));
    expect(res.status).toBe(200);
    expect(grants).toEqual([]);
  });

  it("does not notify a former parent about the ledger", async () => {
    links = [link("mum", "ana", "revoked"), link("otherMum", "ana")];
    grants.push({ playerId: "ana", granteeId: "otherMum", level: "full" });
    db.financeEntry.findUnique.mockResolvedValue({ id: "f1", playerId: "ana", createdById: "ana", description: "Flight", amount: 5, currency: "EUR" });
    await request(app).delete("/api/finance/f1").set("Authorization", bearer("otherMum"));
    await new Promise((r) => setTimeout(r, 20));
    expect(db.notification.create.mock.calls.map((c) => c[0].data.userId)).toEqual(["ana"]);
  });
});

describe("a connection is authority over a player, not over a colleague or a peer", () => {
  it("connected coaches cannot read each other's money, matches, strings or bag, nor write them", async () => {
    links = [link("coachA", "coachB")];
    for (const p of ["finance/expenses", "finance/insights", "string-setups", "equipment", "home-country"]) {
      expect((await get(`/api/players/coachB/${p}`, "coachA")).status).toBe(403);
    }
    expect((await get("/api/matches?playerId=coachB", "coachA")).status).toBe(403);
    const put = await request(app).put("/api/players/coachB/home-country").set("Authorization", bearer("coachA")).send({ homeCountry: "FR" });
    expect(put.status).toBe(403);
    expect(await coachIdsOfPlayer("coachB")).toEqual([]);
  });

  it("a coach connected to a parent reads neither the parent's own ledger nor the child", async () => {
    links = [link("coachA", "mum"), link("mum", "ana")];
    for (const who of ["mum", "ana"]) {
      expect((await get(`/api/players/${who}/finance/expenses`, "coachA")).status).toBe(403);
      expect((await get(`/api/players/${who}/string-setups`, "coachA")).status).toBe(403);
    }
  });

  it("a coach reaches a colleague's player only through a link of their own", async () => {
    links = [link("coachA", "coachB"), link("coachB", "ana")];
    for (const p of ["finance/expenses", "string-setups", "equipment"]) {
      expect((await get(`/api/players/ana/${p}`, "coachB")).status).toBe(200);
      expect((await get(`/api/players/ana/${p}`, "coachA")).status).toBe(403);
    }
  });

  it("one player connected to another cannot read or write their record", async () => {
    links = [link("leo", "ana")];
    expect((await get("/api/players/ana/string-setups", "leo")).status).toBe(403);
    expect((await get("/api/matches?playerId=ana", "leo")).status).toBe(403);
  });
});

describe("an adult's photo", () => {
  it("is still visible to a connected player, though they cannot act for that adult", async () => {
    links = [link("ana", "coachA")];
    await expect(assertCanViewPlayerPhoto("ana", "coachA", false)).resolves.toBeUndefined();
    await expect(assertCanViewPlayerPhoto("leo", "coachA", false)).rejects.toMatchObject({ status: 403 });
    expect((await get("/api/players/coachA/string-setups", "ana")).status).toBe(403);
  });
});

describe("the server enforces who may connect with whom", () => {
  const send = (from: string, toUserId: string) =>
    request(app).post("/api/connections").set("Authorization", bearer(from)).send({ toUserId });

  it.each([["leo", "ana"], ["mum", "coachA"], ["coachA", "mum"], ["mum", "otherMum"], ["ana", "boss"]])(
    "refuses %s → %s",
    async (from, to) => {
      links = [];
      expect((await send(from, to)).status).toBe(403);
      expect(db.connectionRequest.upsert).not.toHaveBeenCalled();
    },
  );

  it.each([["coachA", "ana"], ["ana", "coachA"], ["mum", "ana"], ["ana", "mum"], ["coachA", "coachB"], ["boss", "ana"], ["boss", "coachA"]])(
    "allows %s → %s",
    async (from, to) => {
      links = [];
      expect((await send(from, to)).status).toBe(201);
    },
  );

  it("refuses to approve a forbidden request that was already waiting, but lets it be declined", async () => {
    links = [link("leo", "ana", "pending")];
    const act = (status: string) => request(app).patch("/api/connections/leo-ana").set("Authorization", bearer("ana")).send({ status });
    expect((await act("active")).status).toBe(403);
    expect((await act("rejected")).status).toBe(200);
  });
});

describe("the consenting guardian's email has to be proven", () => {
  it("a stranger who renames their account to the guardian's address gains nothing", async () => {
    Object.assign(byId("ana")!, {
      dateOfBirth: `${year - 12}-01-01`, guardianConsentRequired: true, guardianConsentAt: at, guardianEmail: "dad@example.com",
    });
    await request(app).patch("/api/me/profile").set("Authorization", bearer("mum")).send({ email: "dad@example.com" });
    expect(byId("mum")).toMatchObject({ email: "dad@example.com", emailVerified: false });
    expect((await get("/api/parent/children/ana/trainings", "mum")).status).toBe(403);
    byId("mum")!.emailVerified = true;
    expect((await get("/api/parent/children/ana/trainings", "mum")).status).toBe(200);
  });
});

describe("an academy admin demoted to coach", () => {
  it("no longer reads the academy's players", async () => {
    memberships = [{ academyId: "A", userId: "boss", role: "admin" }, { academyId: "A", userId: "ana", role: "player" }];
    await get("/api/player-tournaments", "boss");
    expect(db.playerTournament.findMany.mock.lastCall![0].where).toEqual({ playerId: { in: ["ana"] } });
    memberships[0].role = "coach";
    await get("/api/player-tournaments", "boss");
    expect(db.playerTournament.findMany.mock.lastCall![0].where).toEqual({ playerId: { in: [] } });
  });

  it("no longer opens another coach's generated session", async () => {
    memberships = [{ academyId: "A", userId: "boss", role: "coach" }, { academyId: "A", userId: "coachB", role: "coach" }];
    db.generatedSession.findUnique.mockResolvedValue({ id: "g1", coachId: "coachB", createdAt: at, updatedAt: at });
    expect((await get("/api/sessions/g1", "boss")).status).toBe(403);
    memberships[0].role = "admin";
    expect((await get("/api/sessions/g1", "boss")).status).toBe(200);
  });
});

// ── Second review, 2026-12-23: what a link that has ended still allowed ─────

const post = (path: string, as: string, body: Row = {}) => request(app).post(path).set("Authorization", bearer(as)).send(body);
const patch = (path: string, as: string, body: Row) => request(app).patch(path).set("Authorization", bearer(as)).send(body);
const settle = () => new Promise((r) => setTimeout(r, 20));
const told = () => db.notification.create.mock.calls.map((c) => c[0].data as Record<string, string>);

describe("a coach whose link has ended writes nothing more to the player", () => {
  beforeEach(() => {
    links = [link("coachA", "ana", "revoked_by_player")];
  });

  it("cannot reword an old calendar event, which would notify the player", async () => {
    const event = { id: "e1", title: "Call me", type: "training", startDate: at, endDate: at, playerId: "ana", createdBy: "coachA" };
    db.calendarEvent.findUnique.mockResolvedValue(event);
    db.calendarEvent.update.mockResolvedValue(event);
    expect((await patch("/api/calendar/events/e1", "coachA", { title: "Call me" })).status).toBe(403);
    await settle();
    expect(db.calendarEvent.update).not.toHaveBeenCalled();
    expect(told()).toEqual([]);
    expect((await patch("/api/calendar/events/e1", "ana", { title: "Mine" })).status).toBe(200);
  });

  it.each([
    ["reject", {}],
    ["approve", {}],
    ["reschedule", { proposedDate: "2027-01-05", proposedStartTime: "10:00", proposedEndTime: "11:00" }],
  ])("cannot %s an old training request with a message", async (action, body) => {
    db.trainingRequest.findUnique.mockResolvedValue({
      id: "r1", playerId: "ana", coachId: "coachA", player: byId("ana"), coach: byId("coachA"), status: "rejected",
      preferredDate: "2027-01-05", preferredStartTime: "10:00", preferredEndTime: "11:00", createdAt: at, updatedAt: at,
    });
    expect((await post(`/api/training-requests/r1/${action}`, "coachA", { ...body, coachMessage: "Call me" })).status).toBe(403);
    await settle();
    expect(told()).toEqual([]);
  });

  it("can still read a match they recorded, but not change or delete it", async () => {
    db.match.findUnique.mockResolvedValue({ id: "m1", playerId: "ana", createdBy: "coachA", date: at, scoreSets: [], createdAt: at, updatedAt: at });
    expect((await get("/api/matches/m1", "coachA")).status).toBe(200);
    expect((await patch("/api/matches/m1", "coachA", { result: "loss" })).status).toBe(403);
    expect((await request(app).delete("/api/matches/m1").set("Authorization", bearer("coachA"))).status).toBe(403);
    expect(db.match.update).not.toHaveBeenCalled();
    expect(db.match.delete).not.toHaveBeenCalled();
  });
});

describe("connected coaches, continued", () => {
  it("cannot read each other's match notes or save a plan onto each other", async () => {
    links = [link("coachA", "coachB")];
    expect((await get("/api/players/coachB/match-issues/summary", "coachA")).status).toBe(403);
    const plan = { playerId: "coachB", title: "x", drills: [{ objective: "o", category: "tactical", instructions: "i", successCriteria: "s" }] };
    expect((await post("/api/training-plans", "coachA", plan)).status).toBe(403);
    expect(db.trainingPlan.create).not.toHaveBeenCalled();
    links = [link("coachA", "ana")];
    expect((await get("/api/players/ana/match-issues/summary", "coachA")).status).toBe(200);
  });
});

describe("an adult the player said no to", () => {
  const ask = (from: string, toUserId: string) => post("/api/connections", from, { toUserId });
  const decline = (id: string) => patch(`/api/connections/${id}`, "ana", { status: "rejected" });
  const end = (id: string, as: string) => request(app).delete(`/api/connections/${id}`).set("Authorization", bearer(as));
  const daysPass = (n: number) => {
    for (const l of links) {
      l.createdAt = new Date(l.createdAt.getTime() - n * 86_400_000);
      l.updatedAt = new Date(l.updatedAt.getTime() - n * 86_400_000);
    }
  };
  beforeEach(() => {
    links = [];
    db.user.findFirst.mockImplementation(async ({ where }) => users.find((u) => u.publicId === where.publicId) ?? null);
  });

  it.each(["mum", "coachA", "boss"])("%s cannot ask again for 90 days, and the player hears nothing", async (adult) => {
    expect((await ask(adult, "ana")).status).toBe(201);
    expect((await decline(`${adult}-ana`)).status).toBe(200);
    await settle();
    db.notification.create.mockClear();
    daysPass(89);
    expect((await ask(adult, "ana")).status).toBe(404);
    await settle();
    expect(told()).toEqual([]);
    daysPass(2);
    expect((await ask(adult, "ana")).status).toBe(201);
  });

  it("gets exactly what a non-existent player would give, from the request and from the lookup", async () => {
    await ask("coachA", "ana");
    await decline("coachA-ana");
    // At the coach limit too: that refusal names the player, so it must not win.
    db.connectionRequest.count.mockResolvedValue(3);
    const refused = await ask("coachA", "ana");
    const unknown = await ask("coachA", "nobody");
    expect([refused.status, refused.body]).toEqual([unknown.status, unknown.body]);
    const found = await get("/api/users/directory?publicId=TAI-ana", "coachA");
    expect(found.body).toEqual((await get("/api/users/directory?publicId=TAI-nobody", "coachA")).body);
    // Only this adult is affected.
    expect((await get("/api/users/directory?publicId=TAI-ana", "coachB")).body.data).toHaveLength(1);
  });

  it("a second decline is final, and looks to the adult like the first", async () => {
    await ask("mum", "ana");
    await decline("mum-ana");
    daysPass(91);
    await ask("mum", "ana");
    await decline("mum-ana");
    daysPass(2000);
    expect((await ask("mum", "ana")).status).toBe(404);
    expect((await get("/api/connections", "mum")).body.data[0].status).toBe("rejected");
  });

  it("a request left waiting for months is still only declined once", async () => {
    await ask("mum", "ana");
    daysPass(200);
    await decline("mum-ana");
    daysPass(91);
    expect((await ask("mum", "ana")).status).toBe(201);
  });

  it.each([["mum", "ana"], ["ana", "mum"]])("the player ending a link (%s asked %s) counts as a no", async (from, to) => {
    links = [link(from, to)];
    expect((await end(`${from}-${to}`, "ana")).status).toBe(200);
    expect((await get("/api/connections", "mum")).body.data[0].status).toBe("revoked");
    expect((await ask("mum", "ana")).status).toBe(404);
    daysPass(91);
    expect((await ask("mum", "ana")).status).toBe(201);
    await decline("mum-ana");
    daysPass(91);
    expect((await ask("mum", "ana")).status).toBe(404);
  });

  it("an adult who ended the link themselves was not refused, and one decline later is the first", async () => {
    links = [link("mum", "ana")];
    daysPass(300);
    await end("mum-ana", "mum");
    expect((await ask("mum", "ana")).status).toBe(201);
    await decline("mum-ana");
    daysPass(91);
    expect((await ask("mum", "ana")).status).toBe(201);
  });

  it("the player asking clears even a final refusal", async () => {
    links = [link("mum", "ana", "blocked")];
    expect((await ask("ana", "mum")).status).toBe(201);
    expect((await patch("/api/connections/ana-mum", "mum", { status: "rejected" })).status).toBe(200);
    expect((await ask("mum", "ana")).status).toBe(201);
  });

  it("does not stop a coach asking a coach", async () => {
    links = [link("coachA", "coachB", "rejected")];
    expect((await ask("coachA", "coachB")).status).toBe(201);
  });
});

describe("the coaches a minor already has hear about a new adult", () => {
  const approve = (id: string, as: string) => patch(`/api/connections/${id}`, as, { status: "active" });
  const notices = async () => {
    await settle();
    return told().filter((n) => n.type === "player_adult_linked");
  };

  it("names the adult, the role and the player, and nothing else about either", async () => {
    links = [link("coachA", "ana"), link("mum", "ana", "pending"), link("otherMum", "ana")];
    assignments = [{ coachId: "coachB", playerId: "ana", status: "active" }];
    expect((await approve("mum-ana", "ana")).status).toBe(200);
    const sent = await notices();
    // Not the other parent, not the new one, not the player.
    expect(sent.map((n) => n.userId).sort()).toEqual(["coachA", "coachB"]);
    expect(sent[0].message).toContain("mum Test (parent account) is now linked to ana Test");
    expect(JSON.stringify(sent)).not.toMatch(/@|TAI-|\d{4}-\d{2}/);
  });

  it("also when the player asked and the adult accepted", async () => {
    links = [link("coachA", "ana"), link("ana", "coachB", "pending")];
    await approve("ana-coachB", "coachB");
    expect((await notices()).map((n) => n.userId)).toEqual(["coachA"]);
  });

  it("tells nobody on the first link, on a decline, or about an adult player", async () => {
    links = [link("mum", "ana", "pending")];
    await approve("mum-ana", "ana");
    links = [link("coachA", "ana"), link("mum", "ana", "pending")];
    await patch("/api/connections/mum-ana", "ana", { status: "rejected" });
    links = [link("coachA", "ana"), link("mum", "ana", "pending")];
    byId("ana")!.dateOfBirth = `${year - 19}-01-01`;
    await approve("mum-ana", "ana");
    expect(await notices()).toEqual([]);
  });

  it("treats an unknown age as a minor's", async () => {
    links = [link("coachA", "ana"), link("mum", "ana", "pending")];
    byId("ana")!.dateOfBirth = null;
    await approve("mum-ana", "ana");
    expect(await notices()).toHaveLength(1);
  });

  it("covers a coach an academy assigns, once, and not again when they then connect", async () => {
    db.$transaction.mockImplementation(async (work: (tx: unknown) => unknown) => work(db));
    links = [link("coachA", "ana")];
    memberships = [{ academyId: "A", userId: "boss", role: "admin" }, { academyId: "A", userId: "coachB", role: "coach" }, { academyId: "A", userId: "ana", role: "player" }];
    db.academyMembership.findUnique.mockResolvedValue({ role: "admin" });
    db.academyMembership.findMany.mockImplementation(async ({ where }) =>
      memberships.filter((m) => hit(m, where)).map((m) => ({ ...m, user: byId(m.userId) })),
    );
    const assign = () => post("/api/academies/A/assignments", "boss", { coachId: "coachB", playerId: "ana" });
    expect((await assign()).status).toBe(201);
    expect((await notices()).map((n) => n.userId)).toEqual(["coachA"]);
    assignments = [{ coachId: "coachB", playerId: "ana", status: "active" }];
    await assign();
    links.push(link("coachB", "ana", "pending"));
    await approve("coachB-ana", "ana");
    expect(await notices()).toHaveLength(1);
  });
});
