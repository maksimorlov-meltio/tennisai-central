// ============================================================================
// TennisAI — "this racket is due for a restring", said once
//
// WHERE IT RUNS: on the write path, right after a string job is saved. A set
// becomes due only when its logged hours (or the history the interval comes
// from) change, and both change only through the string-setup routes — so the
// moment of the write is the moment it becomes true, and a daily sweep would
// re-read every player's log to find nothing new.
//
// ONCE PER SET, with no new column, by two independent guards:
//  1. It fires only when the save MOVED the set from "not due" to "due".
//     Logging hour 21 after hour 20 is not news. This also holds after the
//     user has deleted the notification.
//  2. The notification's own primary key is derived from the set and the
//     recipient, so the database refuses a second one — including when two
//     saves race and both see the crossing.
//
// Fire-and-forget: a failure here is logged and never fails the save.
// ============================================================================

import { prisma } from "../db";
import { coachIdsOfPlayer } from "../authz";
import { createAndDeliverNotification } from "../notifications/deliver";
import { currentSetOf, restringStatus } from "../recommend/restringDue";

/** The columns that decide whether a set is due. */
export interface ReminderRow {
  id: string;
  strungAt: Date;
  retiredAt: Date | null;
  retiredReason: string | null;
  hoursPlayed: number | null;
}

export const REMINDER_SELECT = {
  id: true,
  strungAt: true,
  retiredAt: true,
  retiredReason: true,
  hoursPlayed: true,
} as const;

export const reminderId = (setupId: string, userId: string) => `restring-due-${setupId}-${userId}`;

const isDuplicateKey = (err: unknown) => (err as { code?: string } | null)?.code === "P2002";

/**
 * @param saved  the job just written
 * @param before the same job as it was before the write; null when it was created
 */
export async function notifyIfRestringDue(
  saved: { id: string; playerId: string; racketItemId: string },
  before: ReminderRow | null,
): Promise<void> {
  try {
    const { playerId, racketItemId } = saved;
    const rows: ReminderRow[] =
      (await prisma.stringSetup.findMany({
        where: { playerId, racketItemId },
        orderBy: { strungAt: "asc" },
        select: REMINDER_SELECT,
      })) ?? [];

    const now = restringStatus(rows);
    const current = currentSetOf(rows);
    if (now.state !== "due" || !current) return;

    const rowsBefore = before
      ? rows.map((r) => (r.id === saved.id ? before : r))
      : rows.filter((r) => r.id !== saved.id);
    if (restringStatus(rowsBefore).state === "due" && currentSetOf(rowsBefore)?.id === current.id) return;

    const [player, racket, coachIds] = await Promise.all([
      prisma.user.findUnique({ where: { id: playerId }, select: { firstName: true } }),
      prisma.equipmentItem.findUnique({ where: { id: racketItemId }, select: { name: true } }),
      coachIdsOfPlayer(playerId),
    ]);
    const racketName = racket?.name ?? "racket";
    const facts = `${current.hoursPlayed} h played; sets in this racket have lasted about ${now.dueAtHours} h.`;

    const messages = [
      {
        userId: playerId,
        title: "Time to restring",
        message: `Your ${racketName} is due for new strings: ${facts}`,
        linkTo: "/equipment",
      },
      ...coachIds
        .filter((id) => id !== playerId)
        .map((userId) => ({
          userId,
          title: "A player's racket is due for a restring",
          message: `${player?.firstName ?? "Your player"}'s ${racketName} is due for new strings: ${facts}`,
          linkTo: `/players/${playerId}`,
        })),
    ];

    // Independently, so one recipient's failure cannot cost another theirs.
    await Promise.all(
      messages.map((m) =>
        createAndDeliverNotification(prisma, { ...m, id: reminderId(current.id, m.userId), type: "restring_due" }).catch(
          (err: unknown) => {
            if (!isDuplicateKey(err)) throw err; // already told — exactly what the key is for
          },
        ),
      ),
    );
  } catch (err) {
    console.error(`[strings] restring reminder for ${saved.id} failed:`, err instanceof Error ? err.message : err);
  }
}
