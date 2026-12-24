// ============================================================================
// HTTP route tests — the restring-due notification
//
// Driven through the real PATCH / POST routes and the real delivery funnel; only
// the database, the mailer and push are faked. The fake notification table
// enforces its primary key, because that IS one of the two once-only guards.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));
vi.mock("../email/mailer", () => ({ sendNotificationEmail: vi.fn() }));
vi.mock("../push/webpush", () => ({ isPushConfigured: vi.fn(), sendPushToUser: vi.fn() }));

import { prisma } from "../db";
import { sendNotificationEmail } from "../email/mailer";
import { isPushConfigured, sendPushToUser } from "../push/webpush";
import { stringSetupsRouter } from "../stringSetups/routes";
import { asMock, bearer, createTestApp, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api", stringSetupsRouter]]);
const PLAYER = "player-1";
const COACH = "coach-1";

type Row = Record<string, unknown> & { id: string };
let setups: Row[];
let sent: Array<{ id: string; userId: string; type: string; title: string; message: string; linkTo?: string }>;

const row = (o: Partial<Row> & { id: string }): Row => ({
  playerId: PLAYER, racketItemId: "eq-1", tensionMainsKg: 23, strungAt: new Date("2026-08-01T00:00:00.000Z"),
  retiredAt: null, retiredReason: null, hoursPlayed: null,
  createdAt: new Date("2026-08-01T00:00:00.000Z"), updatedAt: new Date("2026-08-01T00:00:00.000Z"), ...o,
});
const finished = (id: string, hoursPlayed: number, retiredReason: string) =>
  row({ id, hoursPlayed, retiredReason, strungAt: new Date("2026-05-01T00:00:00.000Z"), retiredAt: new Date("2026-06-01T00:00:00.000Z") });

const settle = () => new Promise((r) => setTimeout(r, 20));
async function setHours(hoursPlayed: number, id = "now") {
  const res = await request(app).patch(`/api/string-setups/${id}`).set("Authorization", bearer(PLAYER)).send({ hoursPlayed });
  await settle();
  return res;
}

beforeEach(() => {
  vi.resetAllMocks();
  sent = [];
  // Interval: (14 + 22) / 2 = 18 h.
  setups = [finished("old-1", 14, "broke"), finished("old-2", 22, "dead"), row({ id: "now", hoursPlayed: 10 })];
  db.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(db));
  db.stringSetup.findUnique.mockImplementation(async ({ where }) => ({ ...setups.find((s) => s.id === where.id)! }));
  db.stringSetup.findMany.mockImplementation(async ({ where }) =>
    setups.filter((s) => s.playerId === where.playerId && (!where.racketItemId || s.racketItemId === where.racketItemId)).map((s) => ({ ...s })));
  db.stringSetup.update.mockImplementation(async ({ where, data }) => ({ ...Object.assign(setups.find((s) => s.id === where.id)!, data) }));
  db.stringSetup.create.mockImplementation(async ({ data }) => { const r = row({ id: "new", ...data }); setups.push(r); return { ...r }; });
  db.equipmentItem.findUnique.mockResolvedValue({ name: "Pro Staff 97", playerId: PLAYER });
  db.user.findUnique.mockImplementation(async ({ where }) => ({ id: where.id, firstName: "Ana", email: `${where.id}@example.com` }));
  db.coachAssignment.findMany.mockResolvedValue([{ coachId: COACH }]);
  db.connectionRequest.findMany.mockResolvedValue([]);
  db.notificationPreference.findUnique.mockResolvedValue(null);
  db.notification.create.mockImplementation(async ({ data }) => {
    if (sent.some((n) => n.id === data.id)) throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
    sent.push(data);
    return { ...data, emailedAt: null };
  });
  asMock(isPushConfigured).mockReturnValue(true);
});

describe("restring-due notification", () => {
  it("tells the player and their coach — nobody else — when logged hours reach the interval", async () => {
    expect((await setHours(18)).status).toBe(200);
    expect(sent.map((n) => n.userId).sort()).toEqual([COACH, PLAYER]);
    expect(sent.every((n) => n.type === "restring_due")).toBe(true);
    const player = sent.find((n) => n.userId === PLAYER)!;
    expect(player.message).toBe("Your Pro Staff 97 is due for new strings: 18 h played; sets in this racket have lasted about 18 h.");
    expect(player.linkTo).toBe("/equipment");
    expect(sent.find((n) => n.userId === COACH)!.message).toMatch(/^Ana's Pro Staff 97/);
  });

  it("stays silent below the interval, and when there is no interval to compare with", async () => {
    await setHours(17);
    setups = setups.filter((s) => s.id !== "old-2");
    await setHours(400);
    expect(sent).toEqual([]);
  });

  it("fires once per set: further hours, a corrected figure, and a repeated save add nothing", async () => {
    for (const h of [18, 18, 20, 5, 19]) await setHours(h);
    expect(sent).toHaveLength(2);
    expect(sendNotificationEmail).toHaveBeenCalledTimes(2);
  });

  it("does not come back after the user deletes it and logs more hours", async () => {
    await setHours(18);
    sent = [];
    await setHours(20);
    expect(sent).toEqual([]);
  });

  it("two saves racing past the interval still deliver one each", async () => {
    // Both read the set as it was before either write.
    const before = { ...setups[2] };
    db.stringSetup.findUnique.mockImplementation(async () => ({ ...before }));
    await Promise.all([setHours(18), setHours(19)]);
    expect(db.notification.create.mock.calls.length).toBeGreaterThan(2);
    expect(sent).toHaveLength(2);
    expect(sendNotificationEmail).toHaveBeenCalledTimes(2);
  });

  it("notifies again for the NEXT set in the same racket", async () => {
    await setHours(18);
    await request(app).patch("/api/string-setups/now").set("Authorization", bearer(PLAYER)).send({ retiredAt: "2026-09-01", retiredReason: "dead" });
    setups.push(row({ id: "next", strungAt: new Date("2026-09-01T00:00:00.000Z") }));
    await setHours(18, "next");
    expect(sent.filter((n) => n.userId === PLAYER)).toHaveLength(2);
  });

  it("fires on create when a job is logged with its hours already past the interval", async () => {
    setups.pop();
    const res = await request(app).post(`/api/players/${PLAYER}/string-setups`).set("Authorization", bearer(PLAYER))
      .send({ racketItemId: "eq-1", tensionMainsKg: 23, strungAt: "2026-08-10", hoursPlayed: 25 });
    await settle();
    expect(res.status).toBe(201);
    expect(sent).toHaveLength(2);
  });

  it("another racket's history does not count", async () => {
    setups[0].racketItemId = "eq-2";
    await setHours(30);
    expect(sent).toEqual([]);
  });

  it("respects preferences: a muted category keeps the in-app row but sends no email or push", async () => {
    db.notificationPreference.findUnique.mockImplementation(async ({ where }) =>
      where.userId === PLAYER ? { emailEnabled: true, pushEnabled: true, systemNotifications: false } : null);
    await setHours(18);
    expect(sent).toHaveLength(2);
    expect(asMock(sendNotificationEmail).mock.calls.map((c) => c[0].to)).toEqual([`${COACH}@example.com`]);
    expect(asMock(sendPushToUser).mock.calls.map((c) => c[1])).toEqual([COACH]);
  });

  it("a stranger's refused save notifies nobody", async () => {
    db.coachAssignment.findUnique.mockResolvedValue(null);
    db.connectionRequest.findFirst.mockResolvedValue(null);
    db.guardianship.findUnique.mockResolvedValue(null);
    const res = await request(app).patch("/api/string-setups/now").set("Authorization", bearer("stranger")).send({ hoursPlayed: 50 });
    await settle();
    expect(res.status).toBe(403);
    expect(sent).toEqual([]);
  });

  it("a failing notification never fails the save", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.notification.create.mockRejectedValue(new Error("db down"));
    expect((await setHours(18)).status).toBe(200);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("restring reminder"), "db down");
  });

  it("the log says which set is due, on the current set only", async () => {
    setups[2].hoursPlayed = 19;
    const res = await request(app).get(`/api/players/${PLAYER}/string-setups`).set("Authorization", bearer(PLAYER));
    const byId = Object.fromEntries(res.body.data.map((s: { id: string; restring?: unknown }) => [s.id, s.restring]));
    expect(byId).toEqual({ "old-1": undefined, "old-2": undefined, now: { state: "due", dueAtHours: 18, basedOnJobs: 2 } });
  });
});
