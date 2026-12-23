// ============================================================================
// "May this parent read this child?" — the ONE answer to that question.
//
// The parent role is `observer`. Every route that shows a parent something of a
// child's goes through `mayParentReadChild` / `parentReadableChildIds`, either
// directly or through the helpers in ../authz that call them.
//
// A parent is linked to a child when:
//   1. a CONSENTED Guardianship exists, or
//   2. an ACTIVE ConnectionRequest joins the two, in either direction — AND,
//      when the child is still below the age of digital consent, the parent's
//      account is the guardian who approved the child's account (same email,
//      proven to be theirs, and consent recorded). A child too young to consent for themselves cannot
//      hand their record to an adult by tapping "approve".
//
// Nothing here is about money: finance access stays with the player's grants
// (../finance/access.ts).
//
// Every lookup tolerates an undefined result (the test harness answers
// unmocked delegates with undefined): a refusal must be a 403, not a TypeError.
// ============================================================================

import { prisma } from "../db";
import { HttpError } from "../http";
import { ageFromIsoDate, todayUtc } from "../auth/age";
import { minorAgeThreshold } from "../auth/guardianConsent";

/** The role of an account, or null when there is no such row. */
export async function roleOf(userId: string): Promise<string | null> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return u?.role ?? null;
}

interface ChildRow {
  role: string;
  dateOfBirth: string | null;
  guardianConsentRequired: boolean;
  guardianConsentAt: Date | null;
  guardianEmail: string | null;
}

/** Created as a minor AND still below the threshold today (unknown age counts). */
function stillNeedsGuardian(child: ChildRow): boolean {
  if (!child.guardianConsentRequired) return false;
  const age = child.dateOfBirth ? ageFromIsoDate(child.dateOfBirth, todayUtc()) : null;
  return age === null || age < minorAgeThreshold();
}

export async function mayParentReadChild(parentId: string, childId: string): Promise<boolean> {
  if (parentId === childId) return false;
  const parent = await prisma.user.findUnique({
    where: { id: parentId },
    select: { role: true, email: true, emailVerified: true },
  });
  if (parent?.role !== "observer") return false;

  const guardianship = await prisma.guardianship.findUnique({
    where: { guardianId_juniorPlayerId: { guardianId: parentId, juniorPlayerId: childId } },
    select: { parentalConsent: true },
  });
  if (guardianship?.parentalConsent) return true;

  const connection = await prisma.connectionRequest.findFirst({
    where: {
      status: "active",
      OR: [
        { fromUserId: parentId, toUserId: childId },
        { fromUserId: childId, toUserId: parentId },
      ],
    },
    select: { id: true },
  });
  if (!connection) return false;

  const child = await prisma.user.findUnique({
    where: { id: childId },
    select: {
      role: true,
      dateOfBirth: true,
      guardianConsentRequired: true,
      guardianConsentAt: true,
      guardianEmail: true,
    },
  });
  if (child?.role !== "player") return false;
  if (!stillNeedsGuardian(child)) return true;
  // An address is only typed in (PATCH /me/profile accepts any free one), so it
  // identifies the guardian only once it is verified.
  return (
    child.guardianConsentAt != null &&
    parent.emailVerified === true &&
    child.guardianEmail?.trim().toLowerCase() === parent.email?.trim().toLowerCase()
  );
}

/** Throws 403 unless `mayParentReadChild`. One message for every reason. */
export async function assertParentMayReadChild(parentId: string, childId: string): Promise<void> {
  if (!(await mayParentReadChild(parentId, childId))) {
    throw new HttpError(403, "You do not have access to this player");
  }
}

/** Every child this parent may read. The caller has established the role. */
export async function parentReadableChildIds(parentId: string): Promise<string[]> {
  const [guardianships, connections] = await Promise.all([
    prisma.guardianship.findMany({
      where: { guardianId: parentId, parentalConsent: true },
      select: { juniorPlayerId: true },
    }),
    prisma.connectionRequest.findMany({
      where: { status: "active", OR: [{ fromUserId: parentId }, { toUserId: parentId }] },
      select: { fromUserId: true, toUserId: true },
    }),
  ]);
  const ids = new Set<string>((guardianships ?? []).map((g) => g.juniorPlayerId));
  for (const c of connections ?? []) {
    const other = c.fromUserId === parentId ? c.toUserId : c.fromUserId;
    if (!ids.has(other) && (await mayParentReadChild(parentId, other))) ids.add(other);
  }
  return [...ids];
}
