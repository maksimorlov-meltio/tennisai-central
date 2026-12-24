// ============================================================================
// TennisAI — focus routes (mounted at /api; each route carries requireAuth)
//
//   GET  /players/:playerId/focus              the player, about themselves
//   GET  /players/:playerId/briefing           a coach currently linked
//   POST /players/:playerId/briefing/writeup   the same coach; optional LLM text
//
// Parents get neither in this version. The written text goes to the coach's
// screen and nowhere else: it is not stored and not sent to the player.
// ============================================================================

import { createHash } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, HttpError, type AuthedRequest } from "../http";
import { assertIsPlayerOrCoach, getRole, requireRole } from "../authz";
import { aiConfig, completeText, AiProviderError } from "../ai/provider";
import { parseModelJson } from "../ai/trainingAdvice";
import { MONTHLY_LIMIT, generating } from "../ai/routes";
import { computeFocus } from "./engine";
import { loadFocusInput } from "./load";
import { sinceLastSession } from "./changes";
import {
  BRIEFING_PROMPT_VERSION,
  BRIEFING_SYSTEM_PROMPT,
  buildBriefingPrompt,
  restoreName,
  writeupSchema,
} from "./writeup";

export const focusRouter = Router();

/** Write-ups per coach per UTC day. They also count towards the monthly cap. */
export const DAILY_WRITEUP_LIMIT = 20;
/** Minimum gap between two write-ups about the same player by the same coach. */
export const PLAYER_COOLDOWN_MINUTES = 10;

const REPORT_TYPE = "player_briefing";

async function assertLinkedCoach(coachId: string, playerId: string): Promise<void> {
  if (coachId === playerId) throw new HttpError(403, "Only the player's coach can see this");
  await assertIsPlayerOrCoach(coachId, playerId);
}

/** Where this coach stands against the caps, for this player. */
async function allowance(coachId: string, playerId: string, now: Date) {
  const periodKey = now.toISOString().slice(0, 7);
  const [counter, usedToday, last] = await Promise.all([
    prisma.aiUsageCounter.findUnique({ where: { userId_periodKey: { userId: coachId, periodKey } } }),
    prisma.aiGeneration.count({
      where: { userId: coachId, reportType: REPORT_TYPE, createdAt: { gte: new Date(now.toISOString().slice(0, 10)) } },
    }),
    // A provider that could not be reached produced nothing, so it starts no cool-down.
    prisma.aiGeneration.findFirst({
      where: { userId: coachId, reportType: REPORT_TYPE, reportId: playerId, status: { not: "provider_error" } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  const waitMs = last ? last.createdAt.getTime() + PLAYER_COOLDOWN_MINUTES * 60_000 - now.getTime() : 0;
  return {
    periodKey,
    usedToday: usedToday ?? 0,
    dailyLimit: DAILY_WRITEUP_LIMIT,
    usedThisMonth: counter?.reportsGenerated ?? 0,
    monthlyLimit: MONTHLY_LIMIT,
    cooldownMinutesLeft: waitMs > 0 ? Math.ceil(waitMs / 60_000) : 0,
  };
}

async function briefingFor(coachId: string, playerId: string, now: Date) {
  const input = await loadFocusInput(prisma, playerId, coachId, now);
  return { focus: computeFocus(input, "coach"), changes: sinceLastSession(input) };
}

focusRouter.get(
  "/players/:playerId/focus",
  requireAuth,
  asyncHandler(async (req: AuthedRequest, res) => {
    const { playerId } = req.params;
    if (req.userId !== playerId || (await getRole(req.userId)) !== "player") {
      throw new HttpError(403, "Only the player can see this");
    }
    const input = await loadFocusInput(prisma, playerId, null, new Date());
    return ok(res, computeFocus(input, "player"));
  }),
);

focusRouter.get(
  "/players/:playerId/briefing",
  requireAuth,
  requireRole("coach"),
  asyncHandler(async (req: AuthedRequest, res) => {
    const coachId = req.userId!;
    const { playerId } = req.params;
    await assertLinkedCoach(coachId, playerId);

    const now = new Date();
    const { focus, changes } = await briefingFor(coachId, playerId, now);
    const configured = aiConfig() !== null;
    let writeup = null;
    if (configured) {
      const { periodKey: _periodKey, ...rest } = await allowance(coachId, playerId, now);
      writeup = rest;
    }
    return ok(res, { focus, changes, writeup });
  }),
);

const writeupRequest = z.object({ language: z.enum(["en", "es"]).default("en") }).strict();

focusRouter.post(
  "/players/:playerId/briefing/writeup",
  requireAuth,
  requireRole("coach"),
  asyncHandler(async (req: AuthedRequest, res) => {
    const coachId = req.userId!;
    const { playerId } = req.params;
    const { language } = writeupRequest.parse(req.body ?? {});
    await assertLinkedCoach(coachId, playerId);

    const cfg = aiConfig();
    if (!cfg) throw new HttpError(503, "AI write-ups are not switched on for this server.");

    // Shared with the other AI features: they spend the same monthly cap.
    if (generating.has(coachId)) throw new HttpError(429, "A briefing is already being written. Wait for it.");
    generating.add(coachId);
    try {
      const now = new Date();
      const limits = await allowance(coachId, playerId, now);
      if (limits.usedThisMonth >= MONTHLY_LIMIT) throw new HttpError(429, "You have used this month's AI allowance.");
      if (limits.usedToday >= DAILY_WRITEUP_LIMIT) throw new HttpError(429, "You have used today's AI briefings.");
      if (limits.cooldownMinutesLeft > 0) {
        throw new HttpError(429, `This player was just written up. Try again in ${limits.cooldownMinutesLeft} min.`);
      }

      const { focus, changes } = await briefingFor(coachId, playerId, now);
      if (focus.status === "too_little_data") {
        throw new HttpError(409, "There is too little logged to write anything true yet.");
      }
      const prompt = buildBriefingPrompt(focus, changes, language);

      // Written BEFORE the call and not caught: if the attempt cannot be
      // counted, no money is spent.
      const attempt = await prisma.aiGeneration.create({
        data: {
          userId: coachId,
          reportType: REPORT_TYPE,
          reportId: playerId,
          provider: cfg.provider,
          model: cfg.model,
          promptVersion: BRIEFING_PROMPT_VERSION,
          inputHash: createHash("sha256").update(BRIEFING_PROMPT_VERSION).update(prompt).digest("hex"),
          status: "started",
        },
        select: { id: true },
      });
      const finish = (status: string, latencyMs: number, errorMessage?: string) =>
        prisma.aiGeneration
          .update({ where: { id: attempt.id }, data: { status, latencyMs, errorMessage: errorMessage?.slice(0, 500) } })
          .catch(() => undefined);

      const started = Date.now();
      let completion;
      try {
        completion = await completeText({ system: BRIEFING_SYSTEM_PROMPT, user: prompt, maxTokens: 900 });
      } catch (err) {
        await finish("provider_error", Date.now() - started, err instanceof Error ? err.message : String(err));
        throw new HttpError(
          err instanceof AiProviderError && err.retryable ? 503 : 502,
          "The AI provider could not be reached. Nothing was written.",
        );
      }

      // The tokens are spent whether or not the answer is readable.
      console.info(
        `[ai] ${REPORT_TYPE} coach=${coachId} model=${completion.model} ` +
          `in=${completion.usage?.inputTokens ?? "?"} out=${completion.usage?.outputTokens ?? "?"}`,
      );

      let writeup;
      try {
        writeup = parseModelJson(completion.text, writeupSchema);
      } catch (err) {
        await finish("invalid_output", completion.latencyMs, err instanceof Error ? err.message : String(err));
        throw new HttpError(502, "The AI returned an answer we could not read. Nothing was written.");
      }
      await finish("success", completion.latencyMs);
      await prisma.aiUsageCounter.upsert({
        where: { userId_periodKey: { userId: coachId, periodKey: limits.periodKey } },
        create: { userId: coachId, periodKey: limits.periodKey, reportsGenerated: 1 },
        update: { reportsGenerated: { increment: 1 } },
      });

      const player = await prisma.user.findUnique({ where: { id: playerId }, select: { firstName: true } });
      return ok(res, {
        writeup: restoreName(writeup, player?.firstName ?? "the player"),
        generatedAt: new Date().toISOString(),
        model: completion.model,
        usage: completion.usage ?? null,
        usedToday: limits.usedToday + 1,
        dailyLimit: DAILY_WRITEUP_LIMIT,
        usedThisMonth: limits.usedThisMonth + 1,
        monthlyLimit: MONTHLY_LIMIT,
      });
    } finally {
      generating.delete(coachId);
    }
  }),
);
