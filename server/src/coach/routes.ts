// ============================================================================
// Coach — the coach's own players, and when each of them last logged anything.
//
// Mounted at /api/coach.
//   GET /players   every player this coach may read, with `lastLogged`
//
// Who is in the list is decided by `readablePlayerIds` (authz.ts) and nothing
// here: an active assignment or an active connection, players only.
//
// "Last logged" answers "who do I chase?", so it counts what the PLAYER did,
// by the moment they did it (not the date they wrote on the record), and only
// where the record can say so. A session the coach created, a match the coach
// recorded or an expense a parent entered is not the player logging. The rules
// per source are in loadLastLogged.ts.
// ============================================================================

import { Router } from "express";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, type AuthedRequest } from "../http";
import { readablePlayerIds, requireRole } from "../authz";
import { loadLastLogged } from "./loadLastLogged";

export const coachRouter = Router();
coachRouter.use(requireAuth);

coachRouter.get(
  "/players",
  requireRole("coach"),
  asyncHandler(async (req: AuthedRequest, res) => {
    const ids = (await readablePlayerIds(req.userId!)).filter((id) => id !== req.userId);
    if (ids.length === 0) return ok(res, []);

    const [players, latest] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: ids }, role: "player" },
        select: { id: true, publicId: true, firstName: true, lastName: true },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      }),
      loadLastLogged(ids, new Date()),
    ]);

    return ok(
      res,
      (players ?? []).map((p) => ({
        id: p.id,
        playerPublicId: p.publicId,
        firstName: p.firstName,
        lastName: p.lastName,
        lastLogged: latest.get(p.id) ?? null,
      })),
    );
  }),
);
