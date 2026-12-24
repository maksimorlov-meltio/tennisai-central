// ============================================================================
// HTTP route tests — GET /api/academies/:id/load
//
// An admin may see counts and hours per coach, and nothing else. The mocks here
// honour the `where` clauses the route sends and hand back MORE than was asked
// for (titles, notes, places, participants), so a route that passed a row
// through, or forgot a filter, fails.
// ============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));

import { prisma } from "../db";
import { academiesRouter } from "../academies/routes";
import { bearer, createTestApp, firstCallArg, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/academies", academiesRouter]]);

const NOW = new Date("2026-12-15T12:00:00.000Z");
/** `days` from NOW (negative is past), `hours` long. */
const slot = (days: number, hours = 1) => {
  const start = new Date(NOW.getTime() + days * 86_400_000);
  return { startDate: start, endDate: new Date(start.getTime() + hours * 3_600_000) };
};

type Cond = string | { in?: string[]; notIn?: string[]; not?: string } | undefined;
const matches = (value: string, c: Cond) => {
  if (c === undefined) return true;
  if (typeof c === "string") return value === c;
  if (c.in) return c.in.includes(value);
  if (c.notIn) return !c.notIn.includes(value);
  return value !== c.not;
};

const MEMBERS = [
  { academyId: "A", userId: "headA", role: "admin", account: "coach" },
  { academyId: "A", userId: "coachA", role: "coach", account: "coach" },
  { academyId: "A", userId: "invitedCoach", role: "invited_coach", account: "coach" },
  { academyId: "A", userId: "playerA", role: "player", account: "player" },
  { academyId: "A", userId: "playerA2", role: "player", account: "player" },
  { academyId: "A", userId: "invitedPlayer", role: "invited_player", account: "player" },
  { academyId: "B", userId: "headB", role: "admin", account: "coach" },
];

type Session = {
  coachId: string;
  players: string[];
  startDate: Date;
  endDate: Date;
  status?: string;
};
type Event = {
  createdBy: string;
  playerId: string;
  startDate: Date;
  endDate: Date;
  type?: string;
  state?: string | null;
  recurrence?: object;
};
let trainings: Session[] = [];
let events: Event[] = [];
let assignments: Array<{ coachId: string; playerId: string }> = [];

const SECRET = "SECRET";
const private_ = { title: SECRET, notes: SECRET, coachNotes: SECRET, location: SECRET, description: SECRET, playerName: SECRET };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  trainings = [];
  events = [];
  assignments = [];

  db.academyMembership.findUnique.mockImplementation(async ({ where }) => {
    const k = where.academyId_userId;
    return MEMBERS.find((m) => m.academyId === k.academyId && m.userId === k.userId) ?? null;
  });
  db.academyMembership.findMany.mockImplementation(async ({ where }) =>
    MEMBERS.filter((m) => matches(m.academyId, where.academyId) && matches(m.role, where.role)).map((m) => ({
      userId: m.userId,
      role: m.role,
      user: { role: m.account },
    })),
  );
  db.coachAssignment.findMany.mockImplementation(async ({ where }) =>
    assignments.filter((a) => matches(a.coachId, where.coachId) && matches(a.playerId, where.playerId)),
  );
  db.training.findMany.mockImplementation(async ({ where }) =>
    trainings
      .filter(
        (s) =>
          matches(s.coachId, where.coachId) &&
          matches(s.status ?? "scheduled", where.status) &&
          s.startDate >= where.startDate.gte &&
          s.startDate < where.startDate.lt &&
          s.players.some((p) => matches(p, where.participants.some.playerId)),
      )
      .map((s) => ({ ...private_, ...s, participants: s.players.map((playerId) => ({ playerId })) })),
  );
  db.calendarEvent.findMany.mockImplementation(async ({ where }) =>
    events
      .filter(
        (e) =>
          matches(e.type ?? "training", where.type) &&
          matches(e.createdBy, where.createdBy) &&
          matches(e.playerId, where.playerId),
      )
      .map((e, i) => ({ ...private_, id: `ev${i}`, state: null, recurrence: null, ...e })),
  );
});
afterEach(() => vi.useRealTimers());

const load = (user: string, academy = "A") =>
  request(app).get(`/api/academies/${academy}/load`).set("Authorization", bearer(user));

type Row = {
  coachId: string;
  assignedPlayers: number;
  last7: { sessions: number; hours: number };
  last28: { sessions: number; hours: number };
  next7: { sessions: number; hours: number };
};
const rowFor = (body: { data: { coaches: Row[] } }, coachId: string) =>
  body.data.coaches.find((c) => c.coachId === coachId)!;
const none = { sessions: 0, hours: 0 };

describe("GET /api/academies/:id/load — who may read it", () => {
  it.each([
    ["the admin of another academy", "headB"],
    ["an ordinary coach member", "coachA"],
    ["a player member", "playerA"],
    ["an invited coach", "invitedCoach"],
    ["a stranger", "nobody"],
  ])("refuses %s and reads no sessions", async (_who, user) => {
    const res = await load(user);
    expect(res.status).toBe(403);
    expect(db.training.findMany).not.toHaveBeenCalled();
    expect(db.calendarEvent.findMany).not.toHaveBeenCalled();
    expect(db.coachAssignment.findMany).not.toHaveBeenCalled();
  });

  it("401s without a token", async () => {
    expect((await request(app).get("/api/academies/A/load")).status).toBe(401);
  });

  it("400s an absurd academy id", async () => {
    expect((await load("headA", "x".repeat(65))).status).toBe(400);
  });

  it("lists joined coaches only", async () => {
    trainings = [{ coachId: "invitedCoach", players: ["playerA"], ...slot(-1) }];
    const res = await load("headA");
    expect(res.status).toBe(200);
    expect(res.body.data.coaches.map((c: Row) => c.coachId)).toEqual(["headA", "coachA"]);
    expect(JSON.stringify(res.body)).not.toContain("invitedCoach");
  });
});

describe("GET /api/academies/:id/load — what counts", () => {
  it("sends counts and hours only, never anything from a session", async () => {
    assignments = [{ coachId: "coachA", playerId: "playerA" }];
    trainings = [{ coachId: "coachA", players: ["playerA", "outsider"], ...slot(-1, 2) }];
    events = [{ createdBy: "coachA", playerId: "playerA", ...slot(1) }];
    const res = await load("headA");

    const text = JSON.stringify(res.body);
    for (const leak of [SECRET, "outsider", "playerA"]) expect(text).not.toContain(leak);
    expect(Object.keys(rowFor(res.body, "coachA")).sort()).toEqual(
      ["assignedPlayers", "coachId", "last28", "last7", "next7"],
    );
    // Nothing private is even asked of the database.
    expect(firstCallArg<{ select: object }>(db.training.findMany).select).toEqual({
      coachId: true,
      startDate: true,
      endDate: true,
    });
    expect(Object.keys(firstCallArg<{ select: object }>(db.calendarEvent.findMany).select)).not.toContain("title");
  });

  it("leaves out sessions with non-members and invited players entirely", async () => {
    trainings = [
      { coachId: "coachA", players: ["outsider"], ...slot(-1) },
      { coachId: "coachA", players: ["invitedPlayer"], ...slot(-2) },
      { coachId: "coachA", players: [], ...slot(-3) },
    ];
    events = [{ createdBy: "coachA", playerId: "outsider", ...slot(1) }];
    const res = await load("headA");
    expect(rowFor(res.body, "coachA")).toMatchObject({ last7: none, last28: none, next7: none });
  });

  it("splits the windows and skips cancelled and non-training entries", async () => {
    trainings = [
      { coachId: "coachA", players: ["playerA"], ...slot(-2, 1.5) },
      { coachId: "coachA", players: ["playerA"], ...slot(-20, 2) },
      { coachId: "coachA", players: ["playerA"], ...slot(-30) },
      { coachId: "coachA", players: ["playerA"], ...slot(3) },
      { coachId: "coachA", players: ["playerA"], ...slot(8) },
      { coachId: "coachA", players: ["playerA"], ...slot(-1), status: "cancelled" },
    ];
    events = [
      { createdBy: "coachA", playerId: "playerA", ...slot(-3), state: "cancelled" },
      { createdBy: "coachA", playerId: "playerA", ...slot(-4), type: "match" },
    ];
    const res = await load("headA");
    expect(rowFor(res.body, "coachA")).toMatchObject({
      last7: { sessions: 1, hours: 1.5 },
      last28: { sessions: 2, hours: 3.5 },
      next7: { sessions: 1, hours: 1 },
    });
  });

  it("counts one slot once and overlapping hours once", async () => {
    trainings = [{ coachId: "coachA", players: ["playerA"], ...slot(-1, 2) }];
    events = [
      // The same slot again, one row per player.
      { createdBy: "coachA", playerId: "playerA", ...slot(-1, 2) },
      { createdBy: "coachA", playerId: "playerA2", ...slot(-1, 2) },
      // Starts an hour in and runs an hour past.
      { createdBy: "coachA", playerId: "playerA2", ...slot(-1 + 1 / 24, 2) },
    ];
    const res = await load("headA");
    expect(rowFor(res.body, "coachA").last7).toEqual({ sessions: 2, hours: 3 });
  });

  it("expands a weekly calendar event into each window", async () => {
    events = [
      {
        createdBy: "coachA",
        playerId: "playerA",
        ...slot(-22),
        recurrence: { frequency: "weekly", endType: "never" },
      },
    ];
    const row = rowFor((await load("headA")).body, "coachA");
    expect(row.last7.sessions).toBe(1);
    expect(row.last28.sessions).toBe(4);
    expect(row.next7.sessions).toBe(1);
  });

  it("averages across the academy's coaches, including one with nothing", async () => {
    assignments = [
      { coachId: "coachA", playerId: "playerA" },
      { coachId: "coachA", playerId: "playerA2" },
      { coachId: "coachA", playerId: "outsider" },
    ];
    trainings = [{ coachId: "coachA", players: ["playerA"], ...slot(2, 3) }];
    const res = await load("headA");
    expect(rowFor(res.body, "coachA").assignedPlayers).toBe(2);
    expect(res.body.data.average).toMatchObject({ assignedPlayers: 1, next7: { sessions: 0.5, hours: 1.5 } });
  });
});
