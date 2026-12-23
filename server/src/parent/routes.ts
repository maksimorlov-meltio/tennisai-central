// ============================================================================
// Parent (observer) reads that no existing route could safely serve.
// Mounted at /api/parent. GET only.
//
// Matches, stats, tournaments and the calendar reach a parent through their own
// routes. Trainings do not: GET /api/trainings returns the whole session —
// every participant's id and attendance, the coach's notes, review and plan —
// so a parent gets this separate, allow-listed view instead. A field that is
// not named in `presentForParent` does not reach a parent.
// ============================================================================

import { Router } from "express";
import type { Training, TrainingParticipant } from "@prisma/client";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, type AuthedRequest } from "../http";
import { requireRole } from "../authz";
import { assertParentMayReadChild, parentReadableChildIds } from "./access";

export const parentRouter = Router();
parentRouter.use(requireAuth, requireRole("observer"));

/**
 * The free text of a session, only when it was written about this child alone.
 * A goal or description for a group may name the other children in it.
 */
export function soloText(participantCount: number, text: string | null): string | undefined {
  return participantCount === 1 ? (text ?? undefined) : undefined;
}

type Row = Training & { participants: TrainingParticipant[] };

function presentForParent(t: Row, childId: string, coachName: string | undefined) {
  const own = t.participants.find((p) => p.playerId === childId);
  return {
    id: t.id,
    title: t.title,
    trainingType: t.trainingType,
    status: t.status,
    startDate: t.startDate.toISOString(),
    endDate: t.endDate.toISOString(),
    location: t.location ?? undefined,
    intensity: t.intensity ?? undefined,
    isGroup: t.participants.length > 1,
    goal: soloText(t.participants.length, t.goal),
    description: soloText(t.participants.length, t.description),
    attendance: own?.attendance ?? undefined,
    coachName,
  };
}

// GET /api/parent/children — who this parent may read. The child picker.
parentRouter.get(
  "/children",
  asyncHandler(async (req: AuthedRequest, res) => {
    const ids = await parentReadableChildIds(req.userId!);
    if (ids.length === 0) return ok(res, []);
    const users = await prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, publicId: true, firstName: true, lastName: true },
      orderBy: { firstName: "asc" },
    });
    return ok(
      res,
      (users ?? []).map((u) => ({
        id: u.id,
        publicId: u.publicId,
        firstName: u.firstName,
        lastName: u.lastName,
      })),
    );
  }),
);

// GET /api/parent/children/:childId/trainings — newest first.
parentRouter.get(
  "/children/:childId/trainings",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { childId } = req.params;
    await assertParentMayReadChild(req.userId!, childId);
    const rows = await prisma.training.findMany({
      where: { participants: { some: { playerId: childId } } },
      include: { participants: true },
      orderBy: { startDate: "desc" },
    });
    const coaches = rows.length
      ? await prisma.user.findMany({
          where: { id: { in: [...new Set(rows.map((r) => r.coachId))] } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const names = new Map((coaches ?? []).map((c) => [c.id, `${c.firstName} ${c.lastName}`]));
    return ok(res, rows.map((r) => presentForParent(r, childId, names.get(r.coachId))));
  }),
);
