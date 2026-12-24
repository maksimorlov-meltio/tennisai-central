// ============================================================
// TennisAI — Everything computed about one player's matches, in one read.
//
// For code that builds on the numbers (advice, reports): the same figures the
// Stats page and the coach's player file show, from the same functions.
//
// Carries NO name and NO free text — no opponents, rackets, notes, competition
// or conditions — so it can be handed on without filtering. It authorizes
// nobody: the caller must have established `assertIsPlayerOrCoach` first, since
// the tag counts are the player's and the coach's only.
// ============================================================

import { prisma } from "../db";
import {
  computeAggregateStats,
  computeMatchTrends,
  type AggregateMatchStats,
  type MatchTrends,
} from "../stats/compute";
import type { MatchRecord } from "../stats/record";
import { readScoreSets } from "../stats/setRules";
import { summarizePlayer, type PlayerIssueSummary } from "./issueSummary";
import { MATCH_ISSUE_SUMMARY_DEFAULT_MATCHES } from "./issues.schema";

export interface MatchFacts
  extends Omit<AggregateMatchStats, "record" | "racquets" | "matchesWithoutRacquet"> {
  playerId: string;
  record: Omit<MatchRecord, "opponents">;
  trends: MatchTrends;
  /** Tag counts over the last few matches; see issueSummary.ts. */
  issues: PlayerIssueSummary;
}

/** Tag counts over the player's last `matches` matches. */
export async function loadPlayerIssueSummary(playerId: string, matches: number): Promise<PlayerIssueSummary> {
  const rows = await prisma.match.findMany({
    where: { playerId },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: matches,
    select: {
      id: true,
      date: true,
      result: true,
      scoreSets: true,
      issues: {
        include: { author: { select: { id: true, firstName: true, lastName: true, role: true } } },
        orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
      },
    },
  });
  return summarizePlayer(playerId, rows, { matches });
}

export async function loadMatchFacts(
  playerId: string,
  options: { issueMatches?: number; now?: Date } = {},
): Promise<MatchFacts> {
  const [stored, issues] = await Promise.all([
    prisma.match.findMany({
      where: { playerId },
      orderBy: { date: "desc" },
      select: {
        id: true,
        date: true,
        surface: true,
        result: true,
        scoreSets: true,
        firstServeAttempts: true,
        firstServesIn: true,
        firstServePointsWon: true,
        secondServePlayed: true,
        secondServePointsWon: true,
        aces: true,
        doubleFaults: true,
        returnPointsPlayed: true,
        returnPointsWon: true,
        winners: true,
        forcedErrors: true,
        unforcedErrors: true,
        breakPointsCreated: true,
        breakPointsConverted: true,
        breakPointsFaced: true,
        breakPointsSaved: true,
        netApproaches: true,
        netPointsWon: true,
      },
    }),
    loadPlayerIssueSummary(playerId, options.issueMatches ?? MATCH_ISSUE_SUMMARY_DEFAULT_MATCHES),
  ]);
  const rows = stored.map((m) => ({ ...m, scoreSets: readScoreSets(m.scoreSets) }));
  const { record, racquets: _racquets, matchesWithoutRacquet: _untagged, ...stats } = computeAggregateStats(rows);
  const { opponents: _opponents, ...counts } = record;
  return {
    playerId,
    ...stats,
    record: counts,
    trends: computeMatchTrends(rows, options.now ?? new Date()),
    issues,
  };
}
