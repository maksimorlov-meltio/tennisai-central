// ============================================================================
// TennisAI — the focus engine: "what to work on", worked out by rules.
//
// PURE: no Prisma, no clock, no network, no model. Each rule is documented in
// docs/recommendations.md and pinned by a fixture test. Output is codes and
// numbers only; the client words them in EN and ES.
//
// Hard lines:
//  - It says WHAT keeps happening and how often, never HOW to fix a stroke.
//  - No comparison with other players.
//  - Body, weight, pain and injury are not inputs.
//  - Too little data gives no item, and `missing` says what to log next.
//  - No free text comes in, except a racket label that is for the screen only.
// ============================================================================

import { MATCH_ISSUE_TAGS, type MatchIssueTag } from "../matches/issues.schema";
import { restringStatus, currentSetOf, cadenceOf, type DatedSet } from "../recommend/restringDue";

export const FOCUS_RULES_VERSION = "focus/1";
export const MAX_FOCUS_ITEMS = 3;

export const MATCH_WINDOW_DAYS = 180;
export const SESSION_WINDOW_DAYS = 120;
const CHECKIN_WINDOW_DAYS = 30;
const ATTENDANCE_WINDOW_DAYS = 60;
export const SESSION_GAP_DAYS = 10;
export const TOURNAMENT_SOON_DAYS = 14;

const DAY = 86_400_000;

export type FocusAudience = "player" | "coach";
export type FocusConfidence = "low" | "medium" | "high";
export type FocusCode =
  | "restring_due"
  | "repeated_issue"
  | "deciding_sets_lost"
  | "low_energy"
  | "session_unclear"
  | "missed_sessions"
  | "session_gap";
export type MissingCode = "match_results" | "loss_tags" | "checkins" | "sessions" | "string_hours" | "tournament";

export interface MatchFact {
  date: Date;
  createdAt: Date;
  result: string | null;
  format: string;
  /** Sets recorded on the scoreline. */
  sets: number;
  issues: { tag: string; createdAt: Date }[];
}

export interface SessionFact {
  endDate: Date;
  /** May this reader see the register mark and check-in of this session? */
  visible: boolean;
  attendance: string | null;
  checkIn: { energy: number | null; feeling: string | null; tags: string[] } | null;
}

export interface RacketFact {
  /** For the screen only. Never part of a prompt. */
  label: string;
  history: DatedSet[];
}

export interface FocusInput {
  now: Date;
  matches: MatchFact[];
  sessions: SessionFact[];
  rackets: RacketFact[];
  nextTournamentStart: Date | null;
}

export interface FocusItem {
  code: FocusCode;
  confidence: FocusConfidence;
  counts: Record<string, number>;
  tag?: MatchIssueTag;
  racket?: string;
}

export interface MissingData {
  code: MissingCode;
  counts: Record<string, number>;
}

export interface FocusResult {
  version: string;
  status: "ok" | "nothing_stands_out" | "too_little_data";
  items: FocusItem[];
  missing: MissingData[];
  totals: {
    matches: number;
    wins: number;
    losses: number;
    sessions: number;
    checkIns: number;
    daysToTournament: number | null;
  };
}

const newestFirst = <T>(rows: T[], at: (r: T) => Date) => [...rows].sort((a, b) => at(b).getTime() - at(a).getTime());

function wentToDecider(m: MatchFact): boolean {
  return (m.format === "best_of_3" && m.sets === 3) || (m.format === "best_of_5" && m.sets === 5);
}

/** Calendar days from `now` to `then`, by UTC date. */
function daysUntil(now: Date, then: Date): number {
  return Math.round((Date.parse(then.toISOString().slice(0, 10)) - Date.parse(now.toISOString().slice(0, 10))) / DAY);
}

export function computeFocus(input: FocusInput, audience: FocusAudience): FocusResult {
  const now = input.now.getTime();
  const within = (d: Date, days: number) => d.getTime() <= now && now - d.getTime() <= days * DAY;

  const matches = newestFirst(input.matches.filter((m) => within(m.date, MATCH_WINDOW_DAYS)), (m) => m.date);
  const decided = matches.filter((m) => m.result === "win" || m.result === "loss");
  const losses = decided.filter((m) => m.result === "loss");
  const sessions = newestFirst(input.sessions.filter((s) => within(s.endDate, SESSION_WINDOW_DAYS)), (s) => s.endDate);
  const attended = (s: SessionFact) => !(s.visible && (s.attendance === "absent" || s.attendance === "excused"));
  const checked = sessions.filter((s) => s.visible && s.checkIn && within(s.endDate, CHECKIN_WINDOW_DAYS));
  const lastCheckIns = checked.slice(0, 5).map((s) => s.checkIn!);
  const daysToTournament =
    input.nextTournamentStart && daysUntil(input.now, input.nextTournamentStart) >= 0
      ? daysUntil(input.now, input.nextTournamentStart)
      : null;
  const soon = daysToTournament !== null && daysToTournament <= TOURNAMENT_SOON_DAYS;

  /** Lower number = shown first. */
  const found: { priority: number; item: FocusItem }[] = [];
  const add = (priority: number, item: FocusItem) => found.push({ priority, item });

  // ── restring_due ──
  const due = input.rackets
    .flatMap((r) => {
      const status = restringStatus(r.history);
      if (status.state !== "due") return [];
      const hours = currentSetOf(r.history)!.hoursPlayed!;
      return [{ label: r.label, hours, dueAt: status.dueAtHours!, jobs: status.basedOnJobs! }];
    })
    .sort((a, b) => b.hours - b.dueAt - (a.hours - a.dueAt))[0];
  if (due) {
    add(soon ? 1 : 7, {
      code: "restring_due",
      confidence: due.jobs >= 4 ? "high" : due.jobs === 3 ? "medium" : "low",
      counts: {
        hours: due.hours,
        dueAt: due.dueAt,
        over: Math.round((due.hours - due.dueAt) * 10) / 10,
        jobs: due.jobs,
        ...(soon ? { daysToTournament: daysToTournament! } : {}),
      },
      racket: due.label,
    });
  }

  // ── repeated_issue ──
  const recentLosses = losses.slice(0, 6);
  if (recentLosses.length >= 3) {
    MATCH_ISSUE_TAGS.map((tag) => ({ tag, tagged: recentLosses.filter((m) => m.issues.some((i) => i.tag === tag)).length }))
      .filter((t) => t.tagged >= 3 && t.tagged * 2 >= recentLosses.length)
      .sort((a, b) => b.tagged - a.tagged) // stable: ties keep the fixed tag order
      .slice(0, 2)
      .forEach(({ tag, tagged }) =>
        add(2, {
          code: "repeated_issue",
          confidence: tagged >= 5 ? "high" : tagged === 4 ? "medium" : "low",
          counts: { tagged, of: recentLosses.length },
          tag,
        }),
      );
  }

  // ── deciding_sets_lost ──
  const deciders = decided.filter(wentToDecider).slice(0, 4);
  const lost = deciders.filter((m) => m.result === "loss").length;
  if (deciders.length >= 3 && lost >= 3) {
    add(3, { code: "deciding_sets_lost", confidence: lost === 4 ? "medium" : "low", counts: { lost, of: deciders.length } });
  }

  // ── low_energy ──
  const low = lastCheckIns.filter(
    (c) => (c.energy !== null && c.energy <= 2) || c.tags.includes("Felt tired") || c.tags.includes("Too hard"),
  ).length;
  if (lastCheckIns.length >= 3 && low >= 3) {
    add(4, {
      code: "low_energy",
      confidence: low >= 4 ? "high" : lastCheckIns.length >= 4 ? "medium" : "low",
      counts: { low, of: lastCheckIns.length },
    });
  }

  // ── session_unclear ──
  const unclear = lastCheckIns.filter((c) => c.tags.includes("Felt confused") || c.tags.includes("Need more practice")).length;
  if (unclear >= 2) {
    add(5, { code: "session_unclear", confidence: unclear >= 3 ? "medium" : "low", counts: { count: unclear, of: lastCheckIns.length } });
  }

  // ── missed_sessions (coach only: an absence has reasons a rule cannot see) ──
  if (audience === "coach") {
    const marked = sessions
      .filter((s) => s.visible && s.attendance && s.attendance !== "excused" && within(s.endDate, ATTENDANCE_WINDOW_DAYS))
      .slice(0, 6);
    const absent = marked.filter((s) => s.attendance === "absent").length;
    if (marked.length >= 3 && absent >= 2) {
      add(6, { code: "missed_sessions", confidence: absent >= 3 ? "high" : "medium", counts: { absent, of: marked.length } });
    }
  }

  // ── session_gap ──
  const lastSession = sessions.find(attended);
  if (lastSession) {
    const days = Math.floor((now - lastSession.endDate.getTime()) / DAY);
    if (days >= SESSION_GAP_DAYS) add(8, { code: "session_gap", confidence: "medium", counts: { days } });
  }

  // ── What is missing ──
  const missing: MissingData[] = [];
  if (decided.length < 3) missing.push({ code: "match_results", counts: { have: decided.length } });
  const untagged = recentLosses.filter((m) => m.issues.length === 0).length;
  if (untagged > 0) missing.push({ code: "loss_tags", counts: { untagged, of: recentLosses.length } });
  const recentSessions = sessions.filter((s) => s.visible && attended(s) && within(s.endDate, CHECKIN_WINDOW_DAYS));
  const answered = recentSessions.filter((s) => s.checkIn).length;
  if (recentSessions.length > 0 && answered < Math.min(3, recentSessions.length)) {
    missing.push({ code: "checkins", counts: { done: answered, of: recentSessions.length } });
  }
  if (sessions.length === 0) missing.push({ code: "sessions", counts: {} });
  const stringsKnown = input.rackets.some(
    (r) => cadenceOf(r.history) && (currentSetOf(r.history)?.hoursPlayed ?? null) !== null,
  );
  if (!stringsKnown) missing.push({ code: "string_hours", counts: {} });
  if (daysToTournament === null) missing.push({ code: "tournament", counts: {} });

  const items = found
    .sort((a, b) => a.priority - b.priority)
    .slice(0, MAX_FOCUS_ITEMS)
    .map((f) => f.item);

  const enough = decided.length >= 3 || checked.length >= 3;

  return {
    version: FOCUS_RULES_VERSION,
    status: items.length ? "ok" : enough ? "nothing_stands_out" : "too_little_data",
    items,
    missing,
    totals: {
      matches: matches.length,
      wins: decided.length - losses.length,
      losses: losses.length,
      sessions: sessions.filter(attended).length,
      checkIns: checked.length,
      daysToTournament,
    },
  };
}
