// ============================================================================
// TennisAI — focus loaders: Prisma rows → the engine's plain input.
//
// THE CALLER AUTHORIZES. Every select below names its columns, and none of
// them is a note, a title, a name of a person, a date of birth, a location or
// anything about health. `loadMatchFacts` is the one function to swap for the
// match workstream's "what went wrong" summary.
//
// A coach reads check-ins and register marks only from sessions that coach ran
// (the rule the trainings API and the AI loader already follow). That another
// session took place is counted; what was said in it is not.
// ============================================================================

import type { PrismaClient } from "@prisma/client";
import { effectiveResult, type SetScore } from "../stats/setRules";
import { checkInOf } from "../trainings/sessionFeedback";
import {
  MATCH_WINDOW_DAYS,
  SESSION_WINDOW_DAYS,
  type FocusInput,
  type MatchFact,
  type RacketFact,
  type SessionFact,
} from "./engine";

const DAY = 86_400_000;

export const FEEDBACK_TAGS = new Set([
  "Too easy", "Too hard", "Good pace", "Learned a lot", "Need more practice", "Fun session",
  "Felt tired", "Great coaching", "Too long", "Too short", "Want more of this", "Felt confused",
]);
const FEELINGS = new Set(["awful", "bad", "okay", "good", "great"]);

export async function loadMatchFacts(prisma: PrismaClient, playerId: string, now: Date): Promise<MatchFact[]> {
  const rows = await prisma.match.findMany({
    where: { playerId, date: { gte: new Date(now.getTime() - MATCH_WINDOW_DAYS * DAY), lte: now } },
    orderBy: { date: "desc" },
    take: 40,
    select: {
      date: true,
      createdAt: true,
      result: true,
      format: true,
      scoreSets: true,
      issues: { select: { tag: true, createdAt: true } },
    },
  });
  return (rows ?? []).map((m) => ({
    date: m.date,
    createdAt: m.createdAt,
    // The same rule the stats use: what was recorded, else what a finished score says.
    result: effectiveResult({
      result: m.result,
      scoreSets: Array.isArray(m.scoreSets) ? (m.scoreSets as unknown as SetScore[]) : [],
    }).result,
    format: m.format,
    sets: Array.isArray(m.scoreSets) ? m.scoreSets.length : 0,
    issues: (m.issues ?? []).map((i) => ({ tag: i.tag, createdAt: i.createdAt })),
  }));
}

async function loadSessionFacts(
  prisma: PrismaClient,
  playerId: string,
  coachId: string | null,
  now: Date,
): Promise<SessionFact[]> {
  const rows = await prisma.training.findMany({
    where: {
      participants: { some: { playerId } },
      status: { not: "cancelled" },
      startDate: { gte: new Date(now.getTime() - SESSION_WINDOW_DAYS * DAY) },
      endDate: { lte: now },
    },
    orderBy: { startDate: "desc" },
    take: 80,
    select: {
      coachId: true,
      endDate: true,
      playerSessionFeedback: true,
      participants: { select: { playerId: true, attendance: true } },
    },
  });
  return (rows ?? []).map((t) => {
    const visible = coachId === null || t.coachId === coachId;
    const ids = t.participants.map((p) => p.playerId);
    const own = visible ? checkInOf(t.playerSessionFeedback, ids, playerId) : null;
    return {
      endDate: t.endDate,
      visible,
      attendance: visible ? (t.participants.find((p) => p.playerId === playerId)?.attendance ?? null) : null,
      // Only the fixed vocabulary travels on; the note is left behind here.
      checkIn: own
        ? {
            energy: own.energyLevel ?? null,
            feeling: own.feeling && FEELINGS.has(own.feeling) ? own.feeling : null,
            tags: own.tags.filter((t) => FEEDBACK_TAGS.has(t)),
          }
        : null,
    };
  });
}

async function loadRacketFacts(prisma: PrismaClient, playerId: string): Promise<RacketFact[]> {
  const rows = await prisma.stringSetup.findMany({
    where: { playerId },
    orderBy: { strungAt: "asc" },
    select: {
      racketItemId: true,
      strungAt: true,
      retiredAt: true,
      retiredReason: true,
      hoursPlayed: true,
      racketItem: { select: { name: true } },
    },
  });
  const byRacket = new Map<string, RacketFact>();
  for (const { racketItemId, racketItem, ...set } of rows ?? []) {
    const fact = byRacket.get(racketItemId) ?? { label: racketItem?.name ?? "", history: [] };
    fact.history.push(set);
    byRacket.set(racketItemId, fact);
  }
  return [...byRacket.values()];
}

/** `coachId` null means the player is reading about themselves. */
export async function loadFocusInput(
  prisma: PrismaClient,
  playerId: string,
  coachId: string | null,
  now: Date,
): Promise<FocusInput> {
  const [matches, sessions, rackets, next] = await Promise.all([
    loadMatchFacts(prisma, playerId, now),
    loadSessionFacts(prisma, playerId, coachId, now),
    loadRacketFacts(prisma, playerId),
    prisma.playerTournament.findFirst({
      where: {
        playerId,
        status: { in: ["planned", "registered"] },
        tournament: { startDate: { gte: new Date(now.toISOString().slice(0, 10)) } },
      },
      orderBy: { tournament: { startDate: "asc" } },
      select: { tournament: { select: { startDate: true } } },
    }),
  ]);
  return { now, matches, sessions, rackets, nextTournamentStart: next?.tournament.startDate ?? null };
}
