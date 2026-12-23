import { HttpError } from "../http";
import { assertCanActOnPlayer } from "../authz";

/**
 * The members of a team the actor may still act for. A link can end while the
 * membership row stays; such a player is no longer shown in the team, so a
 * request that names the team must leave them out, not fail because of someone
 * the coach can neither see nor remove.
 */
export async function actableMemberIds(actorId: string, members: readonly { playerId: string }[]): Promise<string[]> {
  const ids: string[] = [];
  for (const { playerId } of members) {
    try {
      await assertCanActOnPlayer(actorId, playerId);
      ids.push(playerId);
    } catch (err) {
      if (!(err instanceof HttpError) || err.status !== 403) throw err;
    }
  }
  return ids;
}
