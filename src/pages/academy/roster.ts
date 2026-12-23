import type { AcademyDetail, AcademyMember } from "@/types/academies";

export const fullName = (m: AcademyMember) => `${m.firstName} ${m.lastName}`;

/** Joined members only: the coaches, the players, and the players no academy coach has. */
export function rosterOf(academy: AcademyDetail) {
  const joined = academy.members.filter((m) => m.status === "member");
  // An admin who holds a coach account can be given players too.
  const coaches = joined.filter((m) => (m.role === "coach" || m.role === "admin") && m.accountRole === "coach");
  const players = joined.filter((m) => m.role === "player");
  const assigned = new Set(academy.assignments.map((a) => a.playerId));
  return {
    coaches,
    players,
    unassigned: players.filter((p) => !assigned.has(p.userId)),
    pending: academy.members.length - joined.length,
  };
}
