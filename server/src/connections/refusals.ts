// ============================================================================
// "No" from a player means no for a while, and a second "no" means no.
//
// Connecting is how an adult reaches a minor: every request notifies the player.
// So after a player declines an adult, or ends a link with one, that adult
// cannot ask again for REFUSAL_DAYS. If they do ask again after that and are
// declined again, they cannot ask at all. Either way the player can: a request
// from the player to that adult (or approving one of theirs) wipes the refusal.
//
// Stored in ConnectionRequest as it is, no new column. Two values of `status`
// never leave the server (see publicStatus):
//   revoked_by_player   the player ended the link; plain "revoked" means the
//                       adult did, which refuses nobody
//   blocked             declined for the second time
// `updatedAt` is when it happened. A request re-sent after a refusal keeps its
// original `createdAt`; any other re-sent request starts a new one. A pending
// row is never otherwise written, so the gap says "asked again after a no".
// ============================================================================

import type { ConnectionRequest } from "@prisma/client";
import { prisma } from "../db";

/** One season quarter: long enough that asking again is a new conversation. */
export const REFUSAL_DAYS = 90;
const REFUSAL_MS = REFUSAL_DAYS * 24 * 60 * 60 * 1000;

const BLOCKED = "blocked";
const REVOKED_BY_PLAYER = "revoked_by_player";
const REFUSALS = ["rejected", BLOCKED, REVOKED_BY_PLAYER];

type Party = { id: string; role: string };

/** What either side is shown. The adult must not be able to tell a block from a decline. */
export function publicStatus(status: string): string {
  if (status === BLOCKED) return "rejected";
  if (status === REVOKED_BY_PLAYER) return "revoked";
  return status;
}

/** The refusals this player has standing against this adult, in either row between them. */
async function refusalsOf(playerId: string, adultId: string) {
  return (
    (await prisma.connectionRequest.findMany({
      where: {
        OR: [
          { fromUserId: adultId, toUserId: playerId, status: { in: REFUSALS } },
          // On a request the player sent, "rejected" is the adult's own answer.
          { fromUserId: playerId, toUserId: adultId, status: REVOKED_BY_PLAYER },
        ],
      },
      select: { status: true, updatedAt: true },
    })) ?? []
  );
}

export interface Standing {
  /** The sender may not contact this player now. */
  refused: boolean;
  /** The player said no before, however long ago. */
  refusedBefore: boolean;
}

/** Only an adult asking a player can be refused; a player may always ask. */
export async function standingWith(from: Party, to: Party): Promise<Standing> {
  if (from.role === "player" || to.role !== "player") return { refused: false, refusedBefore: false };
  const rows = await refusalsOf(to.id, from.id);
  const since = Date.now() - REFUSAL_MS;
  return {
    refused: rows.some((r) => r.status === BLOCKED || r.updatedAt.getTime() > since),
    refusedBefore: rows.length > 0,
  };
}

/** The status to store when `to` declines `from`'s pending request. */
export async function declinedStatus(
  request: Pick<ConnectionRequest, "createdAt" | "updatedAt">,
  from: Party,
  to: Party,
): Promise<string> {
  if (from.role === "player" || to.role !== "player") return "rejected";
  const askedAgain =
    request.updatedAt.getTime() - request.createdAt.getTime() >= REFUSAL_MS ||
    (await refusalsOf(to.id, from.id)).length > 0;
  return askedAgain ? BLOCKED : "rejected";
}

/** The status to store when `enderId` ends an active link. */
export function endedStatus(enderId: string, a: Party, b: Party): string {
  const ender = a.id === enderId ? a : b;
  const other = a.id === enderId ? b : a;
  return ender.role === "player" && other.role !== "player" ? REVOKED_BY_PLAYER : "revoked";
}

/** The player reached out to this adult, or let them in: earlier refusals no longer count. */
export async function clearRefusals(playerId: string, adultId: string): Promise<void> {
  await prisma.connectionRequest.updateMany({
    where: {
      status: { in: REFUSALS },
      OR: [
        { fromUserId: adultId, toUserId: playerId },
        { fromUserId: playerId, toUserId: adultId },
      ],
    },
    data: { status: "revoked" },
  });
}
