// ============================================================
// TennisAI — Academies (/api/academies)
//
// Everything here can hand a coach access to a player's record, and many of
// those players are minors. Three rules hold that in place:
//
//   1. Joining is consent. An admin can only INVITE, only someone they already
//      have an active connection with, and the invitee has to accept. A pending
//      invitation is a membership row with role "invited_coach" /
//      "invited_player" (see authz.ts) and grants nothing.
//   2. Authority is per academy: AcademyMembership.role === "admin" for THAT
//      academy, never the global User.role.
//   3. Leaving is always possible, and ends the assignments the academy made.
// ============================================================

import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, HttpError, type AuthedRequest } from "../http";
import { assertAcademyAdmin, getRole } from "../authz";
import { COACHING_ROLES, INVITED_ROLES, JOINED_MEMBERSHIP } from "./membership";
import { academyCoachLoad } from "./load";
import { MAX_COACHES_PER_PLAYER } from "../connections/routes";
import { tellCoachesOfNewAdult } from "../connections/newAdultNotice";
import { createAndDeliverNotification, type DeliverInput } from "../notifications/deliver";

export const academiesRouter = Router();
academiesRouter.use(requireAuth);

const PERSON = { id: true, publicId: true, firstName: true, lastName: true, role: true } as const;
const SERIALIZABLE = { isolationLevel: "Serializable" } as const;

const academyParams = z.object({ id: z.string().min(1).max(64) });
const createSchema = z.object({ name: z.string().trim().min(2).max(80) });
const inviteSchema = z.object({ userId: z.string().min(1) });
const roleSchema = z.object({ role: z.enum(["admin", "coach"]) });
const assignSchema = z.object({ coachId: z.string().min(1), playerId: z.string().min(1) });

const isInvited = (role: string) => (INVITED_ROLES as readonly string[]).includes(role);
const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

/** Never awaited: a slow or failing mail provider must not fail the change. */
function notify(input: DeliverInput): void {
  void createAndDeliverNotification(prisma, input).catch((err) => {
    console.error(`[academies] notification (${input.type}) failed:`, err instanceof Error ? err.message : err);
  });
}

async function activeConnectionExists(userId: string, otherIds: string[]): Promise<boolean> {
  const link = await prisma.connectionRequest.findFirst({
    where: {
      status: "active",
      OR: [
        { fromUserId: userId, toUserId: { in: otherIds } },
        { toUserId: userId, fromUserId: { in: otherIds } },
      ],
    },
    select: { id: true },
  });
  return Boolean(link);
}

// ── GET /api/academies/mine — my academies, my invitations ──────────────────
academiesRouter.get(
  "/mine",
  asyncHandler(async (req: AuthedRequest, res) => {
    const me = req.userId!;
    const globalRole = await getRole(me);
    const mine = await prisma.academyMembership.findMany({
      where: { userId: me },
      include: {
        academy: {
          include: { memberships: { include: { user: { select: PERSON } } } },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    const assignments = await prisma.coachAssignment.findMany({
      where: { status: "active", OR: [{ coachId: me }, { playerId: me }] },
      select: { coachId: true, playerId: true },
    });

    const academies = [];
    const invitations = [];
    for (const m of mine) {
      const others = m.academy.memberships.filter((x) => x.userId !== me && !isInvited(x.role));
      const admins = others.filter((x) => x.role === "admin").map((x) => fullName(x.user));
      const base = { id: m.academy.id, name: m.academy.name, admins };
      if (isInvited(m.role)) {
        invitations.push({ ...base, role: m.role === "invited_coach" ? "coach" : "player" });
        continue;
      }
      const named = (ids: string[]) =>
        others.filter((x) => ids.includes(x.userId)).map((x) => ({ id: x.userId, name: fullName(x.user) }));
      academies.push({
        ...base,
        myRole: m.role,
        myCoaches: named(assignments.filter((a) => a.playerId === me).map((a) => a.coachId)),
        myPlayers: named(assignments.filter((a) => a.coachId === me).map((a) => a.playerId)),
      });
    }

    const canCreate = (globalRole === "coach" || globalRole === "admin") && !mine.some((m) => m.role === "admin");
    return ok(res, { canCreate, academies, invitations });
  }),
);

// ── GET /api/academies/assigned-players — a coach's assigned players ────────
// In the shape of the client's ConnectedPlayer, so an assigned player shows up
// on the coach's screens without a direct connection between the two.
academiesRouter.get(
  "/assigned-players",
  asyncHandler(async (req: AuthedRequest, res) => {
    if ((await getRole(req.userId!)) !== "coach") return ok(res, []);
    const rows = await prisma.coachAssignment.findMany({
      where: { coachId: req.userId!, status: "active", player: { role: "player" } },
      select: { createdAt: true, player: { select: PERSON } },
    });
    return ok(
      res,
      rows.map((r) => ({
        id: r.player.id,
        playerPublicId: r.player.publicId,
        firstName: r.player.firstName,
        lastName: r.player.lastName,
        connectedSince: r.createdAt.toISOString(),
      })),
    );
  }),
);

// ── POST /api/academies — found an academy and become its admin ─────────────
academiesRouter.post(
  "/",
  asyncHandler(async (req: AuthedRequest, res) => {
    const me = req.userId!;
    const globalRole = await getRole(me);
    if (globalRole !== "coach" && globalRole !== "admin") {
      throw new HttpError(403, "Only a coach or an academy administrator can create an academy");
    }
    const { name } = createSchema.parse(req.body);
    const academy = await prisma.$transaction(async (tx) => {
      const running = await tx.academyMembership.findFirst({
        where: { userId: me, role: "admin" },
        select: { id: true },
      });
      if (running) throw new HttpError(409, "You already run an academy");
      return tx.academy.create({ data: { name, memberships: { create: { userId: me, role: "admin" } } } });
    }, SERIALIZABLE);
    return ok(res, { id: academy.id, name: academy.name }, "Academy created", 201);
  }),
);

// ── GET /api/academies/:id — members and assignments (admin only) ───────────
academiesRouter.get(
  "/:id",
  asyncHandler(async (req: AuthedRequest, res) => {
    const academyId = req.params.id;
    await assertAcademyAdmin(req.userId!, academyId);
    const academy = await prisma.academy.findUnique({
      where: { id: academyId },
      include: { memberships: { include: { user: { select: PERSON } }, orderBy: { createdAt: "asc" } } },
    });
    if (!academy) throw new HttpError(404, "Academy not found");

    const members = academy.memberships.map((m) => ({
      userId: m.userId,
      publicId: m.user.publicId,
      firstName: m.user.firstName,
      lastName: m.user.lastName,
      accountRole: m.user.role,
      role: isInvited(m.role) ? m.role.replace("invited_", "") : m.role,
      status: isInvited(m.role) ? "invited" : "member",
    }));
    const joined = members.filter((m) => m.status === "member");
    const coachIds = joined.filter((m) => COACHING_ROLES.includes(m.role)).map((m) => m.userId);
    const playerIds = joined.filter((m) => m.role === "player").map((m) => m.userId);
    const assignments = await prisma.coachAssignment.findMany({
      where: { status: "active", coachId: { in: coachIds }, playerId: { in: playerIds } },
      select: { coachId: true, playerId: true, createdAt: true },
    });

    return ok(res, {
      id: academy.id,
      name: academy.name,
      members,
      assignments: assignments.map((a) => ({
        coachId: a.coachId,
        playerId: a.playerId,
        since: a.createdAt.toISOString(),
      })),
    });
  }),
);

// ── GET /api/academies/:id/load — how much each coach is doing (admin only) ──
// Counts and hours only; see load.ts for what counts and why.
academiesRouter.get(
  "/:id/load",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { id } = academyParams.parse(req.params);
    await assertAcademyAdmin(req.userId!, id);
    return ok(res, await academyCoachLoad(id, new Date()));
  }),
);

// ── POST /api/academies/:id/invitations — invite a connected user ───────────
academiesRouter.post(
  "/:id/invitations",
  asyncHandler(async (req: AuthedRequest, res) => {
    const me = req.userId!;
    const academyId = req.params.id;
    await assertAcademyAdmin(me, academyId);
    const { userId } = inviteSchema.parse(req.body);

    // Checked before the user lookup, so a stranger's id and a non-existent id
    // get the same answer.
    if (userId === me || !(await activeConnectionExists(me, [userId]))) {
      throw new HttpError(403, "You can only invite people you are connected with");
    }
    const target = await prisma.user.findUnique({ where: { id: userId }, select: PERSON });
    if (!target) throw new HttpError(404, "User not found");
    if (target.role !== "player" && target.role !== "coach") {
      throw new HttpError(400, "Only players and coaches can join an academy");
    }
    const existing = await prisma.academyMembership.findUnique({
      where: { academyId_userId: { academyId, userId } },
      select: { role: true },
    });
    if (existing) {
      throw new HttpError(409, isInvited(existing.role) ? "Already invited" : "Already a member of this academy");
    }
    await prisma.academyMembership.create({ data: { academyId, userId, role: `invited_${target.role}` } });
    notify({
      userId,
      type: "academy_invitation",
      title: "Academy invitation",
      message: "You have been invited to join an academy. Nothing is shared until you accept.",
      linkTo: "/academy",
    });
    return ok(res, null, "Invitation sent", 201);
  }),
);

// ── POST /api/academies/:id/invitations/accept | decline — the invitee ──────
academiesRouter.post(
  "/:id/invitations/accept",
  asyncHandler(async (req: AuthedRequest, res) => {
    const me = req.userId!;
    const academyId = req.params.id;
    const membership = await prisma.academyMembership.findUnique({
      where: { academyId_userId: { academyId, userId: me } },
      select: { role: true },
    });
    if (!membership || !isInvited(membership.role)) throw new HttpError(404, "Invitation not found");

    // The connection the invitation rested on may have ended since.
    const admins = await prisma.academyMembership.findMany({
      where: { academyId, role: "admin" },
      select: { userId: true },
    });
    if (!(await activeConnectionExists(me, admins.map((a) => a.userId)))) {
      throw new HttpError(403, "You are no longer connected with anyone who runs this academy");
    }
    const role = membership.role === "invited_coach" ? "coach" : "player";
    if ((await getRole(me)) !== role) throw new HttpError(403, "This invitation does not match your account");

    await prisma.academyMembership.update({
      where: { academyId_userId: { academyId, userId: me } },
      data: { role },
    });
    return ok(res, null, "You joined the academy");
  }),
);

academiesRouter.post(
  "/:id/invitations/decline",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { count } = await prisma.academyMembership.deleteMany({
      where: { academyId: req.params.id, userId: req.userId!, role: { in: [...INVITED_ROLES] } },
    });
    if (!count) throw new HttpError(404, "Invitation not found");
    return ok(res, null, "Invitation declined");
  }),
);

// ── PATCH /api/academies/:id/members/:userId — make or unmake an admin ──────
academiesRouter.patch(
  "/:id/members/:userId",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { id: academyId, userId } = req.params;
    await assertAcademyAdmin(req.userId!, academyId);
    const { role } = roleSchema.parse(req.body);

    await prisma.$transaction(async (tx) => {
      const membership = await tx.academyMembership.findUnique({
        where: { academyId_userId: { academyId, userId } },
        select: { role: true, user: { select: { role: true } } },
      });
      if (!membership || !COACHING_ROLES.includes(membership.role)) {
        throw new HttpError(404, "Coach not found in this academy");
      }
      if (membership.role === role) return;
      if (role === "admin") {
        if (membership.user.role !== "coach" && membership.user.role !== "admin") {
          throw new HttpError(400, "Only a coach can be made an admin");
        }
        const running = await tx.academyMembership.findFirst({
          where: { userId, role: "admin" },
          select: { id: true },
        });
        if (running) throw new HttpError(409, "This person already runs an academy");
      } else {
        const admins = await tx.academyMembership.count({ where: { academyId, role: "admin" } });
        if (admins <= 1) throw new HttpError(409, "An academy must keep at least one admin");
      }
      await tx.academyMembership.update({ where: { academyId_userId: { academyId, userId } }, data: { role } });
    }, SERIALIZABLE);

    return ok(res, null, "Role updated");
  }),
);

/**
 * The active assignments that rest on `userId` being in this academy: those
 * with another joined member, unless a different academy also has the same two
 * as coach and player. CoachAssignment records no academy, so an assignment
 * between two members counts as the academy's even if it is older than it.
 */
async function assignmentsMadeThrough(
  tx: Pick<typeof prisma, "academyMembership" | "coachAssignment">,
  academyId: string,
  userId: string,
): Promise<Array<{ coachId: string; playerId: string }>> {
  const others = await tx.academyMembership.findMany({
    where: { academyId, userId: { not: userId }, ...JOINED_MEMBERSHIP },
    select: { userId: true },
  });
  const otherIds = others.map((m) => m.userId);
  const assignments = await tx.coachAssignment.findMany({
    where: {
      status: "active",
      OR: [
        { coachId: userId, playerId: { in: otherIds } },
        { playerId: userId, coachId: { in: otherIds } },
      ],
    },
    select: { coachId: true, playerId: true },
  });
  if (!assignments.length) return [];

  const elsewhere = await tx.academyMembership.findMany({
    where: {
      academyId: { not: academyId },
      userId: { in: [...new Set(assignments.flatMap((a) => [a.coachId, a.playerId]))] },
      ...JOINED_MEMBERSHIP,
    },
    select: { academyId: true, userId: true, role: true },
  });
  return assignments.filter(
    (a) =>
      !elsewhere.some(
        (c) =>
          c.userId === a.coachId &&
          COACHING_ROLES.includes(c.role) &&
          elsewhere.some((p) => p.academyId === c.academyId && p.userId === a.playerId && p.role === "player"),
      ),
  );
}

// ── DELETE /api/academies/:id/members/:userId — remove, or leave ────────────
// An admin may remove anyone (and withdraw an invitation); anybody may remove
// themselves.
academiesRouter.delete(
  "/:id/members/:userId",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { id: academyId, userId } = req.params;
    if (userId !== req.userId) await assertAcademyAdmin(req.userId!, academyId);

    const ended = await prisma.$transaction(async (tx) => {
      const membership = await tx.academyMembership.findUnique({
        where: { academyId_userId: { academyId, userId } },
        select: { role: true },
      });
      if (!membership) throw new HttpError(404, "Member not found");
      if (membership.role === "admin") {
        const admins = await tx.academyMembership.count({ where: { academyId, role: "admin" } });
        if (admins <= 1) throw new HttpError(409, "An academy must keep at least one admin");
      }
      const toEnd = isInvited(membership.role) ? [] : await assignmentsMadeThrough(tx, academyId, userId);
      if (toEnd.length) {
        await tx.coachAssignment.updateMany({ where: { OR: toEnd }, data: { status: "ended" } });
      }
      await tx.academyMembership.delete({ where: { academyId_userId: { academyId, userId } } });
      return toEnd.length;
    }, SERIALIZABLE);

    return ok(res, { endedAssignments: ended }, userId === req.userId ? "You left the academy" : "Member removed");
  }),
);

// ── POST /api/academies/:id/assignments — give a coach a player ─────────────
academiesRouter.post(
  "/:id/assignments",
  asyncHandler(async (req: AuthedRequest, res) => {
    const academyId = req.params.id;
    await assertAcademyAdmin(req.userId!, academyId);
    const { coachId, playerId } = assignSchema.parse(req.body);

    const { coach, player, isNew } = await prisma.$transaction(async (tx) => {
      const members = await tx.academyMembership.findMany({
        where: { academyId, userId: { in: [coachId, playerId] } },
        select: { userId: true, role: true, user: { select: PERSON } },
      });
      const coach = members.find((m) => m.userId === coachId && COACHING_ROLES.includes(m.role));
      const player = members.find((m) => m.userId === playerId && m.role === "player");
      if (!coach || !player) {
        throw new HttpError(403, "Both the coach and the player must be members of this academy");
      }
      if (coach.user.role !== "coach" || player.user.role !== "player") {
        throw new HttpError(400, "An assignment needs a coach account and a player account");
      }

      // The three-coach limit covers both ways a coach can reach a player.
      const [connected, assigned] = await Promise.all([
        tx.connectionRequest.findMany({
          where: {
            status: "active",
            OR: [
              { fromUserId: playerId, toUser: { role: "coach" } },
              { toUserId: playerId, fromUser: { role: "coach" } },
            ],
          },
          select: { fromUserId: true, toUserId: true },
        }),
        tx.coachAssignment.findMany({ where: { playerId, status: "active" }, select: { coachId: true } }),
      ]);
      const coaches = new Set([
        ...connected.map((c) => (c.fromUserId === playerId ? c.toUserId : c.fromUserId)),
        ...assigned.map((a) => a.coachId),
      ]);
      if (!coaches.has(coachId) && coaches.size >= MAX_COACHES_PER_PLAYER) {
        throw new HttpError(409, `A player can work with at most ${MAX_COACHES_PER_PLAYER} coaches`);
      }

      await tx.coachAssignment.upsert({
        where: { coachId_playerId: { coachId, playerId } },
        update: { status: "active" },
        create: { coachId, playerId, status: "active" },
      });
      return { coach: coach.user, player: player.user, isNew: !coaches.has(coachId) };
    }, SERIALIZABLE);

    notify({
      userId: playerId,
      type: "academy_assignment",
      title: "Coach assigned",
      message: `${fullName(coach)} is now your coach through your academy and can see your record.`,
      linkTo: "/academy",
    });
    notify({
      userId: coachId,
      type: "academy_assignment",
      title: "Player assigned",
      message: `${fullName(player)} has been assigned to you.`,
      linkTo: "/academy",
    });
    if (isNew) void tellCoachesOfNewAdult(playerId, coachId);
    return ok(res, { coachId, playerId }, "Coach assigned", 201);
  }),
);

// ── DELETE /api/academies/:id/assignments/:coachId/:playerId — end one ──────
academiesRouter.delete(
  "/:id/assignments/:coachId/:playerId",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { id: academyId, coachId, playerId } = req.params;
    await assertAcademyAdmin(req.userId!, academyId);
    // Both ends must belong to THIS academy, or an admin could end anybody's.
    const members = await prisma.academyMembership.findMany({
      where: { academyId, userId: { in: [coachId, playerId] }, ...JOINED_MEMBERSHIP },
      select: { userId: true },
    });
    if (new Set(members.map((m) => m.userId)).size !== 2) {
      throw new HttpError(403, "Both the coach and the player must be members of this academy");
    }
    const { count } = await prisma.coachAssignment.updateMany({
      where: { coachId, playerId, status: "active" },
      data: { status: "ended" },
    });
    if (!count) throw new HttpError(404, "Assignment not found");
    return ok(res, null, "Assignment ended");
  }),
);
