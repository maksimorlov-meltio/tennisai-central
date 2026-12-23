// ============================================================================
// HTTP route tests — one check-in per player, and who is sent which.
//
// The data layer here keeps state: what the route writes is what the next
// request reads. It also refuses a write whose row changed since it was read,
// the way a Serializable transaction does, so the retry is exercised. That is
// an imitation of Postgres, not Postgres.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { Prisma } from "@prisma/client";

vi.mock("../db", async () => ({ prisma: (await import("../test/harness")).createPrismaMock() }));

import { prisma } from "../db";
import { trainingsRouter } from "./routes";
import { bearer, createTestApp, prismaMockFrom } from "../test/harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/trainings", trainingsRouter]]);

const COACH = "user-coach";
const ALICE = "user-alice";
const BOB = "user-bob";
const STRANGER = "user-stranger";
const PEER_COACH = "user-peer-coach";
const ROLES: Record<string, string> = {
  [COACH]: "coach",
  [PEER_COACH]: "coach",
  [ALICE]: "player",
  [BOB]: "player",
  [STRANGER]: "player",
};

let column: unknown;
let analysis: unknown;
let participantIds: string[];
let version: number;

const row = () => ({
  id: "tr-1",
  title: "Squad serve",
  description: null,
  trainingType: "team",
  coachId: COACH,
  teamId: null,
  startDate: new Date("2026-06-01T09:00:00.000Z"),
  endDate: new Date("2026-06-01T10:00:00.000Z"),
  location: null,
  goal: null,
  intensity: null,
  notes: null,
  coachNotes: null,
  review: null,
  playerSessionFeedback: column,
  analysis,
  status: "scheduled",
  seriesId: null,
  recurrence: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  participants: participantIds.map((playerId) => ({ id: `p-${playerId}`, trainingId: "tr-1", playerId, attendance: null })),
  blocks: [],
});

const conflict = () =>
  new Prisma.PrismaClientKnownRequestError("write conflict", { code: "P2034", clientVersion: "test" });

/** Snapshot on read; the commit fails if someone else wrote in between. */
async function transaction(fn: (tx: unknown) => Promise<unknown>) {
  let seen = -1;
  return fn({
    training: {
      findUnique: async () => {
        seen = version;
        const snapshot = row();
        await new Promise((resolve) => setTimeout(resolve, 5));
        return snapshot;
      },
      update: async ({ data }: { data: { playerSessionFeedback: unknown } }) => {
        if (seen !== version) throw conflict();
        column = data.playerSessionFeedback;
        version += 1;
        return row();
      },
    },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  column = null;
  analysis = null;
  participantIds = [ALICE, BOB];
  version = 0;
  db.$transaction.mockImplementation(transaction);
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({ role: ROLES[where.id] }));
  db.training.findMany.mockImplementation(async () => [row()]);
  db.training.findFirst.mockImplementation(async () => row());
});

const checkIn = (who: string, body: Record<string, unknown>) =>
  request(app)
    .patch("/api/trainings/tr-1/feedback")
    .set("Authorization", bearer(who))
    .send({ feeling: "good", energyLevel: 3, ...body });

const list = async (who: string) =>
  (await request(app).get("/api/trainings").set("Authorization", bearer(who))).body.data[0];
const detail = async (who: string) =>
  (await request(app).get("/api/trainings/tr-1").set("Authorization", bearer(who))).body.data;

const who = (training: { sessionCheckIns?: { submittedBy?: string }[] }) =>
  training.sessionCheckIns?.map((c) => c.submittedBy);

describe("two players on one group session", () => {
  it("keeps both when one checks in after the other", async () => {
    await checkIn(ALICE, { note: "ALICE-NOTE" }).expect(200);
    await checkIn(BOB, { note: "BOB-NOTE", feeling: "bad" }).expect(200);
    const seen = await detail(COACH);
    expect(who(seen)).toEqual([ALICE, BOB]);
    expect(seen.sessionCheckIns.map((c: { note: string }) => c.note)).toEqual(["ALICE-NOTE", "BOB-NOTE"]);
  });

  it("keeps both when they submit at the same moment", async () => {
    const [a, b] = await Promise.all([checkIn(ALICE, {}), checkIn(BOB, {})]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(who(await detail(COACH))).toEqual([ALICE, BOB]);
    // One of them collided and went round again.
    expect(db.$transaction.mock.calls.length).toBeGreaterThan(2);
    for (const call of db.$transaction.mock.calls) expect(call[1]).toEqual({ isolationLevel: "Serializable" });
  });

  it("answers 409 and writes nothing when the conflict never clears", async () => {
    db.$transaction.mockRejectedValue(conflict());
    const res = await checkIn(ALICE, {});
    expect(res.status).toBe(409);
    expect(db.$transaction).toHaveBeenCalledTimes(8);
    expect(column).toBeNull();
  });

  it("does not retry any other failure", async () => {
    db.$transaction.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await checkIn(ALICE, {})).status).toBe(500);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });
});

describe("a player is only ever sent their own", () => {
  it("in the list, the detail and the answer to their own save", async () => {
    await checkIn(BOB, { note: "BOB-NOTE" }).expect(200);

    const saved = await checkIn(ALICE, { note: "ALICE-NOTE" });
    expect(who(saved.body.data)).toEqual([ALICE]);
    for (const seen of [saved.body.data, await list(ALICE), await detail(ALICE)]) {
      expect(who(seen)).toEqual([ALICE]);
      expect(JSON.stringify(seen)).not.toContain("BOB-NOTE");
      expect(seen).not.toHaveProperty("playerSessionFeedback");
    }
    expect(JSON.stringify(await list(BOB))).not.toContain("ALICE-NOTE");
  });

  it("looks the same whether or not a team-mate has answered", async () => {
    const before = [await list(ALICE), await detail(ALICE)];
    await checkIn(BOB, { note: "BOB-NOTE" }).expect(200);
    expect([await list(ALICE), await detail(ALICE)]).toEqual(before);
    expect(before[0]).not.toHaveProperty("sessionCheckIns");
  });

  it("gives the coach everyone's, in the list and the detail", async () => {
    await checkIn(ALICE, {});
    await checkIn(BOB, {});
    expect(who(await list(COACH))).toEqual([ALICE, BOB]);
    expect(who(await detail(COACH))).toEqual([ALICE, BOB]);
  });

  it("gives a coach who takes part in the session everyone's too", async () => {
    participantIds = [ALICE, BOB, PEER_COACH];
    await checkIn(ALICE, {});
    await checkIn(BOB, {});
    expect(who(await list(PEER_COACH))).toEqual([ALICE, BOB]);
    expect(who(await detail(PEER_COACH))).toEqual([ALICE, BOB]);
  });

  it("keeps a team-mate's answers out of a summary stored before this change", async () => {
    analysis = { summary: "Squad ran. Player reported feeling awful with energy 1/5 (Felt tired, Too hard). Overall, fine." };
    expect((await detail(ALICE)).analysis.summary).toBe("Squad ran. Overall, fine.");
    expect((await list(BOB)).analysis.summary).toBe("Squad ran. Overall, fine.");
    expect((await detail(COACH)).analysis.summary).toContain("feeling awful");
  });
});

describe("legacy single-object rows", () => {
  beforeEach(() => {
    column = { feeling: "awful", energyLevel: 1, tags: [], note: "BOB-OLD", submittedBy: BOB };
  });

  it("belong to the stamped author and are not sent to another participant", async () => {
    expect(who(await detail(BOB))).toEqual([BOB]);
    expect(who(await detail(COACH))).toEqual([BOB]);
    for (const seen of [await list(ALICE), await detail(ALICE)]) {
      expect(seen).not.toHaveProperty("sessionCheckIns");
      expect(JSON.stringify(seen)).not.toContain("BOB-OLD");
    }
  });

  it("are kept when another participant checks in", async () => {
    await checkIn(ALICE, {}).expect(200);
    expect(who(await detail(COACH))).toEqual([ALICE, BOB]);
    expect(JSON.stringify(await detail(BOB))).toContain("BOB-OLD");
  });

  it("unsigned on a group session: sent to the coach and to no player", async () => {
    column = { feeling: "okay", energyLevel: 3, tags: [], note: "UNSIGNED" };
    expect(JSON.stringify(await detail(COACH))).toContain("UNSIGNED");
    for (const id of [ALICE, BOB]) expect(JSON.stringify(await detail(id))).not.toContain("UNSIGNED");
  });
});

describe("who may submit", () => {
  it("refuses a participant writing as someone else", async () => {
    await checkIn(BOB, { note: "BOB-NOTE" });
    for (const forged of [{ submittedBy: BOB }, { playerId: BOB }, { byPlayer: { [BOB]: {} } }]) {
      expect((await checkIn(ALICE, forged)).status).toBe(400);
    }
    expect((column as { byPlayer: object }).byPlayer).toEqual({ [BOB]: expect.objectContaining({ note: "BOB-NOTE" }) });
  });

  it("refuses a player who is not in the session", async () => {
    expect((await checkIn(STRANGER, {})).status).toBe(403);
    expect(column).toBeNull();
  });
});
