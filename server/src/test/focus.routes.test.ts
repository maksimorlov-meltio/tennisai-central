// ============================================================================
// HTTP route tests — /api/players/:id/focus and /briefing
//
// Who may read each, what reaches the provider, and the caps. The provider is
// mocked: no network call, no key.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../db", async () => ({ prisma: (await import("./harness")).createPrismaMock() }));

const provider = vi.hoisted(() => ({
  config: null as { provider: string; model: string; apiKey: string } | null,
  text: "",
  fail: null as Error | null,
  prompts: [] as { system: string; user: string }[],
  delayMs: 0,
}));

vi.mock("../ai/provider", () => {
  class AiProviderError extends Error {
    constructor(message: string, readonly retryable = false) {
      super(message);
    }
  }
  return {
    AiProviderError,
    aiConfig: () => provider.config,
    isAiConfigured: () => provider.config !== null,
    completeText: async (args: { system: string; user: string }) => {
      provider.prompts.push(args);
      await new Promise((r) => setTimeout(r, provider.delayMs));
      if (provider.fail) throw provider.fail;
      return { text: provider.text, model: "test-model", provider: "anthropic", latencyMs: 5, usage: { inputTokens: 400, outputTokens: 90 } };
    },
  };
});

import { prisma } from "../db";
import { AiProviderError } from "../ai/provider";
import { focusRouter, DAILY_WRITEUP_LIMIT } from "../focus/routes";
import { bearer, createTestApp, firstCallArg, prismaMockFrom } from "./harness";

const db = prismaMockFrom(prisma);
const app = createTestApp([["/api", focusRouter]]);

const PLAYER = "user-player";
const COACH = "user-coach";
const ROLES: Record<string, string> = {
  [PLAYER]: "player",
  [COACH]: "coach",
  "coach-unlinked": "coach",
  "coach-former": "coach",
  parent: "observer",
  "academy-admin": "admin",
  "coach-of-parent": "coach",
  colleague: "coach",
};
const ago = (days: number) => new Date(Date.now() - days * 86_400_000);

/** Every free-text or identifying value a minor or their record could hold. */
const SECRETS = [
  "Zebedee", "Quillfeather", "SECRETNOTE", "Rival Nadalson", "Thursday grudge session", "2011-03-14",
  "Villanueva", "Zed's lucky racket", "left knee hurts", "Vic Junior Open", "zeb@example.test", PLAYER, COACH,
];

/** Rows carrying all of it, as if a select had let it through. */
function stuffed() {
  const noise = { notes: "SECRETNOTE", title: "Thursday grudge session", location: "Villanueva", opponentName: "Rival Nadalson" };
  db.match.findMany.mockResolvedValue(
    [1, 2, 3].map((d) => ({
      ...noise,
      competition: "Vic Junior Open",
      conditions: "left knee hurts",
      date: ago(d),
      createdAt: ago(d),
      result: "loss",
      format: "best_of_3",
      scoreSets: [{ player: 6, opponent: 4 }, { player: 2, opponent: 6 }, { player: 3, opponent: 6, note: "SECRETNOTE" }],
      issues: [
        { tag: "serve", createdAt: ago(d), note: "SECRETNOTE left knee hurts" },
        { tag: "left knee hurts", createdAt: ago(d), note: "" },
      ],
    })),
  );
  db.training.findMany.mockResolvedValue(
    [1, 2, 3].map((d) => ({
      ...noise,
      coachId: COACH,
      endDate: ago(d),
      participants: [{ playerId: PLAYER, attendance: "present", attendanceNote: "SECRETNOTE" }],
      playerSessionFeedback: {
        byPlayer: {
          [PLAYER]: { feeling: "bad", energyLevel: 1, tags: ["Felt tired", "left knee hurts"], note: "SECRETNOTE", submittedAt: ago(d).toISOString() },
        },
      },
    })),
  );
  const set = (over: object) => ({
    racketItemId: "r1",
    racketItem: { name: "Zed's lucky racket" },
    strungAt: ago(90),
    retiredAt: ago(60),
    retiredReason: "broke",
    hoursPlayed: 10,
    notes: "SECRETNOTE",
    stringerName: "Quillfeather",
    ...over,
  });
  db.stringSetup.findMany.mockResolvedValue([set({}), set({}), set({ retiredAt: null, retiredReason: null, hoursPlayed: 19 })]);
  db.playerTournament.findFirst.mockResolvedValue({ notes: "SECRETNOTE", tournament: { name: "Vic Junior Open", startDate: ago(-5) } });
  db.playerTournament.findMany.mockResolvedValue([]);
}

const VALID = JSON.stringify({
  briefing: "Player 1 had serve tagged after 3 of 3 losses.",
  suggestions: ["Ask Player 1 about the serve.", "Plan a lighter start."],
  evidenceNote: "Three matches only.",
});

beforeEach(() => {
  vi.resetAllMocks();
  provider.config = { provider: "anthropic", model: "test-model", apiKey: "unused" };
  provider.text = VALID;
  provider.fail = null;
  provider.prompts = [];
  provider.delayMs = 0;
  db.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
    role: ROLES[where.id],
    firstName: "Zebedee",
    lastName: "Quillfeather",
    email: "zeb@example.test",
    dateOfBirth: "2011-03-14",
  }));
  db.coachAssignment.findUnique.mockImplementation(async ({ where }: { where: { coachId_playerId: { coachId: string } } }) => {
    const id = where.coachId_playerId.coachId;
    return id === COACH ? { status: "active" } : id === "coach-former" ? { status: "ended" } : null;
  });
  db.connectionRequest.findFirst.mockResolvedValue(null);
  db.aiGeneration.count.mockResolvedValue(0);
  db.aiGeneration.findFirst.mockResolvedValue(null);
  db.aiGeneration.create.mockResolvedValue({ id: "gen-1" });
  db.aiGeneration.update.mockResolvedValue({});
  db.aiUsageCounter.findUnique.mockResolvedValue(null);
  db.aiUsageCounter.upsert.mockResolvedValue({});
  stuffed();
});

const get = (path: string, who?: string) => {
  const r = request(app).get(`/api/players/${PLAYER}${path}`);
  return who ? r.set("Authorization", bearer(who)) : r;
};
const write = (who: string, body: object = {}) =>
  request(app).post(`/api/players/${PLAYER}/briefing/writeup`).set("Authorization", bearer(who)).send(body);

describe("GET /focus — the player only", () => {
  it("gives the player their own items", async () => {
    const res = await get("/focus", PLAYER);
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((i: { code: string }) => i.code)).toEqual(["restring_due", "repeated_issue", "deciding_sets_lost"]);
    expect(JSON.stringify(res.body)).not.toContain("SECRETNOTE");
  });

  it.each([COACH, "parent", "coach-unlinked"])("403s %s and reads none of the player's records", async (who) => {
    expect((await get("/focus", who)).status).toBe(403);
    expect(db.match.findMany).not.toHaveBeenCalled();
    expect(db.training.findMany).not.toHaveBeenCalled();
  });

  it("401s without a token", async () => {
    expect((await get("/focus")).status).toBe(401);
  });
});

describe("briefing — the linked coach only", () => {
  it("works with no provider configured", async () => {
    provider.config = null;
    const res = await get("/briefing", COACH);
    expect(res.status).toBe(200);
    expect(res.body.data.writeup).toBeNull();
    expect(res.body.data.focus.items.length).toBeGreaterThan(0);
    expect(res.body.data.changes).not.toBeNull();
  });

  it.each(["coach-unlinked", "coach-former", PLAYER, "parent"])("403s %s for the items and the text", async (who) => {
    expect((await get("/briefing", who)).status).toBe(403);
    expect((await write(who)).status).toBe(403);
    expect(db.match.findMany).not.toHaveBeenCalled();
    expect(provider.prompts).toHaveLength(0);
  });

  it("does not read check-ins or register marks from another coach's sessions", async () => {
    const rows = await db.training.findMany();
    db.training.findMany.mockResolvedValue(rows.map((r: object) => ({ ...r, coachId: "another-coach" })));
    const res = await get("/briefing", COACH);
    expect(res.body.data.focus.totals.checkIns).toBe(0);
    expect(res.body.data.changes).toBeNull();
  });
});

describe("links that are not links to this player", () => {
  const LINKS = [["coach-of-parent", "parent"], ["parent", PLAYER], [COACH, "colleague"], ["academy-admin", PLAYER]];
  beforeEach(() => {
    db.connectionRequest.findFirst.mockImplementation(async ({ where }: { where: { OR: { fromUserId: string; toUserId: string }[] } }) =>
      LINKS.some(([a, b]) => where.OR.some((o) => o.fromUserId === a && o.toUserId === b)) ? { id: "link" } : null,
    );
  });

  it.each(["coach-of-parent", "academy-admin", "parent"])("403s %s everywhere", async (who) => {
    for (const path of ["/focus", "/briefing"]) expect((await get(path, who)).status).toBe(403);
    expect((await write(who)).status).toBe(403);
    expect(db.match.findMany).not.toHaveBeenCalled();
    expect(provider.prompts).toHaveLength(0);
  });

  it.each(["colleague", "parent", "no-such-user", COACH])("403s a coach asking about %s, in the same words", async (target) => {
    if (target !== COACH) db.coachAssignment.findUnique.mockResolvedValue(null);
    const res = await request(app).get(`/api/players/${target}/briefing`).set("Authorization", bearer(COACH));
    expect(res.status).toBe(403);
    expect(db.match.findMany).not.toHaveBeenCalled();
  });
});

describe("what leaves the server", () => {
  it("sends counts and fixed words, and none of the names, notes, titles, dates or places", async () => {
    const res = await write(COACH);
    expect(res.status).toBe(200);
    const [{ system, user }] = provider.prompts;
    for (const secret of SECRETS) expect(system + user).not.toContain(secret);
    expect(system + user).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(user).toContain('"issueTag": "serve"');
    expect(user).toContain('"Felt tired"');
    expect(user).toContain('"player": "Player 1"');
  });

  it("asks for Spanish when the coach reads Spanish, and accepts no free text from the client", async () => {
    await write(COACH, { language: "es" });
    expect(provider.prompts[0].user).toContain("in Spanish");
    expect((await write(COACH, { language: "en", note: "hi" })).status).toBe(400);
  });
});

describe("the write-up", () => {
  it("returns the text to the coach with the first name restored, stores none of it, and reports usage", async () => {
    const res = await write(COACH);
    expect(res.body.data.writeup.briefing).toBe("Zebedee had serve tagged after 3 of 3 losses.");
    expect(res.body.data).toMatchObject({ usage: { inputTokens: 400, outputTokens: 90 }, usedToday: 1, usedThisMonth: 1 });
    const stored = JSON.stringify([db.aiGeneration.create.mock.calls, db.aiGeneration.update.mock.calls]);
    expect(stored).not.toContain("tagged after");
    expect(db.notification.create).not.toHaveBeenCalled();
    expect(firstCallArg<{ data: object }>(db.aiGeneration.create).data).toMatchObject({
      userId: COACH,
      reportType: "player_briefing",
      reportId: PLAYER,
      promptVersion: "player-briefing/1",
    });
  });

  it("503s when switched off, without reading records", async () => {
    provider.config = null;
    expect((await write(COACH)).status).toBe(503);
    expect(db.match.findMany).not.toHaveBeenCalled();
  });

  it("429s at the daily cap", async () => {
    db.aiGeneration.count.mockResolvedValue(DAILY_WRITEUP_LIMIT);
    expect((await write(COACH)).status).toBe(429);
    expect(provider.prompts).toHaveLength(0);
  });

  it("429s at the monthly cap", async () => {
    db.aiUsageCounter.findUnique.mockResolvedValue({ reportsGenerated: 100 });
    expect((await write(COACH)).status).toBe(429);
    expect(provider.prompts).toHaveLength(0);
  });

  it("429s inside the per-player cool-down and reports the minutes left", async () => {
    db.aiGeneration.findFirst.mockResolvedValue({ createdAt: new Date(Date.now() - 60_000) });
    const res = await write(COACH);
    expect(res.status).toBe(429);
    expect(res.body.message).toContain("9 min");
    expect((await get("/briefing", COACH)).body.data.writeup.cooldownMinutesLeft).toBe(9);
    expect(provider.prompts).toHaveLength(0);
  });

  it("lets one of two simultaneous requests through", async () => {
    provider.delayMs = 100;
    const statuses = (await Promise.all([write(COACH), write(COACH)])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 429]);
    expect(provider.prompts).toHaveLength(1);
  });

  it("spends nothing when the attempt cannot be recorded", async () => {
    db.aiGeneration.create.mockRejectedValue(new Error("db down"));
    expect((await write(COACH)).status).toBe(500);
    expect(provider.prompts).toHaveLength(0);
  });

  it("409s with too little data", async () => {
    db.match.findMany.mockResolvedValue([]);
    db.training.findMany.mockResolvedValue([]);
    db.stringSetup.findMany.mockResolvedValue([]);
    expect((await write(COACH)).status).toBe(409);
    expect(provider.prompts).toHaveLength(0);
  });

  it("surfaces a provider error and charges nothing for it", async () => {
    provider.fail = new AiProviderError("boom", true);
    const res = await write(COACH);
    expect(res.status).toBe(503);
    expect(res.body.data).toBeUndefined();
    expect(db.aiUsageCounter.upsert).not.toHaveBeenCalled();
  });

  it("502s on an unreadable answer and returns none of it", async () => {
    provider.text = "Just tell the kid to diet.";
    const res = await write(COACH);
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain("diet");
  });
});
