// The words for a focus item, in the player's voice or about the player.
import type { FocusItem, FocusResult } from "@/types/focus";

type T = (key: string, vars?: Record<string, string | number>) => string;
export type Voice = "player" | "coach";

export function itemTitle(t: T, item: FocusItem, voice: Voice): string {
  const tag = item.tag ? t(`matchIssues.tags.${item.tag}`) : "";
  return t(`focus.${voice}.items.${item.code}.title`, { tag });
}

export function itemEvidence(t: T, item: FocusItem, voice: Voice): string {
  const tag = item.tag ? t(`matchIssues.tags.${item.tag}`) : "";
  const vars = { ...item.counts, tag, racket: item.racket || t("focus.racket") };
  const main = t(`focus.${voice}.items.${item.code}.evidence`, vars);
  return item.counts.daysToTournament === undefined
    ? main
    : `${main} ${t("focus.tournamentIn", { days: item.counts.daysToTournament })}`;
}

export function missingText(t: T, missing: FocusResult["missing"][number], voice: Voice): string {
  return t(`focus.${voice}.missing.${missing.code}`, missing.counts);
}
