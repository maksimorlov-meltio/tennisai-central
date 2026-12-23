// ============================================================================
// GET /api/coach/players — the coach's roster and who last logged what.
//
// Proved: only a coach gets it; the list is exactly the linked players; what a
// coach or a parent wrote does not count as the player logging; team feedback
// is credited to whoever submitted it; and income never moves the date.
// ============================================================================

import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));

import { prisma } from "../db";
import { coachRouter } from "../coach/routes";
import { bearer, createTestApp, firstCallArg, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/coach", coachRouter]]);
const get = (as = "coach-1") => request(app).get("/api/coach/players").set("Authorization", bearer(as));

const at = (day: string) => new Date(`2026-11-${day}T10:00:00.000Z`);
const SAM = { id: "p1", publicId: "TAI-P-1", firstName: "Sam", lastName: "One" };
const ANA = { id: "p2", publicId: "TAI-P-2", firstName: "Ana", lastName: "Two" };

/** p1 is assigned, p2 is connected. */
function linkedToBoth() {
  db.user.findUnique.mockResolvedValue({ role: "coach" });
  db.coachAssignment.findMany.mockResolvedValue([{ playerId: "p1" }]);
  db.connectionRequest.findMany.mockResolvedValue([{ fromUserId: "p2", toUserId: "coach-1" }]);
  db.user.findMany.mockResolvedValue([ANA, SAM]);
}

beforeEach(() => vi.resetAllMocks());

describe("GET /api/coach/players", () => {
  it.each(["player", "observer", "admin"])("refuses a %s before reading anything", async (role) => {
    db.user.findUnique.mockResolvedValue({ role });
    const res = await get("someone");
    expect(res.status).toBe(403);
    expect(db.user.findMany).not.toHaveBeenCalled();
    expect(db.financeEntry.groupBy).not.toHaveBeenCalled();
  });

  it("asks for a token", async () => {
    expect((await request(app).get("/api/coach/players")).status).toBe(401);
  });

  it("with no linked player: an empty list, and no record is read", async () => {
    db.user.findUnique.mockResolvedValue({ role: "coach" });
    db.coachAssignment.findMany.mockResolvedValue([]);
    db.connectionRequest.findMany.mockResolvedValue([]);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(db.match.groupBy).not.toHaveBeenCalled();
  });

  it("every read is scoped to the linked players, and links are read as active only", async () => {
    linkedToBoth();
    await get();
    expect(firstCallArg(db.coachAssignment.findMany)).toMatchObject({ where: { coachId: "coach-1", status: "active" } });
    expect(firstCallArg(db.connectionRequest.findMany)).toMatchObject({ where: { status: "active" } });
    const ids = { playerId: { in: ["p2", "p1"] } };
    expect(firstCallArg(db.match.groupBy)).toMatchObject({ where: ids });
    expect(firstCallArg(db.equipmentItem.groupBy)).toMatchObject({ where: ids });
    expect(firstCallArg(db.stringSetup.groupBy)).toMatchObject({ where: ids });
    expect(firstCallArg(db.training.findMany)).toMatchObject({ where: { participants: { some: ids } } });
    // Income must not be able to move "last logged".
    expect(firstCallArg(db.financeEntry.groupBy)).toMatchObject({ where: { ...ids, kind: "expense" } });
  });

  it("the newest thing the player did themselves wins; what others wrote is ignored", async () => {
    linkedToBoth();
    db.match.groupBy.mockResolvedValue([
      { playerId: "p1", createdBy: "p1", _max: { createdAt: at("05") } },
      { playerId: "p1", createdBy: "coach-1", _max: { createdAt: at("28") } },
    ]);
    db.financeEntry.groupBy.mockResolvedValue([
      { playerId: "p1", createdById: null, _max: { createdAt: at("08") } },
      { playerId: "p1", createdById: "parent-1", _max: { createdAt: at("27") } },
    ]);
    // A team session both attended; p2 was the one who answered.
    db.training.findMany.mockResolvedValue([
      { playerSessionFeedback: { feeling: "good", submittedBy: "p2", submittedAt: at("20").toISOString() } },
      { playerSessionFeedback: { feeling: "good" } },
    ]);

    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { id: "p2", playerPublicId: "TAI-P-2", firstName: "Ana", lastName: "Two", lastLogged: { at: at("20").toISOString(), kind: "session_feedback" } },
      { id: "p1", playerPublicId: "TAI-P-1", firstName: "Sam", lastName: "One", lastLogged: { at: at("08").toISOString(), kind: "expense" } },
    ]);
  });

  it("a player who logged nothing is null, not a date", async () => {
    linkedToBoth();
    const res = await get();
    expect(res.body.data.map((p: { lastLogged: unknown }) => p.lastLogged)).toEqual([null, null]);
  });
});

describe("last logged counts every player's own check-in on a shared session", () => {
  it("reads each entry inside the one column", async () => {
    linkedToBoth();
    db.training.findMany.mockResolvedValue([
      {
        participants: [{ playerId: "p1" }, { playerId: "p2" }],
        playerSessionFeedback: {
          byPlayer: {
            p1: { feeling: "good", submittedAt: at("21").toISOString() },
            p2: { feeling: "bad", submittedAt: at("22").toISOString() },
          },
        },
      },
    ]);

    const res = await get();
    expect(res.body.data.map((p: { id: string; lastLogged: { at: string } }) => [p.id, p.lastLogged.at])).toEqual([
      ["p2", at("22").toISOString()],
      ["p1", at("21").toISOString()],
    ]);
  });
});
