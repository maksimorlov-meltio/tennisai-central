// The result half of a surface or racket row: "won 2 of 3", and the win rate
// with its bar only once there are enough results to state one.
import { formatPct, matchCountLabel } from "@/lib/stats/format";
import { useT } from "@/lib/i18n";
import type { ReactNode } from "react";

interface Split {
  matches: number;
  resultsRecorded: number;
  wins: number | null;
  winRatePct: number | null;
}

export function SplitResult({ label, split, minResults }: { label: ReactNode; split: Split; minResults: number }) {
  const { t } = useT();
  const missing = split.matches - split.resultsRecorded;
  const rate = split.resultsRecorded >= minResults ? split.winRatePct : null;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-sm font-medium text-foreground">{label}</span>
        <span className="shrink-0 text-sm tabular-nums text-foreground">
          {split.resultsRecorded > 0
            ? t("statsRecord.wonOf", { won: split.wins ?? 0, total: split.resultsRecorded })
            : t("statsRecord.noResult", { sample: matchCountLabel(split.matches) })}
          {rate !== null && <span className="ml-2 font-semibold">{formatPct(rate)}</span>}
        </span>
      </div>
      {rate !== null && (
        <div className="h-1.5 bg-muted" aria-hidden="true">
          <div className="h-full bg-primary" style={{ width: `${Math.min(100, rate)}%` }} />
        </div>
      )}
      {split.resultsRecorded > 0 && missing > 0 && (
        <p className="text-xs text-muted-foreground">{t("statsRecord.missing", { count: missing })}</p>
      )}
    </>
  );
}
