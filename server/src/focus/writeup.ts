// ============================================================================
// TennisAI — the coach's written briefing (optional, LLM).
//
// What leaves the server is built HERE, from a whitelist: rule codes, numbers,
// and words from fixed lists. The racket label, the one free-text value in the
// engine's output, is not copied. There are no names, notes, titles, dates,
// ages or places to copy: the loader never selects them.
// ============================================================================

import { z } from "zod";
import { MATCH_ISSUE_TAGS } from "../matches/issues.schema";
import type { FocusResult } from "./engine";
import type { SinceLastSession } from "./changes";
import { FEEDBACK_TAGS } from "./load";

/** Bump on any wording change — it is recorded against every generation. */
export const BRIEFING_PROMPT_VERSION = "player-briefing/1";

export const PSEUDONYM = "Player 1";

export const writeupSchema = z.object({
  briefing: z.string().min(1).max(1200),
  suggestions: z.array(z.string().min(1).max(400)).min(2).max(3),
  evidenceNote: z.string().max(400).default(""),
});

export type Writeup = z.infer<typeof writeupSchema>;

export const BRIEFING_SYSTEM_PROMPT = [
  "You help a tennis coach prepare the next session with one junior player.",
  "Your reader is the coach. You are never writing to the player.",
  "",
  "Rules:",
  "- Use only the evidence supplied. Do not add events, scores, causes, strengths or weaknesses it does not show.",
  "- Quote the counts you rely on.",
  "- The evidence says what happened, not why. Do not diagnose technique; offer things for the coach to check or practise.",
  "- Give no medical, nutritional or psychological advice. Labels such as 'fitness' or 'mental' are only what was",
  "  ticked after a match; for them, suggest the coach talks with the player and nothing more.",
  "- Do not compare the player with other players.",
  `- Refer to the player only as '${PSEUDONYM}'.`,
  "- If the evidence is thin, say so plainly in `evidenceNote`.",
  "",
  "Answer with a single JSON object and nothing else — no prose, no markdown fence:",
  '{ "briefing": string (at most 120 words), "suggestions": string[2..3] (for the next session), "evidenceNote": string }',
].join("\n");

const knownTag = (tag: string | undefined) => MATCH_ISSUE_TAGS.find((t) => t === tag);

/** The whitelist. Anything not named here does not leave the server. */
export function briefingEvidence(focus: FocusResult, changes: SinceLastSession | null) {
  return {
    player: PSEUDONYM,
    focusItems: focus.items.map((i) => ({
      rule: i.code,
      confidence: i.confidence,
      counts: i.counts,
      ...(knownTag(i.tag) ? { issueTag: knownTag(i.tag) } : {}),
    })),
    notLoggedEnough: focus.missing.map((m) => ({ what: m.code, counts: m.counts })),
    totals: focus.totals,
    sinceLastSession: changes && {
      matches: changes.matches,
      issueTags: changes.tags.flatMap((t) => (knownTag(t.tag) ? [{ issueTag: t.tag, count: t.count }] : [])),
      sessionCheckIn: changes.checkIn && {
        energyOutOf5: changes.checkIn.energy,
        tags: changes.checkIn.tags.filter((t) => FEEDBACK_TAGS.has(t)),
      },
      restrings: changes.restrings,
    },
  };
}

export function buildBriefingPrompt(
  focus: FocusResult,
  changes: SinceLastSession | null,
  language: "en" | "es",
): string {
  return [
    `Write the briefing in ${language === "es" ? "Spanish" : "English"}. Keep the label '${PSEUDONYM}' as it is.`,
    `Windows: matches from the last 180 days; check-ins from the last 30 days, sessions this coach ran.`,
    "",
    "EVIDENCE:",
    JSON.stringify(briefingEvidence(focus, changes), null, 1),
  ].join("\n");
}

/** Puts the coach's player's first name back where the model wrote the label. */
export function restoreName(writeup: Writeup, firstName: string): Writeup {
  const swap = (s: string) => s.replace(/\bPlayer 1\b/g, () => firstName);
  return {
    briefing: swap(writeup.briefing),
    suggestions: writeup.suggestions.map(swap),
    evidenceNote: swap(writeup.evidenceNote),
  };
}
