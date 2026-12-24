// What the player has logged since the coach's last session with them. Pure.
import { MATCH_ISSUE_TAGS, type MatchIssueTag } from "../matches/issues.schema";
import type { FocusInput } from "./engine";

export interface SinceLastSession {
  /** End of the last session this coach ran with the player. */
  since: string;
  matches: { logged: number; wins: number; losses: number };
  tags: { tag: MatchIssueTag; count: number }[];
  /** The player's answers about that session, or null if none were given. */
  checkIn: { energy: number | null; feeling: string | null; tags: string[] } | null;
  restrings: number;
}

export function sinceLastSession(input: FocusInput): SinceLastSession | null {
  const last = input.sessions
    .filter((s) => s.visible && s.attendance !== "absent" && s.attendance !== "excused")
    .sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0];
  if (!last) return null;
  const after = (d: Date | string) => new Date(d).getTime() > last.endDate.getTime();

  const matches = input.matches.filter((m) => after(m.createdAt));
  const issues = input.matches.flatMap((m) => m.issues).filter((i) => after(i.createdAt));
  return {
    since: last.endDate.toISOString(),
    matches: {
      logged: matches.length,
      wins: matches.filter((m) => m.result === "win").length,
      losses: matches.filter((m) => m.result === "loss").length,
    },
    tags: MATCH_ISSUE_TAGS.map((tag) => ({ tag, count: issues.filter((i) => i.tag === tag).length })).filter((t) => t.count > 0),
    checkIn: last.checkIn,
    restrings: input.rackets.flatMap((r) => r.history).filter((s) => after(s.strungAt)).length,
  };
}
