// ============================================================
// TennisAI — Authorization helpers (Stage 2)
// Role-based + relationship-based server-side authorization.
// requireAuth (http.ts) must run first; these read req.userId.
//
// Role mapping (additive, no rename):
//   player   → Player
//   coach    → Coach
//   observer → Parent / guardian
//   admin    → Academy administrator
// ============================================================

import type { RequestHandler } from "express";
import { prisma } from "./db";
import { HttpError, type AuthedRequest } from "./http";
import { mayParentReadChild, parentReadableChildIds, roleOf } from "./parent/access";
import { JOINED_MEMBERSHIP } from "./academies/membership";

export type Role = "player" | "coach" | "observer" | "admin";

/** Roles a PUBLIC signup may self-assign. `admin` is intentionally excluded — */
/** academy-admin accounts are provisioned by invite/seed, never self-service. */
export const PUBLIC_SIGNUP_ROLES = ["player", "coach", "observer"] as const;
export type PublicSignupRole = (typeof PUBLIC_SIGNUP_ROLES)[number];

/** Load the authenticated user's role. Throws 401 if the row is gone. */
export async function getRole(userId: string): Promise<Role> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  if (!user) throw new HttpError(401, "Not authenticated");
  return user.role as Role;
}

/**
 * Gate a route to one or more roles. Server-side — hiding the UI is never
 * sufficient. Usage: `router.post("/", requireAuth, requireRole("coach"), h)`.
 */
export function requireRole(...roles: Role[]): RequestHandler {
  return async (req: AuthedRequest, _res, next) => {
    try {
      const role = await getRole(req.userId!);
      if (!roles.includes(role)) {
        throw new HttpError(403, "You do not have permission to perform this action");
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * A coach may act on a player only via an active CoachAssignment (self is
 * always allowed, so a coach can act on their own records). Throws 403 if not.
 */
export async function assertAssignedPlayer(coachId: string, playerId: string): Promise<void> {
  if (coachId === playerId) return;
  const link = await prisma.coachAssignment.findUnique({
    where: { coachId_playerId: { coachId, playerId } },
    select: { status: true },
  });
  if (!link || link.status !== "active") {
    throw new HttpError(403, "This player is not assigned to you");
  }
}

/**
 * A parent/guardian (observer) may access a junior only through a guardianship
 * with parental consent recorded. Throws 403 otherwise.
 */
export async function assertGuardianOf(guardianId: string, juniorPlayerId: string): Promise<void> {
  const link = await prisma.guardianship.findUnique({
    where: { guardianId_juniorPlayerId: { guardianId, juniorPlayerId } },
    select: { parentalConsent: true },
  });
  if (!link || !link.parentalConsent) {
    throw new HttpError(403, "You are not a consented guardian of this player");
  }
}

/**
 * Generalised "may the actor act on this player?" check, used by create/update
 * routes that accept a foreign user id (calendar events, trainings, team
 * membership, …). Allowed when:
 *   - the actor IS the target (acting on their own records), OR
 *   - an ACTIVE CoachAssignment(coachId=actor, playerId=target) exists, OR
 *   - an ACTIVE ConnectionRequest links the two in EITHER direction, the target
 *     is a player and the actor is not (for a parent/observer actor the
 *     connection alone is not enough: it must pass mayParentReadChild), OR
 *   - a CONSENTED Guardianship(guardianId=actor, juniorPlayerId=target) exists.
 * Throws 403 otherwise.
 */
export async function assertCanActOnPlayer(actorId: string, targetPlayerId: string): Promise<void> {
  if (actorId === targetPlayerId) return;

  // 1) Active coach → player assignment.
  const assignment = await prisma.coachAssignment.findUnique({
    where: { coachId_playerId: { coachId: actorId, playerId: targetPlayerId } },
    select: { status: true },
  });
  if (assignment?.status === "active") return;

  // 2) Accepted/active connection in either direction.
  const connection = await prisma.connectionRequest.findFirst({
    where: {
      status: "active",
      OR: [
        { fromUserId: actorId, toUserId: targetPlayerId },
        { fromUserId: targetPlayerId, toUserId: actorId },
      ],
    },
    select: { id: true },
  });
  if (connection) {
    // A connection is authority over a PLAYER. Two connected coaches, or a coach
    // and a parent, are acquaintances; and one player never acts for another.
    const [actorRole, targetRole] = await Promise.all([roleOf(actorId), roleOf(targetPlayerId)]);
    if (targetRole === "player" && (actorRole === "coach" || actorRole === "admin")) return;
    if (actorRole === "observer" && (await mayParentReadChild(actorId, targetPlayerId))) return;
  }

  // 3) Consented guardianship (observer/parent acting for a junior).
  const guardianship = await prisma.guardianship.findUnique({
    where: { guardianId_juniorPlayerId: { guardianId: actorId, juniorPlayerId: targetPlayerId } },
    select: { parentalConsent: true },
  });
  if (guardianship?.parentalConsent) return;

  throw new HttpError(403, "You are not authorized to act on behalf of this player");
}

/**
 * Narrower than assertCanActOnPlayer: ONLY the player and their coach.
 * Allowed when:
 *   - the actor IS the player, OR
 *   - an ACTIVE CoachAssignment(coachId=actor, playerId=target) exists, OR
 *   - the actor's role is `coach`, the target's is `player` AND an ACTIVE
 *     connection links the two.
 * A consenting guardian and a plain connection (observer, another player) are
 * deliberately refused — the same two rungs readablePlayerIds uses for a
 * coach, without the guardianship rung. Used for what a player and their
 * coach say to each other about a match (match issues and their summaries).
 * Throws 403 otherwise.
 */
export async function assertIsPlayerOrCoach(actorId: string, targetPlayerId: string): Promise<void> {
  if (actorId === targetPlayerId) return;

  const assignment = await prisma.coachAssignment.findUnique({
    where: { coachId_playerId: { coachId: actorId, playerId: targetPlayerId } },
    select: { status: true },
  });
  if (assignment?.status === "active") return;

  // A connection only counts when the actor is a coach: a guardian or another
  // player connected to this player is still not their coach.
  const role = await getRole(actorId);
  if (role === "coach") {
    const connection = await prisma.connectionRequest.findFirst({
      where: {
        status: "active",
        OR: [
          { fromUserId: actorId, toUserId: targetPlayerId },
          { fromUserId: targetPlayerId, toUserId: actorId },
        ],
      },
      select: { id: true },
    });
    // As in assertCanActOnPlayer: a connected colleague is not their player.
    if (connection && (await roleOf(targetPlayerId)) === "player") return;
  }

  throw new HttpError(403, "Only the player and their coach can do this");
}

/**
 * May the actor see this player's PROFILE PHOTO?
 *
 * A composition of the three helpers above, not a fourth ladder — an audit
 * already found three divergent ones in this file and the remedy is fewer, not
 * more. Nothing here decides a relationship the helpers do not already decide,
 * and nothing here reasons about age: the caller passes the verdict in
 * (`isMinorAccount` in auth/guardianConsent.ts owns that), so this file keeps
 * no clock and no calendar maths.
 *
 *   NOT a minor → `assertCanActOnPlayer`, or any active connection either way
 *                 (a player sees their coach's picture without being able to
 *                 act for them). A parent's connection must pass the helper.
 *
 *   A MINOR     → `assertIsPlayerOrCoach` (self, an active coach assignment, or
 *                 a coach holding an active connection) OR `assertGuardianOf`
 *                 (a guardianship with parentalConsent recorded). Nobody else:
 *                 not another player, not an observer who merely holds a
 *                 connection, not a guardian whose consent was never given.
 *
 * The owner was told the risk of a minor having a photo at all and chose to
 * allow it on the condition that it is their coach's to see and nobody else's.
 * This function is that condition. The UI is not where it lives.
 *
 * Throws 403. The helpers' own messages differ ("not assigned to you", "not a
 * consented guardian"), so the photo route catches the refusal and answers with
 * ONE uniform body instead — a prober must not be able to read the reason, or
 * the existence of a picture, off the response. See photos/routes.ts.
 */
export async function assertCanViewPlayerPhoto(
  actorId: string,
  targetPlayerId: string,
  targetIsMinor: boolean,
): Promise<void> {
  if (actorId === targetPlayerId) return;

  if (!targetIsMinor) {
    try {
      await assertCanActOnPlayer(actorId, targetPlayerId);
    } catch (err) {
      if (!(err instanceof HttpError) || err.status !== 403) throw err;
      if ((await roleOf(actorId)) === "observer") throw err;
      const connection = await prisma.connectionRequest.findFirst({
        where: {
          status: "active",
          OR: [
            { fromUserId: actorId, toUserId: targetPlayerId },
            { fromUserId: targetPlayerId, toUserId: actorId },
          ],
        },
        select: { id: true },
      });
      if (!connection) throw err;
    }
    return;
  }

  try {
    await assertIsPlayerOrCoach(actorId, targetPlayerId);
    return;
  } catch (err) {
    // Only a refusal is worth asking the second question. A 401 (the actor's
    // own row has gone) or a database failure must surface as itself.
    if (!(err instanceof HttpError) || err.status !== 403) throw err;
  }

  await assertGuardianOf(actorId, targetPlayerId);
}

/**
 * Academy management is authorised by the membership role in THAT academy, not
 * by the global User.role. An unknown academy gets the same 403.
 */
export async function assertAcademyAdmin(userId: string, academyId: string): Promise<void> {
  const membership = await prisma.academyMembership.findUnique({
    where: { academyId_userId: { academyId, userId } },
    select: { role: true },
  });
  if (membership?.role !== "admin") {
    throw new HttpError(403, "Only an admin of this academy can do this");
  }
}

/**
 * Two users must share at least one academy — with `aRuns`, one that user A is
 * an ADMIN of, not merely a member. Throws 403 otherwise.
 */
export async function assertSameAcademy(userIdA: string, userIdB: string, opts: { aRuns?: boolean } = {}): Promise<void> {
  const [a, b] = await Promise.all([
    prisma.academyMembership.findMany({ where: { userId: userIdA, ...(opts.aRuns ? { role: "admin" } : JOINED_MEMBERSHIP) }, select: { academyId: true } }),
    prisma.academyMembership.findMany({ where: { userId: userIdB, ...JOINED_MEMBERSHIP }, select: { academyId: true } }),
  ]);
  const academiesOfA = new Set(a.map((m) => m.academyId));
  if (!b.some((m) => academiesOfA.has(m.academyId))) {
    throw new HttpError(403, "Users are not in the same academy");
  }
}

/**
 * Every coach who should hear about a player's doings: the coaches actively
 * ASSIGNED to the player, plus anyone the player has an active connection with
 * who is a coach. Both routes, matching `readablePlayerIds` from the other
 * side — a coach who can list a player's entries is a coach who hears about
 * them.
 *
 * Only a player has coaches: a coach's own connections are colleagues, who are
 * not told about their doings.
 *
 * Tolerates a missing row set (the test harness returns undefined for
 * anything not mocked), so a fire-and-forget caller never logs a TypeError.
 */
export async function coachIdsOfPlayer(playerId: string): Promise<string[]> {
  const role = await roleOf(playerId);
  if (role === "coach" || role === "admin" || role === "observer") return [];
  const [assignments, connections] = await Promise.all([
    prisma.coachAssignment.findMany({
      where: { playerId, status: "active" },
      select: { coachId: true },
    }),
    prisma.connectionRequest.findMany({
      where: { status: "active", OR: [{ fromUserId: playerId }, { toUserId: playerId }] },
      select: { fromUserId: true, toUserId: true },
    }),
  ]);
  const coachIds = new Set<string>((assignments ?? []).map((a) => a.coachId));
  const connected = (connections ?? [])
    .map((c) => (c.fromUserId === playerId ? c.toUserId : c.fromUserId))
    .filter((id) => id !== playerId && !coachIds.has(id));
  if (connected.length) {
    // A connection can be to an observer or another player; only coaches count.
    const coaches = await prisma.user.findMany({
      where: { id: { in: connected }, role: "coach" },
      select: { id: true },
    });
    for (const c of coaches ?? []) coachIds.add(c.id);
  }
  return [...coachIds];
}

/**
 * Resolve every player id the current user is allowed to READ:
 *  - player: themselves
 *  - coach: themselves + actively-assigned players
 *  - observer (parent): linked children (see parent/access.ts)
 *  - admin: players of the academies they run
 * Used to scope analytics reads without leaking cross-user data.
 */
export async function readablePlayerIds(userId: string): Promise<string[]> {
  const role = await getRole(userId);
  if (role === "player") return [userId];
  if (role === "coach") {
    // Both routes to entitlement, matching assertCanActOnPlayer. Assignments
    // alone were not enough: a coach can already ACT on a connected player, so
    // returning a narrower set here made them able to write to a player they
    // could not list — which is how the coach's tournament view came to be
    // permanently empty.
    const [assignments, connections] = await Promise.all([
      prisma.coachAssignment.findMany({
        where: { coachId: userId, status: "active" },
        select: { playerId: true },
      }),
      prisma.connectionRequest.findMany({
        where: {
          status: "active",
          OR: [{ fromUserId: userId }, { toUserId: userId }],
        },
        select: { fromUserId: true, toUserId: true },
      }),
    ]);

    const candidates = new Set<string>(assignments.map((a) => a.playerId));
    for (const c of connections) {
      candidates.add(c.fromUserId === userId ? c.toUserId : c.fromUserId);
    }
    candidates.delete(userId);

    // A connection can be to an observer or another coach; only players count.
    const players = candidates.size
      ? await prisma.user.findMany({
          where: { id: { in: [...candidates] }, role: "player" },
          select: { id: true },
        })
      : [];

    return [userId, ...players.map((p) => p.id)];
  }
  if (role === "observer") return parentReadableChildIds(userId);
  // admin → players of the academies they RUN. The membership role decides, not
  // the account's: an admin demoted to coach there has only their assignments.
  const myAcademies = await prisma.academyMembership.findMany({
    where: { userId, role: "admin" },
    select: { academyId: true },
  });
  const members = await prisma.academyMembership.findMany({
    where: { academyId: { in: myAcademies.map((m) => m.academyId) }, role: "player" },
    select: { userId: true },
  });
  return members.map((m) => m.userId);
}
