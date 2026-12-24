/**
 * AcademyMembership.role values for an invitation nobody has accepted yet. The
 * row exists, the person is NOT a member: every query that reads memberships to
 * grant something must add `JOINED_MEMBERSHIP`.
 *
 * No imports on purpose: the pure session loaders use this without a database.
 */
export const INVITED_ROLES = ["invited_coach", "invited_player"] as const;
export const JOINED_MEMBERSHIP = { role: { notIn: [...INVITED_ROLES] as string[] } };
/** Membership roles that may be given players to coach. */
export const COACHING_ROLES: readonly string[] = ["admin", "coach"];
