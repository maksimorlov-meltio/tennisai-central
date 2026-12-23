// ============================================================================
// Somebody who knows the family should hear that an adult was linked to a minor.
//
// The player's own tap is the only check on who an adult says they are, so when
// a parent, a coach or an academy administrator becomes linked to a player
// under 18, the coaches that player already has are each told who. Coaches only:
// parents are not told about other parents. On a first link there is nobody to
// tell. Names and role, nothing else: no email, nothing from the record.
// ============================================================================

import { prisma } from "../db";
import { ageFromIsoDate, todayUtc } from "../auth/age";
import { coachIdsOfPlayer } from "../authz";
import { createAndDeliverNotification } from "../notifications/deliver";

const ADULT_AGE = 18;
const ROLE_LABEL: Record<string, string> = {
  observer: "parent account",
  coach: "coach",
  admin: "academy administrator",
};

const PERSON = { firstName: true, lastName: true, role: true, dateOfBirth: true } as const;

/** Never awaited and never throws: the link stands whether or not anybody could be told. */
export async function tellCoachesOfNewAdult(playerId: string, adultId: string): Promise<void> {
  try {
    const [player, adult] = await Promise.all([
      prisma.user.findUnique({ where: { id: playerId }, select: PERSON }),
      prisma.user.findUnique({ where: { id: adultId }, select: PERSON }),
    ]);
    const label = adult ? ROLE_LABEL[adult.role] : undefined;
    if (!adult || !label || player?.role !== "player") return;
    // An unknown age is treated as a minor's.
    const age = player.dateOfBirth ? ageFromIsoDate(player.dateOfBirth, todayUtc()) : null;
    if (age !== null && age >= ADULT_AGE) return;

    const playerName = `${player.firstName} ${player.lastName}`;
    const coaches = (await coachIdsOfPlayer(playerId)).filter((id) => id !== adultId);
    const sent = await Promise.allSettled(
      coaches.map((userId) =>
        createAndDeliverNotification(prisma, {
          userId,
          type: "player_adult_linked",
          title: "New adult linked to your player",
          message:
            `${adult.firstName} ${adult.lastName} (${label}) is now linked to ${playerName}. ` +
            `If you did not expect this, check with ${player.firstName} or the family.`,
          linkTo: `/players/${playerId}`,
        }),
      ),
    );
    for (const s of sent) if (s.status === "rejected") throw s.reason;
  } catch (err) {
    console.error("[connections] new-adult notice failed:", err instanceof Error ? err.message : err);
  }
}
