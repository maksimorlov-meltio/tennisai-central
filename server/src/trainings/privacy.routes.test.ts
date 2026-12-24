// ============================================================================
// HTTP route tests — what a session tells people it should not.
//
//   1. A player whose link to the coach has ended is told nothing more, and an
//      edit does not destroy the record of what they did while linked.
//   2. The coach's private notes and register notes reach the owner only.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("../test/harness")).createPrismaMock() }));

import { prisma } from "../db";
import { trainingsRouter } from "./routes";
import { calendarRouter } from "../calendar/routes";
import { bearer, createTestApp, prismaMockFrom } from "../test/harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([
  ["/api/trainings", trainingsRouter],
  ["/api/calendar", calendarRouter],
]);

type Row = Record<string, unknown>;
type Participant = { playerId: string; attendance?: string | null; attendanceNote?: string | null };
const FUTURE = new Date("2099-06-01T09:00:00.000Z");
const PAST = new Date("2020-06-01T09:00:00.000Z");

const session = (o: Row & { participants?: Participant[] } = {}) => {
  const startDate = (o.startDate as Date) ?? FUTURE;
  return {
    id: "t1", title: "Squad", trainingType: "team", coachId: "coach", teamId: null, status: "scheduled", seriesId: null,
    startDate, endDate: new Date(startDate.getTime() + 3_600_000), notes: "Bring water", coachNotes: "SECRET-SESSION",
    review: { rating: 4, workedOn: "Serve" }, analysis: null, playerSessionFeedback: null, createdAt: PAST, blocks: [],
    ...o,
    participants: (o.participants ?? [{ playerId: "ana" }, { playerId: "left" }]).map((p) => ({
      attendance: null, attendanceAt: null, attendanceBy: null, attendanceNote: null,
      player: { id: p.playerId, firstName: p.playerId, lastName: "Test" }, ...p,
    })),
  };
};

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
    role: where.id.includes("oach") ? "coach" : "player", firstName: where.id, lastName: "Test",
  }));
  db.user.findMany.mockResolvedValue([]);
  // Everybody is linked to the coach except "left", whose link ended.
  db.coachAssignment.findUnique.mockImplementation(async ({ where }) => ({
    status: where.coachId_playerId.playerId === "left" ? "ended" : "active",
  }));
  db.connectionRequest.findFirst.mockResolvedValue(null);
  db.guardianship.findUnique.mockResolvedValue(null);
  db.calendarEvent.findMany.mockResolvedValue([]);
  db.notification.create.mockResolvedValue({ id: "n" });
});

/** Store the rows, and apply an update's participant changes the way the database would. */
function stored(...rows: ReturnType<typeof session>[]) {
  db.training.findUnique.mockResolvedValue(rows[0]);
  db.training.findFirst.mockResolvedValue(rows[0]);
  db.training.findMany.mockResolvedValue(rows);
  db.training.update.mockImplementation(async ({ where, data }) => {
    const row = rows.find((r) => r.id === where.id)!;
    const change = data.participants as { deleteMany?: { playerId: { in: string[] } }; create?: Participant[] } | undefined;
    const kept = row.participants.filter((p) => !change?.deleteMany?.playerId.in.includes(p.playerId));
    return session({ ...row, title: data.title ?? row.title, participants: [...kept, ...(change?.create ?? [])] });
  });
}
const edit = (body: Row) => request(app).patch("/api/trainings/t1").set("Authorization", bearer("coach")).send(body);
const told = async () => {
  await new Promise((r) => setTimeout(r, 20));
  return db.notification.create.mock.calls.map((c) => c[0].data.userId as string).sort();
};
const participantWrites = () => db.training.update.mock.calls.map((c) => c[0].data.participants);

describe("a player whose link to the coach has ended", () => {
  it.each([
    ["a new title", { title: "Call me" }],
    ["a new title with the roster the form sends", { title: "Call me", playerIds: ["ana", "left"] }],
    ["the roster without them", { title: "Call me", playerIds: ["ana"] }],
    ["a cancellation", { title: "Call me", status: "cancelled" }],
  ])("is not told about %s, and is taken off a session still to come", async (_n, body) => {
    stored(session());
    const res = await edit(body);
    expect(res.status).toBe(200);
    expect(await told()).toEqual(["ana"]);
    expect(participantWrites()).toEqual([{ deleteMany: { playerId: { in: ["left"] } } }]);
  });

  it("is not told when it is deleted", async () => {
    stored(session());
    const res = await request(app).delete("/api/trainings/t1").set("Authorization", bearer("coach"));
    expect(res.status).toBe(200);
    expect(await told()).toEqual(["ana"]);
  });

  it.each([
    ["it is over", { startDate: PAST }],
    ["they were marked", { participants: [{ playerId: "ana" }, { playerId: "left", attendance: "present" }] }],
    ["they checked in", { playerSessionFeedback: { byPlayer: { left: { feeling: "good", energyLevel: 3, submittedBy: "left", submittedAt: "2026-06-01T10:00:00.000Z" } } } }],
  ])("keeps their place on a session when %s, even if the roster omits them", async (_n, o) => {
    stored(session(o as Row));
    expect((await edit({ title: "New", playerIds: ["ana"] })).status).toBe(200);
    expect(participantWrites()).toEqual([undefined]);
    expect(await told()).toEqual(["ana"]);
  });

  it("is handled the same on every occurrence of a series, and not added to one they were not in", async () => {
    stored(
      session({ seriesId: "s" }),
      session({ id: "t2", seriesId: "s", participants: [{ playerId: "ana" }] }),
      session({ id: "t3", seriesId: "s" }),
    );
    expect((await edit({ title: "New", scope: "series", playerIds: ["ana", "left"] })).status).toBe(200);
    const off = { deleteMany: { playerId: { in: ["left"] } } };
    expect(participantWrites()).toEqual([off, undefined, off]);
    expect(await told()).toEqual(["ana"]);
  });

  it("cannot be added back", async () => {
    stored(session({ participants: [{ playerId: "ana" }] }));
    expect((await edit({ playerIds: ["ana", "left"] })).status).toBe(403);
    expect(db.training.update).not.toHaveBeenCalled();
  });
});

describe("what the coach wrote for himself", () => {
  const register = [
    { playerId: "ana", attendance: "late", attendanceNote: "SECRET-MARK" },
    { playerId: "bob", attendance: "absent", attendanceNote: "SECRET-BOB" },
    { playerId: "peerCoach" },
  ];
  const PATHS = ["/api/trainings", "/api/trainings/t1", "/api/calendar/events", "/api/calendar/events/e1"];
  const read = (path: string, as: string) => request(app).get(path).set("Authorization", bearer(as));

  beforeEach(() => {
    stored(session({ participants: register }));
    const event = {
      id: "e1", title: "Gym", type: "training", startDate: FUTURE, endDate: FUTURE, playerId: "ana", createdBy: "coach",
      coachNotes: "SECRET-EVENT", description: "Bring shoes", recurrence: null,
    };
    db.calendarEvent.findMany.mockResolvedValue([event]);
    db.calendarEvent.findFirst.mockResolvedValue(event);
    db.calendarEvent.findUnique.mockResolvedValue(event);
    db.calendarEvent.update.mockResolvedValue(event);
  });

  it.each(PATHS)("GET %s: the owner gets it; a player and another coach taking part do not", async (path) => {
    expect((await read(path, "coach")).text).toContain("SECRET");
    for (const who of ["ana", "peerCoach"]) {
      const res = await read(path, who);
      expect(res.status).toBe(200);
      expect(res.text).not.toContain("SECRET");
    }
  });

  it("is not in the answer to a player's own writes either", async () => {
    const checkIn = await request(app).patch("/api/trainings/t1/feedback").set("Authorization", bearer("ana")).send({ feeling: "good", energyLevel: 3 });
    const event = await request(app).patch("/api/calendar/events/e1").set("Authorization", bearer("ana")).send({ location: "Hall" });
    expect([checkIn.status, event.status]).toEqual([200, 200]);
    expect(checkIn.text + event.text).not.toContain("SECRET");
  });

  it("a player gets their own mark, nobody else's; what is written for players stays", async () => {
    const { data } = (await read("/api/trainings/t1", "ana")).body;
    expect(data.attendance.map((a: Row) => [a.playerId, a.status])).toEqual([["ana", "late"]]);
    expect(data).toMatchObject({ notes: "Bring water", review: { workedOn: "Serve" } });
    expect((await read("/api/trainings/t1", "coach")).body.data.attendance).toHaveLength(3);
  });
});
