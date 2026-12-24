// ============================================================================
// Reads the newest thing each of these players logged themselves. Used by the
// coach's roster and by the team page, so the two can never disagree.
//
// THE CALLER AUTHORIZES: pass only ids the current user may read.
// ============================================================================

import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { signedCheckIns } from "../trainings/sessionFeedback";
import { latestPerPlayer, type LastLogged, type LoggedFact } from "./lastLogged";

export async function loadLastLogged(ids: string[], now: Date): Promise<Map<string, LastLogged>> {
  if (ids.length === 0) return new Map();
  const mine = { playerId: { in: ids } };
  const [sessions, matches, notes, expenses, items, setups] = await Promise.all([
    prisma.training.findMany({
      where: { participants: { some: mine }, playerSessionFeedback: { not: Prisma.AnyNull } },
      select: { playerSessionFeedback: true, participants: { select: { playerId: true } } },
    }),
    prisma.match.groupBy({ by: ["playerId", "createdBy"], where: mine, _max: { createdAt: true } }),
    prisma.matchIssue.groupBy({ by: ["authorId"], where: { authorId: { in: ids } }, _max: { createdAt: true } }),
    // Expenses only. A coach may not see income, and "last logged yesterday"
    // with no expense behind it would tell them there was some.
    prisma.financeEntry.groupBy({
      by: ["playerId", "createdById"],
      where: { ...mine, kind: "expense" },
      _max: { createdAt: true },
    }),
    prisma.equipmentItem.groupBy({ by: ["playerId"], where: mine, _max: { createdAt: true } }),
    prisma.stringSetup.groupBy({ by: ["playerId"], where: mine, _max: { createdAt: true } }),
  ]);

  const facts: LoggedFact[] = [
    ...(sessions ?? []).flatMap(feedbackFacts),
    ...(matches ?? []).map((m) => ({
      playerId: m.playerId, authorId: m.createdBy, at: m._max.createdAt, kind: "match" as const,
    })),
    ...(notes ?? []).map((n) => ({
      playerId: n.authorId, authorId: n.authorId, at: n._max.createdAt, kind: "match_note" as const,
    })),
    ...(expenses ?? []).map((e) => ({
      // No author means the row predates grants (2026-09-21), when the route
      // let nobody but the player write one.
      playerId: e.playerId, authorId: e.createdById ?? e.playerId, at: e._max.createdAt, kind: "expense" as const,
    })),
    // Only the player can add equipment (equipment/routes.ts).
    ...(items ?? []).map((i) => ({
      playerId: i.playerId, authorId: i.playerId, at: i._max.createdAt, kind: "equipment" as const,
    })),
    // A string job has no author column, and a coach may record one too. It
    // is counted, and `kind` travels with it so the coach recognises theirs.
    ...(setups ?? []).map((s) => ({
      playerId: s.playerId, authorId: s.playerId, at: s._max.createdAt, kind: "stringing" as const,
    })),
  ];
  return latestPerPlayer(facts, now);
}

/** One fact per player who checked in on the session. */
function feedbackFacts(session: {
  playerSessionFeedback: Prisma.JsonValue;
  participants?: { playerId: string }[];
}): LoggedFact[] {
  const participantIds = (session.participants ?? []).map((p) => p.playerId);
  return signedCheckIns(session.playerSessionFeedback, participantIds).map((c) => ({
    playerId: c.submittedBy!,
    authorId: c.submittedBy!,
    at: c.submittedAt ? new Date(c.submittedAt) : null,
    kind: "session_feedback",
  }));
}
