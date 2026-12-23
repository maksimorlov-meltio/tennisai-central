import { Router } from "express";
import { z } from "zod";
import type { ConnectionRequest, User } from "@prisma/client";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, HttpError, type AuthedRequest } from "../http";
import { createAndDeliverNotification, type DeliverInput } from "../notifications/deliver";
import { clearRefusals, declinedStatus, endedStatus, publicStatus, standingWith } from "./refusals";
import { tellCoachesOfNewAdult } from "./newAdultNotice";

export const connectionsRouter = Router();
connectionsRouter.use(requireAuth);

/**
 * Fire-and-forget notification for a connection mutation.
 *
 * HARD RULES enforced here:
 *  - never awaited by the route → a slow mail/push provider can't delay the
 *    HTTP response, and a rejection can never turn a successful mutation into
 *    a 500 (the funnel's own `notification.create` await lives inside this
 *    promise, so even a DB failure while writing the row is swallowed);
 *  - never notify the actor about their own action.
 */
function notifyCounterparty(actorId: string, input: DeliverInput): void {
  if (input.userId === actorId) return;
  void createAndDeliverNotification(prisma, input).catch((err) => {
    console.error(
      `[connections] notification (${input.type}) for ${input.userId} failed:`,
      err instanceof Error ? err.message : err,
    );
  });
}

const fullName = (u: Pick<User, "firstName" | "lastName">) => `${u.firstName} ${u.lastName}`;

/**
 * How many coaches one player may work with at once.
 *
 * A player commonly has more than one — a club coach, a fitness coach, a
 * national-programme coach — so the answer is not one. It is also not
 * unlimited: every coach on a player sees that player's calendar, sessions,
 * notes and match history, so the number of people holding a junior's training
 * record should be a deliberate, small figure rather than however many requests
 * happen to get approved.
 *
 * Counted on ACTIVE connections only. A pending request is not a relationship,
 * and ending one frees the place immediately.
 */
export const MAX_COACHES_PER_PLAYER = 3;

/**
 * Refuse a coach↔player link that would take the player past the limit.
 *
 * Checked on both sides of the flow — when the request is sent and again when
 * it is approved — because the two can be far apart in time. Three coaches can
 * each send a request while a player has none active, and without the check at
 * approval the player ends up with four.
 *
 * Any other pairing (player↔parent, coach↔coach) is not this rule's business
 * and passes straight through.
 */
async function assertCoachCapacity(
  a: Pick<User, "id" | "role" | "firstName" | "lastName">,
  b: Pick<User, "id" | "role" | "firstName" | "lastName">,
): Promise<void> {
  const player = a.role === "player" ? a : b.role === "player" ? b : null;
  const coach = a.role === "coach" ? a : b.role === "coach" ? b : null;
  if (!player || !coach) return;

  const active = await prisma.connectionRequest.count({
    where: {
      status: "active",
      OR: [
        { fromUserId: player.id, toUser: { role: "coach" } },
        { toUserId: player.id, fromUser: { role: "coach" } },
      ],
    },
  });

  // Coaches an academy assigned without a direct connection count too.
  const assignedOnly =
    (await prisma.coachAssignment.count({
      where: {
        playerId: player.id,
        status: "active",
        coachId: { not: coach.id },
        coach: {
          sentConnections: { none: { toUserId: player.id, status: "active" } },
          receivedConnections: { none: { fromUserId: player.id, status: "active" } },
        },
      },
    })) ?? 0;
  const total = active + assignedOnly;

  if (total >= MAX_COACHES_PER_PLAYER) {
    // Named from the reader's side: a player is told about their own limit, a
    // coach is told about the player they tried to add.
    throw new HttpError(
      409,
      `A player can work with at most ${MAX_COACHES_PER_PLAYER} coaches, and ` +
        `${fullName(player)} already has ${total}. ` +
        `One of those connections has to end before another can start.`,
    );
  }
}

/**
 * Who may ask whom. The same matrix as the client's (src/mock/directory.ts),
 * enforced here because the client's copy stops nobody with a token: without it
 * an adult who signs up as a "player" can link to a child as a peer.
 */
const MAY_REQUEST: Record<string, readonly string[]> = {
  player: ["coach", "observer"],
  coach: ["player", "coach"],
  observer: ["player"],
  admin: ["player", "coach"],
};

function assertMayConnect(from: Pick<User, "role">, to: Pick<User, "role">): void {
  if (!MAY_REQUEST[from.role]?.includes(to.role)) {
    throw new HttpError(403, "These two kinds of account cannot be connected.");
  }
}

const sendSchema = z.object({
  toUserId: z.string().min(1),
  toPublicId: z.string().optional(), // accepted; the server resolves by id
});

const updateSchema = z.object({ status: z.enum(["active", "rejected"]) });

type ConnWithUsers = ConnectionRequest & { fromUser: User; toUser: User };

/** Map a row to the denormalised front-end `ConnectionRequest` shape. */
function present(r: ConnWithUsers) {
  return {
    id: r.id,
    fromUserId: r.fromUserId,
    fromUserName: `${r.fromUser.firstName} ${r.fromUser.lastName}`,
    fromUserRole: r.fromUser.role,
    // The shareable ids (TAI-P-…, TAI-C-…) each side needs to connect. Without
    // them the client had nothing real to show, so it invented one from the
    // cuid — every screen listing a player displayed an id that belonged to
    // nobody, and typing it into "New Request" could never find that player.
    fromUserPublicId: r.fromUser.publicId,
    toUserId: r.toUserId,
    toUserName: `${r.toUser.firstName} ${r.toUser.lastName}`,
    toUserRole: r.toUser.role,
    toUserPublicId: r.toUser.publicId,
    status: publicStatus(r.status),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

const withUsers = { fromUser: true, toUser: true } as const;

// GET /api/connections — every request involving the current user.
connectionsRouter.get(
  "/",
  asyncHandler(async (req: AuthedRequest, res) => {
    const rows = await prisma.connectionRequest.findMany({
      where: { OR: [{ fromUserId: req.userId! }, { toUserId: req.userId! }] },
      include: withUsers,
      orderBy: { updatedAt: "desc" },
    });
    return ok(res, rows.map(present));
  }),
);

// POST /api/connections — send a new request from the current user.
connectionsRouter.post(
  "/",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { toUserId } = sendSchema.parse(req.body);
    const fromUserId = req.userId!;

    if (toUserId === fromUserId) throw new HttpError(400, "You cannot connect with yourself.");

    const target = await prisma.user.findUnique({ where: { id: toUserId } });
    if (!target) throw new HttpError(404, "User not found");

    const sender = await prisma.user.findUnique({ where: { id: fromUserId } });
    if (!sender) throw new HttpError(401, "Not authenticated");
    assertMayConnect(sender, target);

    // Block if an active or pending relationship exists in EITHER direction.
    const blocking = await prisma.connectionRequest.findFirst({
      where: {
        status: { in: ["active", "pending"] },
        OR: [
          { fromUserId, toUserId },
          { fromUserId: toUserId, toUserId: fromUserId },
        ],
      },
    });
    if (blocking) {
      throw new HttpError(
        409,
        blocking.status === "active"
          ? "You're already connected with this user."
          : "A pending request already exists between you.",
      );
    }

    // The same answer as for an id that does not exist, and before the capacity
    // check, whose message names the player. Read after `blocking`, so a decline
    // landing in between is seen by one of the two.
    const { refused, refusedBefore } = await standingWith(sender, target);
    if (refused) throw new HttpError(404, "User not found");

    // Refuse early when the player is already at their coach limit, rather than
    // letting someone wait on a request that could never be approved.
    await assertCoachCapacity(sender, target);

    // Reuse a stale (rejected/revoked) row in the same direction if present,
    // otherwise create — respects the @@unique([fromUserId, toUserId]).
    const created = await prisma.connectionRequest.upsert({
      where: { fromUserId_toUserId: { fromUserId, toUserId } },
      // createdAt survives only when this follows a refusal; see refusals.ts.
      update: { status: "pending", ...(refusedBefore ? {} : { createdAt: new Date() }) },
      create: { fromUserId, toUserId, status: "pending" },
      include: withUsers,
    });
    if (sender.role === "player") await clearRefusals(fromUserId, toUserId);

    // The recipient is the one who has to act — tell them, exactly as the
    // client promises ("They'll be notified and can approve or decline").
    notifyCounterparty(fromUserId, {
      userId: created.toUserId,
      type: "connection_request_created",
      title: "New connection request",
      message: `${fullName(created.fromUser)} (${created.fromUser.role}) wants to connect with you.`,
      linkTo: "/connections",
    });

    return ok(res, present(created), "Connection request sent", 201);
  }),
);

// PATCH /api/connections/:id — recipient approves or rejects a pending request.
connectionsRouter.patch(
  "/:id",
  asyncHandler(async (req: AuthedRequest, res) => {
    const { status } = updateSchema.parse(req.body);
    const existing = await prisma.connectionRequest.findUnique({
      where: { id: req.params.id },
      include: withUsers,
    });
    if (!existing) throw new HttpError(404, "Request not found.");
    if (existing.toUserId !== req.userId) {
      throw new HttpError(403, "Only the recipient can act on this request.");
    }
    if (existing.status !== "pending") {
      throw new HttpError(409, `Request is already ${existing.status}.`);
    }
    // Re-checked here, not just when the request was sent: several coaches can
    // each have a pending request while the player has none active, and only
    // approval turns one into a relationship.
    if (status === "active") {
      assertMayConnect(existing.fromUser, existing.toUser);
      await assertCoachCapacity(existing.fromUser, existing.toUser);
    }
    const { fromUser, toUser } = existing;
    const updated = await prisma.connectionRequest.update({
      where: { id: req.params.id },
      data: { status: status === "active" ? status : await declinedStatus(existing, fromUser, toUser) },
      include: withUsers,
    });
    if (status === "active") {
      const [player, adult] = fromUser.role === "player" ? [fromUser, toUser] : [toUser, fromUser];
      if (toUser.role === "player") await clearRefusals(toUser.id, fromUser.id);
      // A coach the academy had already assigned is not new to this player.
      const assigned = await prisma.coachAssignment.findUnique({
        where: { coachId_playerId: { coachId: adult.id, playerId: player.id } },
        select: { status: true },
      });
      if (assigned?.status !== "active") void tellCoachesOfNewAdult(player.id, adult.id);
    }

    // Only the ORIGINAL SENDER is notified — they're the party waiting on an
    // answer. The recipient just performed the action, so they get nothing.
    // Revoke (DELETE) deliberately stays silent: ending a relationship is not
    // an event the other side needs pushed to their phone.
    notifyCounterparty(req.userId!, {
      userId: updated.fromUserId,
      type: status === "active" ? "connection_request_approved" : "connection_request_rejected",
      title: status === "active" ? "Connection accepted" : "Connection request declined",
      message:
        status === "active"
          ? `${fullName(updated.toUser)} accepted your connection request.`
          : `${fullName(updated.toUser)} declined your connection request for now.`,
      linkTo: "/connections",
    });

    return ok(res, present(updated), status === "active" ? "Connection approved" : "Request rejected");
  }),
);

// DELETE /api/connections/:id — revoke an active relationship (either party).
connectionsRouter.delete(
  "/:id",
  asyncHandler(async (req: AuthedRequest, res) => {
    const existing = await prisma.connectionRequest.findUnique({ where: { id: req.params.id }, include: withUsers });
    if (!existing) throw new HttpError(404, "Relationship not found.");
    if (existing.status !== "active") throw new HttpError(409, "Only active relationships can be revoked.");
    if (existing.fromUserId !== req.userId && existing.toUserId !== req.userId) {
      throw new HttpError(403, "You are not part of this relationship.");
    }
    // Ending a connection ends any coach assignment and any finance grant
    // between the same two, so "remove this person" cannot leave their access
    // behind. All or nothing: a half-ended link still lets somebody in.
    const { fromUserId, toUserId } = existing;
    await prisma.$transaction([
      prisma.connectionRequest.update({
        where: { id: req.params.id },
        data: { status: endedStatus(req.userId!, existing.fromUser, existing.toUser) },
      }),
      prisma.coachAssignment.updateMany({
        where: {
          status: "active",
          OR: [
            { coachId: fromUserId, playerId: toUserId },
            { coachId: toUserId, playerId: fromUserId },
          ],
        },
        data: { status: "ended" },
      }),
      prisma.financeAccessGrant.deleteMany({
        where: {
          OR: [
            { playerId: fromUserId, granteeId: toUserId },
            { playerId: toUserId, granteeId: fromUserId },
          ],
        },
      }),
    ]);
    return ok(res, null, "Relationship revoked");
  }),
);
