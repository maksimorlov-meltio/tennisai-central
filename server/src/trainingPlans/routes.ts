import { Router } from "express";
import { z } from "zod";
import type { Prisma, TrainingPlan, TrainingDrill } from "@prisma/client";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, HttpError, type AuthedRequest } from "../http";
import { requireRole, assertIsPlayerOrCoach } from "../authz";
import { JOINED_MEMBERSHIP } from "../academies/membership";
import { visibleDrillWhere } from "../library/visibility";

export const trainingPlansRouter = Router();

trainingPlansRouter.use(requireAuth);

const drillSchema = z.object({
  objective: z.string().min(1),
  category: z.enum(["technical", "tactical", "physical", "mental"]),
  instructions: z.string().min(1),
  durationMin: z.number().int().positive().optional(),
  reps: z.string().optional(),
  equipment: z.string().optional(),
  intensity: z.enum(["low", "medium", "high"]).optional(),
  successCriteria: z.string().min(1),
  relatedInsight: z.string().optional(),
  coachNotes: z.string().optional(),
  // Provenance when the drill came out of the coaching library. Checked against
  // the library below — an id that does not resolve to an approved, visible
  // drill is a 400, never a silently-null column.
  libraryDrillId: z.string().min(1).optional(),
});

const createSchema = z.object({
  playerId: z.string().min(1),
  title: z.string().min(1),
  weekOf: z.string().optional(),
  drills: z.array(drillSchema).min(1),
});

/** PATCH body for ticking a drill off — anything outside the enum is a 400. */
const drillStatusSchema = z.object({
  completionStatus: z.enum(["pending", "done", "skipped"]),
});

export type PlanWithDrills = TrainingPlan & { drills: TrainingDrill[] };

const withDrills = { drills: { orderBy: { createdAt: "asc" } } } as const;

export function presentDrill(d: TrainingDrill) {
  return {
    id: d.id,
    planId: d.planId,
    objective: d.objective,
    category: d.category,
    instructions: d.instructions,
    durationMin: d.durationMin ?? undefined,
    reps: d.reps ?? undefined,
    equipment: d.equipment ?? undefined,
    intensity: d.intensity ?? undefined,
    successCriteria: d.successCriteria,
    relatedInsight: d.relatedInsight ?? undefined,
    coachNotes: d.coachNotes ?? undefined,
    completionStatus: d.completionStatus,
    trainingId: d.trainingId ?? undefined,
    libraryDrillId: d.libraryDrillId ?? undefined,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

function present(p: PlanWithDrills) {
  return {
    id: p.id,
    playerId: p.playerId,
    createdById: p.createdById,
    sourceReportId: p.sourceReportId ?? undefined,
    title: p.title,
    weekOf: p.weekOf ?? undefined,
    status: p.status,
    model: p.model ?? undefined,
    promptVersion: p.promptVersion ?? undefined,
    generatedAt: p.generatedAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    drills: p.drills.map(presentDrill),
  };
}

/**
 * Load a plan the caller is allowed to READ, using exactly the predicate the
 * list endpoint filters on (`createdById === me OR playerId === me`) — the
 * player the plan is about and the coach who created it, nobody else.
 * 404 for an unknown plan, 403 for a plan that exists but isn't theirs.
 */
async function loadReadablePlan(planId: string, userId: string): Promise<PlanWithDrills> {
  const plan = await prisma.trainingPlan.findUnique({
    where: { id: planId },
    include: withDrills,
  });
  if (!plan) throw new HttpError(404, "Training plan not found");
  if (plan.createdById !== userId && plan.playerId !== userId) {
    throw new HttpError(403, "You do not have access to this training plan");
  }
  return plan;
}

/** Which library statuses a plan drill may cite. Approved is the rule (see docs/library.md). */
export interface LibraryUsableOptions {
  /**
   * Also accept `reviewed` drills. Only the session assembler sets this, and
   * only when the coach built the proposal with `includeReviewed` — a coach who
   * knowingly worked from reviewed drills may cite them in the plan they save.
   * Hand-written plans (this router's POST) never do.
   */
  allowReviewed?: boolean;
}

/**
 * Every `libraryDrillId` in the body must resolve to a drill the caller is
 * actually allowed to use: approved (or reviewed, when explicitly allowed), and
 * either global, their own, or their academy's. Anything else is a 400 — a plan
 * that cites a drill nobody can open is worse than a plan with no citation at all.
 *
 * The library is only queried when at least one drill carries an id, so a
 * hand-written plan costs no extra round trips.
 */
export async function assertLibraryDrillsUsable(
  userId: string,
  ids: string[],
  options: LibraryUsableOptions = {},
): Promise<void> {
  if (ids.length === 0) return;

  const memberships = await prisma.academyMembership.findMany({
    where: { userId, ...JOINED_MEMBERSHIP },
    select: { academyId: true },
  });
  const academyIds = memberships.map((m) => m.academyId);

  const found = await prisma.drill.findMany({
    where: { id: { in: ids }, ...visibleDrillWhere(userId, academyIds, { allowReviewed: options.allowReviewed }) },
    select: { id: true },
  });

  const usable = new Set(found.map((d) => d.id));
  const missing = [...new Set(ids)].filter((id) => !usable.has(id));
  if (missing.length > 0) {
    throw new HttpError(400, `Unknown or unavailable library drill: ${missing.join(", ")}`);
  }
}

/** One plan drill as the create routes accept it (zod-parsed body shape). */
export type PlanDrillInput = z.infer<typeof drillSchema>;

/** Provenance stamp: which generator produced the plan. */
export interface PlanOrigin {
  model: string;
  promptVersion: string;
}

export const SESSION_BUILDER_ORIGIN: PlanOrigin = { model: "tennisai-session-builder-v1", promptVersion: "sb-1" };

/**
 * THE way a generated session becomes a player's training plan — one
 * `TrainingPlan` row with its `TrainingDrill` children created in a single
 * nested write. Both the Session Builder's POST below and the assembler's
 * `/api/sessions/:id/save` go through here, so a drill column added later is
 * added once. Authorization is the caller's job: this only writes.
 */
export async function createTrainingPlanWithDrills(input: {
  playerId: string;
  createdById: string;
  title: string;
  weekOf?: string;
  drills: PlanDrillInput[];
  origin: PlanOrigin;
}): Promise<PlanWithDrills> {
  return prisma.trainingPlan.create({
    data: {
      playerId: input.playerId,
      createdById: input.createdById,
      title: input.title,
      weekOf: input.weekOf,
      model: input.origin.model,
      promptVersion: input.origin.promptVersion,
      drills: {
        create: input.drills.map((d) => ({
          objective: d.objective,
          category: d.category,
          instructions: d.instructions,
          durationMin: d.durationMin,
          reps: d.reps,
          equipment: d.equipment,
          intensity: d.intensity,
          successCriteria: d.successCriteria,
          relatedInsight: d.relatedInsight,
          coachNotes: d.coachNotes,
          libraryDrillId: d.libraryDrillId,
        })),
      },
    },
    include: withDrills,
  });
}

// GET /api/training-plans — plans the user created OR that are about them.
trainingPlansRouter.get(
  "/",
  asyncHandler(async (req: AuthedRequest, res) => {
    const userId = req.userId!;
    const where: Prisma.TrainingPlanWhereInput = {
      OR: [{ createdById: userId }, { playerId: userId }],
    };
    const plans = await prisma.trainingPlan.findMany({
      where,
      include: withDrills,
      orderBy: { generatedAt: "desc" },
    });
    return ok(res, plans.map(present));
  }),
);

// GET /api/training-plans/:id — one plan with its drills (same read authz).
trainingPlansRouter.get(
  "/:id",
  asyncHandler(async (req: AuthedRequest, res) => {
    const plan = await loadReadablePlan(req.params.id, req.userId!);
    return ok(res, present(plan));
  }),
);

// POST /api/training-plans — coaches only; save a generated session as a plan.
trainingPlansRouter.post(
  "/",
  requireRole("coach"),
  asyncHandler(async (req: AuthedRequest, res) => {
    const userId = req.userId!;
    const data = createSchema.parse(req.body);
    await assertIsPlayerOrCoach(userId, data.playerId);
    await assertLibraryDrillsUsable(
      userId,
      data.drills.map((d) => d.libraryDrillId).filter((id): id is string => typeof id === "string"),
    );

    const plan = await createTrainingPlanWithDrills({
      playerId: data.playerId,
      createdById: userId,
      title: data.title,
      weekOf: data.weekOf,
      drills: data.drills,
      origin: SESSION_BUILDER_ORIGIN,
    });

    return ok(res, present(plan), "Session saved to the player's training plan", 201);
  }),
);

// PATCH /api/training-plans/:planId/drills/:drillId — tick a drill off.
// Allowed for the plan's player (doing the work) and its creator (the coach
// reviewing it); everybody else gets a 403. The drill is resolved from THIS
// plan's drill list, so a valid drill id belonging to another plan is a 404 —
// never a silent cross-plan write.
trainingPlansRouter.patch(
  "/:planId/drills/:drillId",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { completionStatus } = drillStatusSchema.parse(req.body);
    const plan = await loadReadablePlan(req.params.planId, req.userId!);

    const drill = plan.drills.find((d) => d.id === req.params.drillId);
    if (!drill) throw new HttpError(404, "Drill not found in this training plan");

    const updated = await prisma.trainingDrill.update({
      where: { id: drill.id },
      data: { completionStatus },
    });
    return ok(res, presentDrill(updated), "Drill updated");
  }),
);
