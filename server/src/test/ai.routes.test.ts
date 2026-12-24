// ============================================================================
// HTTP route tests — /api/ai
//
// Proves the things that matter about advice generated from real people's
// training records: only a coach may ask, only for players they are entitled
// to, no identity is sent to the provider, unvalidated model output is never
// returned as advice, and every attempt is recorded and counted.
//
// The provider transport is mocked — these specs must never make a network
// call, and no API key exists anywhere in them.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));

/** Mutable so each spec can decide what the "provider" does. */
const provider = vi.hoisted(() => ({
  config: null as { provider: string; model: string; apiKey: string } | null,
  text: "",
  fail: null as Error | null,
  lastPrompt: null as { system: string; user: string } | null,
  calls: 0,
  delayMs: 0,
}));

vi.mock("../ai/provider", () => {
  class AiProviderError extends Error {
    constructor(
      message: string,
      readonly retryable = false,
    ) {
      super(message);
    }
  }
  return {
    AiProviderError,
    aiConfig: () => provider.config,
    isAiConfigured: () => provider.config !== null,
    completeText: async (args: { system: string; user: string }) => {
      provider.lastPrompt = args;
      provider.calls++;
      if (provider.delayMs) await new Promise((r) => setTimeout(r, provider.delayMs));
      if (provider.fail) throw provider.fail;
      return { text: provider.text, model: "test-model", provider: "anthropic", latencyMs: 7 };
    },
  };
});

/** The conditions at the tournament — pre-computed fact, stubbed as such. */
const conditions = vi.hoisted(() => ({
  value: null as Record<string, unknown> | null,
}));

vi.mock("../conditions/service", () => ({
  loadConditions: async () => conditions.value,
}));

import { prisma } from "../db";
import { aiRouter } from "../ai/routes";
import { bearer, createTestApp, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api/ai", aiRouter]]);

const COACH = "user-coach";
const PLAYER = "user-player";

/** The caller's role. The player they ask about is always a player. */
const asRole = (role: string) =>
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
    role: where.id === PLAYER ? "player" : role,
  }));

/** The coach is connected to the player, so authz lets the request through. */
function connected() {
  db.coachAssignment.findUnique.mockResolvedValue(null);
  db.connectionRequest.findFirst.mockResolvedValue({ id: "conn-1" });
}

function sessionRow(over: Record<string, unknown> = {}) {
  return {
    title: "Serve block",
    trainingType: "individual",
    intensity: "medium",
    goal: "First-serve percentage",
    startDate: new Date("2026-06-01T09:00:00.000Z"),
    endDate: new Date("2026-06-01T10:30:00.000Z"),
    review: { rating: 4, workedOn: "Toss consistency", nextSteps: "Add pressure" },
    playerSessionFeedback: { feeling: "good", energyLevel: 4, tags: ["Good pace"], note: "" },
    participants: [{ playerId: PLAYER }],
    ...over,
  };
}

const VALID_ADVICE = JSON.stringify({
  summary: "Player 1 is serving better but tires late.",
  focusAreas: ["First serve"],
  suggestedSessions: [
    {
      title: "Serve under pressure",
      goal: "Hold first-serve percentage while fatigued",
      trainingType: "individual",
      intensity: "medium",
      durationMinutes: 90,
      rationale: "Player 1 was rated 4 with 'Add pressure' as the next step.",
      drills: ["Serve +1 with score"],
    },
  ],
  cautions: [],
});

/** A tournament with weather, so there is something to interpret. */
function tournamentConditions() {
  return {
    tournament: {
      id: "t-1",
      name: "J100 Vic",
      city: "Vic",
      country: "Spain",
      surface: "Clay",
      indoorOutdoor: "outdoor",
      ballBrand: null,
      startDate: "2026-10-01",
      endDate: "2026-10-04",
    },
    altitudeM: 480,
    altitudeSource: "catalog",
    altitudeAssumed: false,
    weather: {
      kind: "forecast",
      temperatureC: 24,
      temperatureMaxC: 28,
      temperatureMinC: 19,
      humidityPct: 50,
      source: "Open-Meteo forecast",
    },
    weatherError: null,
    physics: {
      airDensity: 1.15,
      densityVsReferencePct: -4,
      pressureHPa: 957,
      speed: "faster",
      bounce: "higher",
      drivers: ["Altitude 480 m thins the air"],
    },
    physicsBasis: "outdoor",
  };
}

const VALID_PREP = JSON.stringify({
  conditionsSummary: "Warm and dry at altitude: the ball flies.",
  ballBehaviour: "Faster through the air, higher bounce.",
  tacticalAdjustments: ["Take the ball early"],
  preparation: ["Longer warm-up on the return"],
  equipmentNotes: [],
  cautions: [],
});

beforeEach(() => {
  vi.resetAllMocks();
  conditions.value = tournamentConditions();
  db.coachAssignment.findMany.mockResolvedValue([]);
  db.connectionRequest.findMany.mockResolvedValue([]);
  db.user.findMany.mockResolvedValue([]);
  db.training.findMany.mockResolvedValue([]);
  provider.config = { provider: "anthropic", model: "test-model", apiKey: "unused-in-tests" };
  provider.text = VALID_ADVICE;
  provider.fail = null;
  provider.lastPrompt = null;
  db.aiGeneration.create.mockResolvedValue({});
  db.aiUsageCounter.upsert.mockResolvedValue({});
  db.aiUsageCounter.findUnique.mockResolvedValue(null);
});

// ── Access ──────────────────────────────────────────────────────────────────

describe("POST /api/ai/training-advice — access", () => {
  it("401s an unauthenticated caller before any lookup", async () => {
    const res = await request(app).post("/api/ai/training-advice").send({ playerIds: [PLAYER] });
    expect(res.status).toBe(401);
    expect(db.training.findMany).not.toHaveBeenCalled();
  });

  it("403s a PLAYER-role token", async () => {
    asRole("player");
    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(PLAYER))
      .send({ playerIds: [PLAYER] });
    expect(res.status).toBe(403);
    expect(db.training.findMany).not.toHaveBeenCalled();
  });

  it("403s a coach asking about a player they have no relationship with, and reads no data", async () => {
    asRole("coach");
    db.coachAssignment.findUnique.mockResolvedValue(null);
    db.connectionRequest.findFirst.mockResolvedValue(null);
    db.guardianship.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: ["someone-elses-player"] });

    expect(res.status).toBe(403);
    // The guard must run BEFORE any training rows are read.
    expect(db.training.findMany).not.toHaveBeenCalled();
  });
});

// ── Configuration ───────────────────────────────────────────────────────────

describe("POST /api/ai/training-advice — for a team", () => {
  it("leaves out a member whose link has ended instead of refusing the whole team", async () => {
    asRole("coach");
    db.team.findUnique.mockResolvedValue({ id: "team-1", coachId: COACH, members: [{ playerId: PLAYER }, { playerId: "gone" }] });
    db.coachAssignment.findUnique.mockImplementation(async ({ where }: { where: { coachId_playerId: { playerId: string } } }) =>
      ({ status: where.coachId_playerId.playerId === "gone" ? "ended" : "active" }),
    );
    db.connectionRequest.findFirst.mockResolvedValue(null);
    db.guardianship.findUnique.mockResolvedValue(null);
    db.training.findMany.mockResolvedValue([]);

    const res = await request(app).post("/api/ai/training-advice").set("Authorization", bearer(COACH)).send({ playerIds: [], teamId: "team-1" });

    // 409: allowed, and there was simply no session to advise from.
    expect(res.status).toBe(409);
    expect(JSON.stringify(db.training.findMany.mock.calls)).toContain(PLAYER);
    expect(JSON.stringify(db.training.findMany.mock.calls)).not.toContain("gone");
  });
});

describe("GET /api/ai/status", () => {
  it("reports configured state without leaking the key or model", async () => {
    const res = await request(app).get("/api/ai/status").set("Authorization", bearer(COACH));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ configured: true, provider: "anthropic" });
    expect(JSON.stringify(res.body)).not.toContain("unused-in-tests");
  });

  it("reports off when no provider is configured", async () => {
    provider.config = null;
    const res = await request(app).get("/api/ai/status").set("Authorization", bearer(COACH));
    expect(res.body.data).toEqual({ configured: false, provider: null });
  });
});

describe("POST /api/ai/training-advice — provider not configured", () => {
  it("503s and never touches the database", async () => {
    provider.config = null;
    asRole("coach");
    connected();

    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/not enabled/i);
    expect(db.training.findMany).not.toHaveBeenCalled();
    expect(db.aiGeneration.create).not.toHaveBeenCalled();
  });
});

// ── Evidence ────────────────────────────────────────────────────────────────

describe("POST /api/ai/training-advice — evidence", () => {
  it("409s rather than inventing advice when there is no completed session", async () => {
    asRole("coach");
    connected();
    db.training.findMany.mockResolvedValue([]);

    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/nothing to base advice on/i);
    expect(provider.lastPrompt).toBeNull(); // the model was never asked
  });

  it("reads only the requesting coach's own past sessions", async () => {
    asRole("coach");
    connected();
    db.training.findMany.mockResolvedValue([sessionRow()]);
    db.user.findMany.mockResolvedValue([{ id: PLAYER, firstName: "Alex" }]);

    await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    const where = db.training.findMany.mock.calls[0][0].where;
    expect(where.coachId).toBe(COACH);
    expect(where.startDate.lte).toBeInstanceOf(Date); // completed sessions only
  });

  it("sends the provider evidence but no identity", async () => {
    asRole("coach");
    connected();
    db.training.findMany.mockResolvedValue([sessionRow()]);
    db.user.findMany.mockResolvedValue([{ id: PLAYER, firstName: "Alex" }]);

    await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    const sent = provider.lastPrompt!.user;
    expect(sent).toContain("Toss consistency"); // the coach's review is there
    expect(sent).toContain("Player 1"); // pseudonymous label
    expect(sent).not.toContain("Alex"); // the real name is NOT
    expect(sent).not.toContain(PLAYER); // nor the id
    expect(sent).not.toMatch(/@/); // nor an email
  });
});

// ── Output handling ─────────────────────────────────────────────────────────

describe("POST /api/ai/training-advice — output", () => {
  it("returns validated advice with the coach's own player names restored", async () => {
    asRole("coach");
    connected();
    db.training.findMany.mockResolvedValue([sessionRow(), sessionRow()]);
    db.user.findMany.mockResolvedValue([{ id: PLAYER, firstName: "Alex" }]);

    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    expect(res.status).toBe(200);
    expect(res.body.data.advice.summary).toContain("Alex");
    expect(res.body.data.advice.summary).not.toContain("Player 1");
    expect(res.body.data.basedOn).toMatchObject({ sessions: 2, reviewed: 2, withPlayerFeedback: 2 });
    expect(res.body.data.basedOn.thin).toBe(true); // 2 < the thin threshold

    expect(db.aiGeneration.create.mock.calls[0][0].data).toMatchObject({
      userId: COACH,
      reportType: "training_plan",
      status: "success",
      promptVersion: "training-advice/2",
    });
    expect(db.aiUsageCounter.upsert).toHaveBeenCalled();
  });

  it("502s on malformed model output, records it, and returns none of the raw text", async () => {
    asRole("coach");
    connected();
    db.training.findMany.mockResolvedValue([sessionRow()]);
    provider.text = "Sure! Here are some ideas: train harder.";

    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain("train harder");
    expect(db.aiGeneration.create.mock.calls[0][0].data.status).toBe("invalid_output");
    // A failed generation must not consume the coach's quota.
    expect(db.aiUsageCounter.upsert).not.toHaveBeenCalled();
  });

  it("records a provider failure and charges nothing for it", async () => {
    asRole("coach");
    connected();
    db.training.findMany.mockResolvedValue([sessionRow()]);
    provider.fail = new Error("connect ETIMEDOUT");

    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    expect(res.status).toBe(502);
    expect(db.aiGeneration.create.mock.calls[0][0].data.status).toBe("provider_error");
    expect(db.aiUsageCounter.upsert).not.toHaveBeenCalled();
  });
});

// ── Quota ───────────────────────────────────────────────────────────────────

describe("POST /api/ai/training-advice — quota", () => {
  it("429s once the monthly limit is reached, before calling the provider", async () => {
    asRole("coach");
    connected();
    db.aiUsageCounter.findUnique.mockResolvedValue({ reportsGenerated: 100 });

    const res = await request(app)
      .post("/api/ai/training-advice")
      .set("Authorization", bearer(COACH))
      .send({ playerIds: [PLAYER] });

    expect(res.status).toBe(429);
    expect(provider.lastPrompt).toBeNull();
    expect(db.training.findMany).not.toHaveBeenCalled();
  });
});

// ── Match preparation: who hears about it ──────────────────────────────────

describe("POST /api/ai/match-prep — notifications", () => {
  it("tells every coach — assigned or connected — when a player prepares for their own event", async () => {
    db.user.findUnique.mockResolvedValue({ role: "player", firstName: "Ana", dateOfBirth: "1999-05-01" });
    db.coachAssignment.findMany.mockResolvedValue([{ coachId: COACH }]);
    // One connected coach, one connected observer: only the coach counts.
    db.connectionRequest.findMany.mockResolvedValue([
      { fromUserId: "user-coach-2", toUserId: PLAYER },
      { fromUserId: PLAYER, toUserId: "user-observer" },
    ]);
    db.user.findMany.mockResolvedValue([{ id: "user-coach-2" }]);
    db.notification.create.mockResolvedValue({ id: "n-1" });
    provider.text = VALID_PREP;

    const res = await request(app)
      .post("/api/ai/match-prep")
      .set("Authorization", bearer(PLAYER))
      .send({ tournamentId: "t-1" });

    expect(res.status).toBe(200);
    // Fire-and-forget, so let the microtask queue drain before asserting.
    await new Promise((r) => setTimeout(r, 10));
    const calls = db.notification.create.mock.calls as Array<
      [{ data: { userId: string; type: string; linkTo: string; message: string } }]
    >;
    expect(calls.map((c) => c[0].data.userId).sort()).toEqual([COACH, "user-coach-2"]);
    expect(calls[0][0].data).toMatchObject({
      type: "match_prep_ready",
      linkTo: "/tournaments/t-1#prepare",
    });
    // The coach is told who and which event — never the advice itself.
    expect(calls[0][0].data.message).toContain("Ana");
    expect(calls[0][0].data.message).toContain("J100 Vic");
    expect(calls[0][0].data.message).not.toContain("Take the ball early");
    // Only ACTIVE assignments were asked for, and only coaches among the connections.
    const where = (db.coachAssignment.findMany.mock.calls[0] as [{ where: Record<string, unknown> }])[0].where;
    expect(where).toMatchObject({ playerId: PLAYER, status: "active" });
    const coachLookup = db.user.findMany.mock.calls.find(([a]) => a.where.role);
    const userWhere = (coachLookup as [{ where: Record<string, unknown> }])[0].where;
    expect(userWhere).toMatchObject({ id: { in: ["user-coach-2", "user-observer"] }, role: "coach" });
  });

  it("tells nobody when the coach runs the preparation for their player", async () => {
    asRole("coach");
    connected();
    db.coachAssignment.findMany.mockResolvedValue([{ coachId: COACH }]);
    provider.text = VALID_PREP;

    const res = await request(app)
      .post("/api/ai/match-prep")
      .set("Authorization", bearer(COACH))
      .send({ tournamentId: "t-1", playerId: PLAYER });

    expect(res.status).toBe(200);
    await new Promise((r) => setTimeout(r, 10));
    expect(db.notification.create).not.toHaveBeenCalled();
  });

  it.each([
    ["a teenager", "2012-05-01"],
    ["a player of unknown age", null],
  ])("refuses %s, who only gets model text through a coach, and calls no provider", async (_who, dateOfBirth) => {
    db.user.findUnique.mockResolvedValue({ role: "player", firstName: "Ana", dateOfBirth });

    const res = await request(app)
      .post("/api/ai/match-prep")
      .set("Authorization", bearer(PLAYER))
      .send({ tournamentId: "t-1" });
    const status = await request(app).get("/api/ai/status").set("Authorization", bearer(PLAYER));

    expect(res.status).toBe(403);
    expect(provider.lastPrompt).toBeNull();
    expect(status.body.data).toMatchObject({ configured: true, coachOnly: true });
  });

  it("still returns the report when the coach notification fails", async () => {
    db.user.findUnique.mockResolvedValue({ role: "player", firstName: "Ana", dateOfBirth: "1999-05-01" });
    db.coachAssignment.findMany.mockRejectedValue(new Error("db down"));
    provider.text = VALID_PREP;

    const res = await request(app)
      .post("/api/ai/match-prep")
      .set("Authorization", bearer(PLAYER))
      .send({ tournamentId: "t-1" });

    expect(res.status).toBe(200);
    expect(res.body.data.prep.tacticalAdjustments).toEqual(["Take the ball early"]);
  });
});

// ── Whose check-ins reach the model ─────────────────────────────────────────
describe("training advice carries only the advised players' check-ins", () => {
  it("leaves a team-mate's answers out of the evidence", async () => {
    const { loadTrainingRows } = await import("../ai/trainingAdvice");
    db.training.findMany.mockResolvedValue([
      sessionRow({
        participants: [{ playerId: PLAYER }, { playerId: "team-mate" }],
        playerSessionFeedback: {
          byPlayer: {
            [PLAYER]: { feeling: "okay", energyLevel: 2, tags: [] },
            "team-mate": { feeling: "awful", energyLevel: 1, tags: [], note: "TEAM-MATE-NOTE" },
          },
        },
      }),
    ]);

    const rows = await loadTrainingRows(prisma, COACH, [PLAYER]);

    expect(rows[0].checkIns).toEqual([{ player: 0, feeling: "okay", energyLevel: 2, tags: [] }]);
    expect(JSON.stringify(rows)).not.toContain("TEAM-MATE-NOTE");
  });
});

describe("what the pre-existing AI features cost and send", () => {
  const advise = () =>
    request(app).post("/api/ai/training-advice").set("Authorization", bearer(COACH)).send({ playerIds: [PLAYER] });

  beforeEach(() => {
    provider.config = { provider: "anthropic", model: "test-model", apiKey: "unused" };
    provider.text = VALID_ADVICE;
    provider.fail = null;
    provider.calls = 0;
    provider.delayMs = 0;
    asRole("coach");
    connected();
    db.aiUsageCounter.findUnique.mockResolvedValue({ reportsGenerated: 99 });
    db.aiGeneration.create.mockResolvedValue({ id: "gen" });
  });

  it("lets parallel requests spend one generation, not one each, of the last in the month", async () => {
    provider.delayMs = 100;
    db.training.findMany.mockResolvedValue([sessionRow()]);
    const statuses = (await Promise.all([advise(), advise(), advise()])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 429, 429]);
    expect(provider.calls).toBe(1);
    provider.delayMs = 0;
    expect((await advise()).status).toBe(200); // released afterwards
  });

  it("replaces the player's own name wherever the coach or the player typed it", async () => {
    db.user.findMany.mockResolvedValue([{ id: PLAYER, firstName: "Zoë", lastName: "Quill" }]);
    db.training.findMany.mockResolvedValue([
      sessionRow({
        title: "Zoë: serve block",
        goal: "Get ZOË QUILL to the net",
        review: { rating: 4, workedOn: "Quill's toss", nextSteps: "zoë serves first", private: "UNREAD" },
        playerSessionFeedback: { feeling: "good", energyLevel: 4, tags: [], note: "Zoë here, Quilliam was late" },
      }),
    ]);
    const res = await advise();
    expect(res.status).toBe(200);
    const sent = provider.lastPrompt!.user;
    expect(sent).not.toMatch(/zoë|quill\b/i);
    expect(sent).not.toContain("UNREAD");
    expect(sent).toContain("Player 1's toss");
    expect(sent).toContain("Quilliam"); // whole names only
    expect(res.body.data.advice.summary).toContain("Zoë"); // the coach still reads the name
  });
});
