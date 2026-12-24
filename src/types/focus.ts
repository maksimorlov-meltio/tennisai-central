// Shapes of server/src/focus. Codes and numbers only: the words are in locales.
import type { MatchIssueTag } from "@/types/matchIssues";

export type FocusCode =
  | "restring_due"
  | "repeated_issue"
  | "deciding_sets_lost"
  | "low_energy"
  | "session_unclear"
  | "missed_sessions"
  | "session_gap";
export type MissingCode = "match_results" | "loss_tags" | "checkins" | "sessions" | "string_hours" | "tournament";

export interface FocusItem {
  code: FocusCode;
  confidence: "low" | "medium" | "high";
  counts: Record<string, number>;
  tag?: MatchIssueTag;
  racket?: string;
}

export interface FocusResult {
  version: string;
  status: "ok" | "nothing_stands_out" | "too_little_data";
  items: FocusItem[];
  missing: { code: MissingCode; counts: Record<string, number> }[];
  totals: { matches: number; wins: number; losses: number; sessions: number; checkIns: number; daysToTournament: number | null };
}

export interface SinceLastSession {
  since: string;
  matches: { logged: number; wins: number; losses: number };
  tags: { tag: MatchIssueTag; count: number }[];
  checkIn: { energy: number | null; feeling: string | null; tags: string[] } | null;
  restrings: number;
}

export interface Briefing {
  focus: FocusResult;
  changes: SinceLastSession | null;
  /** Null while no AI provider is configured. */
  writeup: {
    usedToday: number;
    dailyLimit: number;
    usedThisMonth: number;
    monthlyLimit: number;
    cooldownMinutesLeft: number;
  } | null;
}

export interface BriefingWriteup {
  writeup: { briefing: string; suggestions: string[]; evidenceNote: string };
  generatedAt: string;
  model: string;
  usage: { inputTokens: number; outputTokens: number } | null;
  usedToday: number;
  dailyLimit: number;
  usedThisMonth: number;
  monthlyLimit: number;
}
