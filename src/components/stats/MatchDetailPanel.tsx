// ============================================================
// Per-match detail — the percentages computed from ONE match's raw counts.
//
// Shared by the match history, the Stats page and the coach's player file. Only
// what was counted is listed; with nothing counted it says so in one line.
// ============================================================

import { NO_VALUE, formatCount, formatPct, formatRatio } from "@/lib/stats/format";
import { cn } from "@/lib/utils";
import type { MatchComputedStats, MatchStatsRaw, MatchView } from "@/types";
import { MatchIssuesPanel } from "@/components/matches/MatchIssuesPanel";
import { useT } from "@/lib/i18n";

export function MatchDetailPanel({ match, className }: { match: MatchView; className?: string }) {
  const { t } = useT();
  // Explicitly typed so an absent block still resolves the optional fields.
  const c: MatchComputedStats = match.computed ?? {};
  const s: MatchStatsRaw = match.stats ?? {};
  const rows = [
    { label: "firstServeIn", value: formatPct(c.firstServePct) },
    { label: "firstServePointsWon", value: formatPct(c.firstServeWonPct) },
    { label: "secondServePointsWon", value: formatPct(c.secondServeWonPct) },
    { label: "returnPointsWon", value: formatPct(c.returnPointsWonPct) },
    { label: "breakPointsConverted", value: formatPct(c.breakPointConversionPct) },
    { label: "breakPointsSaved", value: formatPct(c.breakPointSavePct) },
    { label: "netPointsWon", value: formatPct(c.netPointsWonPct) },
    { label: "aces", value: formatCount(s.aces) },
    { label: "doubleFaults", value: formatCount(s.doubleFaults) },
    { label: "winners", value: formatCount(c.totalWinners) },
    { label: "unforcedErrors", value: formatCount(s.unforcedErrors) },
    { label: "winnerToUnforced", value: formatRatio(c.winnerToUnforcedRatio) },
  ].filter((row) => row.value !== NO_VALUE);

  return (
    <div className={cn("space-y-4 border-t border-border bg-muted/30 p-4", className)}>
      {rows.length > 0 ? (
        <>
          <dl className="grid grid-cols-2 gap-x-6 lg:grid-cols-3">
            {rows.map((row) => (
              <div key={row.label} className="border-b border-border py-2">
                <dt className="text-xs text-muted-foreground">{t(`matches.detail.${row.label}`)}</dt>
                <dd className="text-sm font-semibold text-foreground">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">{t("matches.detail.computedNote")}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("statsRecord.noCounts")}</p>
      )}

      {match.conditions && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{t("matches.detail.conditions")}</span> {match.conditions}
        </p>
      )}

      {match.notesBySet && Object.keys(match.notesBySet).length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("matches.detail.notesBySet")}</p>
          {Object.entries(match.notesBySet).map(([set, note]) => (
            <p key={set} className="text-sm text-foreground">
              <span className="text-muted-foreground">{t("matches.detail.setLabel", { set })}</span> {note}
            </p>
          ))}
        </div>
      )}

      <MatchIssuesPanel matchId={match.id} />
    </div>
  );
}
