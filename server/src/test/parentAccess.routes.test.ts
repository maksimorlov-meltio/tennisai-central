// ============================================================================
// What a parent may read — and everything they may not.
//
// The mocks answer from a small world of accounts and links, so "parent A asks
// for child B" is decided by the real relationship helper rather than by a
// stubbed yes or no.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import express from "express";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));

import { prisma } from "../db";
import { errorHandler } from "../http";
import { bearer, createTestApp, prismaMockFrom } from "./harness";
import { parentRouter } from "../parent/routes";
import { parentReadOnly } from "../parent/readOnly";
import { matchesRouter } from "../matches/routes";
import { matchIssuesRouter } from "../matches/issues.routes";
import { calendarRouter } from "../calendar/routes";
import { playerTournamentsRouter } from "../tournaments/routes";
import { trainingsRouter } from "../trainings/routes";

const db = prismaMockFrom(prisma);

const app = createTestApp([
  ["/api/parent", parentRouter],
  ["/api/matches", matchesRouter],
  ["/api", matchIssuesRouter],
  ["/api/calendar", calendarRouter],
  ["/api/player-tournaments", playerTournamentsRouter],
  ["/api/trainings", trainingsRouter],
]);

interface Account {
  id: string;
  role: string;
  firstName: string;
  lastName: string;
  publicId: string;
  email: string;
  emailVerified: boolean;
  dateOfBirth: string | null;
  guardianConsentRequired: boolean;
  guardianConsentAt: Date | null;
  guardianEmail: string | null;
}

const year = new Date().getUTCFullYear();
function account(id: string, role: string, extra: Partial<Account> = {}): Account {
  return {
    id,
    role,
    firstName: id,
    lastName: "Test",
    publicId: `TAI-${id}`,
    email: `${id}@example.com`,
    emailVerified: true,
    dateOfBirth: role === "player" ? `${year - 15}-01-01` : "1980-01-01",
    guardianConsentRequired: false,
    guardianConsentAt: null,
    guardianEmail: null,
    ...extra,
  };
}

let users: Account[];
let connections: { fromUserId: string; toUserId: string; status: string }[];
let guardianships: { guardianId: string; juniorPlayerId: string; parentalConsent: boolean }[];

/** Just enough of Prisma's `where` for the link lookups. */
function matches(row: Record<string, unknown>, where: Record<string, unknown> | undefined): boolean {
  return Object.entries(where ?? {}).every(([key, cond]) => {
    if (key === "OR") return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
    if (cond && typeof cond === "object" && "in" in cond) return (cond as { in: unknown[] }).in.includes(row[key]);
    return row[key] === cond;
  });
}

const start = new Date("2027-01-05T10:00:00Z");
const end = new Date("2027-01-05T11:00:00Z");

const groupTraining = {
  id: "t-group",
  title: "Squad session",
  description: "Ana and childB: work on the toss",
  goal: "childB to stop rushing",
  trainingType: "team",
  coachId: "coach",
  teamId: "team-1",
  status: "scheduled",
  seriesId: null,
  startDate: start,
  endDate: end,
  location: "Court 2",
  intensity: "medium",
  notes: "NOTES-SECRET childB",
  coachNotes: "COACH-SECRET childB",
  review: { summary: "REVIEW-SECRET" },
  playerSessionFeedback: { note: "FEEDBACK-SECRET" },
  analysis: { text: "ANALYSIS-SECRET" },
  participants: [
    { playerId: "childA", attendance: "present", attendanceNote: "NOTE-A", player: { id: "childA", firstName: "childA", lastName: "Test" } },
    { playerId: "childB", attendance: "absent", attendanceNote: "ABSENCE-SECRET", player: { id: "childB", firstName: "childB", lastName: "Test" } },
  ],
};

const match = {
  id: "m1",
  playerId: "childA",
  opponentId: null,
  opponent: null,
  racketItemId: null,
  racketItem: null,
  academyId: null,
  date: start,
  competition: "Club open",
  surface: "clay",
  indoorOutdoor: "outdoor",
  format: "best_of_3",
  result: "win",
  scoreSets: [{ player: 6, opponent: 4 }],
  conditions: "windy",
  rallyLengthBuckets: null,
  momentumChanges: [{ set: 1, note: "MOMENTUM-SECRET" }],
  notesBySet: { "1": "SETNOTE-SECRET" },
  createdBy: "childA",
  createdAt: start,
  updatedAt: start,
};

beforeEach(() => {
  vi.resetAllMocks();
  users = [
    account("parentA", "observer"),
    account("parentB", "observer"),
    account("stranger", "observer"),
    account("childA", "player"),
    account("childB", "player"),
    account("coach", "coach"),
  ];
  connections = [
    { fromUserId: "parentA", toUserId: "childA", status: "active" },
    { fromUserId: "childB", toUserId: "parentB", status: "active" },
    { fromUserId: "stranger", toUserId: "childA", status: "pending" },
  ];
  guardianships = [];

  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    users.find((u) => u.id === where.id) ?? null,
  );
  db.user.findMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
    users.filter((u) => matches(u as unknown as Record<string, unknown>, where)),
  );
  db.connectionRequest.findFirst.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
    connections.find((c) => matches(c, where)) ?? null,
  );
  db.connectionRequest.findMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
    connections.filter((c) => matches(c, where)),
  );
  db.guardianship.findUnique.mockImplementation(
    async ({ where }: { where: { guardianId_juniorPlayerId: { guardianId: string; juniorPlayerId: string } } }) => {
      const k = where.guardianId_juniorPlayerId;
      return (
        guardianships.find((g) => g.guardianId === k.guardianId && g.juniorPlayerId === k.juniorPlayerId) ?? null
      );
    },
  );
  db.guardianship.findMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
    guardianships.filter((g) => matches(g, where)),
  );
  db.coachAssignment.findUnique.mockResolvedValue(null);
  db.training.findMany.mockImplementation(async ({ where }: { where: { participants?: { some: { playerId: string | { in: string[] } } } } }) => {
    const wanted = where.participants?.some.playerId;
    const ids = typeof wanted === "string" ? [wanted] : (wanted?.in ?? []);
    return groupTraining.participants.some((p) => ids.includes(p.playerId)) ? [groupTraining] : [];
  });
  db.match.findMany.mockResolvedValue([match]);
  db.match.findUnique.mockResolvedValue(match);
  db.stringSetup.findMany.mockResolvedValue([]);
  db.calendarEvent.findMany.mockResolvedValue([]);
  db.playerTournament.findMany.mockResolvedValue([]);
  db.aiGeneration.findMany.mockResolvedValue([]);
});

const get = (path: string, as: string) => request(app).get(path).set("Authorization", bearer(as));

/** Every route that names a child in its address. */
const CHILD_ROUTES = [
  "/api/parent/children/childA/trainings",
  "/api/matches?playerId=childA",
  "/api/matches/stats?playerId=childA",
  "/api/matches/m1",
];

describe("the linked parent", () => {
  it.each(CHILD_ROUTES)("reads %s", async (path) => {
    expect((await get(path, "parentA")).status).toBe(200);
  });

  it("lists their own child and nobody else", async () => {
    const res = await get("/api/parent/children", "parentA");
    expect(res.body.data).toEqual([{ id: "childA", publicId: "TAI-childA", firstName: "childA", lastName: "Test" }]);
  });

  it("is linked by a connection the child sent, too", async () => {
    expect((await get("/api/parent/children/childB/trainings", "parentB")).status).toBe(200);
  });

  it("is linked by a consented guardianship with no connection", async () => {
    connections = [];
    guardianships = [{ guardianId: "parentA", juniorPlayerId: "childA", parentalConsent: true }];
    for (const path of CHILD_ROUTES) expect((await get(path, "parentA")).status).toBe(200);
  });
});

describe.each([
  ["another child's parent", "parentB"],
  ["a parent whose request is still pending", "stranger"],
])("%s", (_name, who) => {
  it.each(CHILD_ROUTES)("is refused %s", async (path) => {
    const res = await get(path, who);
    // A single match hides its existence; everything else says no.
    expect(res.status).toBe(path === "/api/matches/m1" ? 404 : 403);
  });
});

describe("a revoked or unconsented link", () => {
  it.each(CHILD_ROUTES)("closes %s once the connection is revoked", async (path) => {
    connections = [{ fromUserId: "parentA", toUserId: "childA", status: "revoked" }];
    expect([403, 404]).toContain((await get(path, "parentA")).status);
    expect((await get("/api/parent/children", "parentA")).body.data).toEqual([]);
  });

  it("does not let authorship of a record outlive the link", async () => {
    connections = [];
    db.match.findUnique.mockResolvedValue({ ...match, createdBy: "parentA" });
    expect((await get("/api/matches/m1", "parentA")).status).toBe(404);
  });

  it("ignores a guardianship without parental consent", async () => {
    connections = [];
    guardianships = [{ guardianId: "parentA", juniorPlayerId: "childA", parentalConsent: false }];
    expect((await get("/api/parent/children/childA/trainings", "parentA")).status).toBe(403);
  });
});

describe("a child too young to consent for themselves", () => {
  const young = (guardianEmail: string, consentAt: Date | null) =>
    account("childA", "player", {
      dateOfBirth: `${year - 12}-01-01`,
      guardianConsentRequired: true,
      guardianEmail,
      guardianConsentAt: consentAt,
    });

  it("cannot open their record to an adult who is not the consenting guardian", async () => {
    users = users.map((u) => (u.id === "childA" ? young("someone-else@example.com", new Date()) : u));
    for (const path of CHILD_ROUTES) expect([403, 404]).toContain((await get(path, "parentA")).status);
    expect((await get("/api/parent/children", "parentA")).body.data).toEqual([]);
  });

  it("is readable by the guardian who approved the account", async () => {
    users = users.map((u) => (u.id === "childA" ? young("ParentA@example.com", new Date()) : u));
    expect((await get("/api/parent/children/childA/trainings", "parentA")).status).toBe(200);
  });

  it("is not readable before that approval", async () => {
    users = users.map((u) => (u.id === "childA" ? young("parentA@example.com", null) : u));
    expect((await get("/api/parent/children/childA/trainings", "parentA")).status).toBe(403);
  });
});

describe("what a group session tells a parent", () => {
  const LEAKS = /childB|SECRET|team-1/;

  it("carries the child's own attendance and nothing about anyone else", async () => {
    const res = await get("/api/parent/children/childA/trainings", "parentA");
    expect(res.body.data[0]).toEqual({
      id: "t-group",
      title: "Squad session",
      trainingType: "team",
      status: "scheduled",
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      location: "Court 2",
      intensity: "medium",
      isGroup: true,
      attendance: "present",
      coachName: "coach Test",
    });
    expect(JSON.stringify(res.body)).not.toMatch(LEAKS);
  });

  it("does the same on the calendar", async () => {
    const res = await get("/api/calendar/events", "parentA");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ id: "training-t-group-childA", playerId: "childA" });
    expect(JSON.stringify(res.body)).not.toMatch(LEAKS);
  });

  it("gives nothing on the general trainings routes", async () => {
    db.training.findMany.mockResolvedValue([]);
    await get("/api/trainings", "parentA");
    expect(db.training.findMany.mock.calls[0][0].where).toEqual({
      OR: [{ coachId: "parentA" }, { participants: { some: { playerId: "parentA" } } }],
    });
  });
});

describe("calendar events", () => {
  const event = (over: Record<string, unknown>) => ({
    id: "e1",
    title: "Physio",
    type: "recovery",
    state: null,
    startDate: start,
    endDate: end,
    location: null,
    description: null,
    playerId: "childA",
    playerName: null,
    teamId: null,
    tournamentId: null,
    coachNotes: "COACH-SECRET",
    createdBy: "coach",
    createdByRole: "coach",
    trainingRequestId: null,
    recurrence: null,
    ...over,
  });

  it("asks only for this parent's children and strips coach notes", async () => {
    db.calendarEvent.findMany.mockResolvedValue([event({})]);
    const res = await get("/api/calendar/events", "parentA");
    expect(JSON.stringify(res.body)).not.toContain("COACH-SECRET");
    expect(JSON.stringify(db.calendarEvent.findMany.mock.calls[0][0])).not.toContain("childB");
  });

  it("404s another child's event by id", async () => {
    db.calendarEvent.findMany.mockResolvedValue([]);
    expect((await get("/api/calendar/events/e-of-childB", "parentA")).status).toBe(404);
    expect(db.calendarEvent.findFirst).not.toHaveBeenCalled();
  });
});

describe("tournaments", () => {
  it("scopes to the linked child and drops the notes", async () => {
    db.playerTournament.findMany.mockResolvedValue([
      {
        id: "pt1",
        tournamentId: "x",
        playerId: "childA",
        status: "registered",
        notes: "NOTE-SECRET",
        player: { firstName: "childA", lastName: "Test" },
        tournament: { id: "x", name: "Open", startDate: start, endDate: end },
      },
    ]);
    const res = await get("/api/player-tournaments", "parentA");
    expect(res.status).toBe(200);
    expect(db.playerTournament.findMany.mock.calls[0][0].where).toEqual({ playerId: { in: ["childA"] } });
    expect(JSON.stringify(res.body)).not.toContain("NOTE-SECRET");
  });
});

describe("what stays closed", () => {
  it("match issues and their summaries", async () => {
    expect([403, 404]).toContain((await get("/api/matches/m1/issues", "parentA")).status);
    expect((await get("/api/players/childA/match-issues/summary", "parentA")).status).toBe(403);
    expect([403, 404]).toContain((await get("/api/matches/m1/issues/summary", "parentA")).status);
  });

  it("the free text on a match", async () => {
    const list = await get("/api/matches?playerId=childA", "parentA");
    const one = await get("/api/matches/m1", "parentA");
    for (const res of [list, one]) expect(JSON.stringify(res.body)).not.toMatch(/SECRET|windy/);
    // The player still sees their own.
    expect(JSON.stringify((await get("/api/matches/m1", "childA")).body)).toContain("SETNOTE-SECRET");
  });

  it("parent routes to anyone who is not a parent", async () => {
    for (const who of ["coach", "childA"]) {
      expect((await get("/api/parent/children", who)).status).toBe(403);
      expect((await get("/api/parent/children/childA/trainings", who)).status).toBe(403);
    }
  });
});

describe("a parent account is read-only", () => {
  const guarded = express();
  guarded.use(express.json());
  guarded.use("/api", parentReadOnly);
  guarded.all("*", (_req, res) => res.status(200).json({ reached: true }));
  guarded.use(errorHandler);

  it.each([
    ["post", "/api/matches"],
    ["patch", "/api/matches/m1"],
    ["delete", "/api/matches/m1"],
    ["post", "/api/calendar/events"],
    ["post", "/api/player-tournaments"],
    ["post", "/api/players/childA/equipment"],
    ["post", "/api/players/childA/string-setups"],
    ["put", "/api/players/childA/home-country"],
    ["post", "/api/ai/match-prep"],
    ["post", "/api/opponents"],
  ] as const)("refuses %s %s", async (method, path) => {
    const res = await request(guarded)[method](path).set("Authorization", bearer("parentA"));
    expect(res.status).toBe(403);
  });

  it.each([
    ["post", "/api/connections"],
    ["patch", "/api/me/profile"],
    ["patch", "/api/notifications/read-all"],
    ["post", "/api/players/childA/finance"],
  ] as const)("lets through %s %s, their own or grant-gated", async (method, path) => {
    const res = await request(guarded)[method](path).set("Authorization", bearer("parentA"));
    expect(res.status).toBe(200);
  });

  it("does not touch anyone else's writes", async () => {
    for (const who of ["childA", "coach"]) {
      const res = await request(guarded).post("/api/matches").set("Authorization", bearer(who));
      expect(res.status).toBe(200);
    }
  });

  it("is mounted in the real app ahead of the routers", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../index.ts", import.meta.url), "utf8");
    const guard = source.indexOf('app.use("/api", parentReadOnly)');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(source.indexOf('app.use("/api/auth"'));
    expect(source).toContain('app.use("/api/parent", parentRouter)');
  });
});
