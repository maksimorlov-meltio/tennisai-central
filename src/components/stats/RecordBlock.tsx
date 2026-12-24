// ============================================================
// The record: plain counts, true from the first match. Matches, sets and games
// won out of how many, the last results in order, tie-breaks and deciding sets.
// A percentage joins a count only once the server's minimum is reached.
// Shared by the player's Stats page, the coach's drawer and the parent's page.
// ============================================================
import { FormChip } from "@/components/stats/FormChip";
import { formatOutOf, formatPct, matchCountLabel } from "@/lib/stats/format";
import { useT } from "@/lib/i18n";
import type { AggregateMatchStats, RecordTally } from "@/types";

function Tile({ label, won, total, detail }: { label: string; won: number; total: number; detail: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground sm:text-2xl">{formatOutOf(won, total)}</p>
      <p className="text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

export function RecordBlock({ stats }: { stats: AggregateMatchStats }) {
  const { t } = useT();
  const { record, minimum, resultsRecorded, recentForm } = stats;
  const from = (tally: RecordTally) => t("matches.sampleFrom", { sample: matchCountLabel(tally.matches) });
  const missing = stats.matchesPlayed - resultsRecorded;
  const close = [
    { label: t("statsRecord.tieBreaks"), tally: record.tieBreaks },
    { label: t("statsRecord.decidingSets"), tally: record.decidingSets },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {resultsRecorded > 0 && (
          <Tile
            label={t("statsRecord.matchesWon")}
            won={stats.wins ?? 0}
            total={resultsRecorded}
            detail={
              resultsRecorded >= minimum.results
                ? formatPct(stats.winRatePct)
                : t("matches.sampleFrom", { sample: matchCountLabel(resultsRecorded) })
            }
          />
        )}
        {record.sets.total > 0 && (
          <Tile label={t("statsRecord.setsWon")} won={record.sets.won} total={record.sets.total} detail={from(record.sets)} />
        )}
        {record.games.total > 0 && (
          <Tile label={t("statsRecord.gamesWon")} won={record.games.won} total={record.games.total} detail={from(record.games)} />
        )}
      </div>

      {recentForm.matches.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{t("statsRecord.lastResults")}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {recentForm.matches.map((entry) => (
              <FormChip key={entry.id} entry={entry} />
            ))}
          </div>
        </div>
      )}

      {close.some((c) => c.tally.total > 0) ? (
        <dl className="border-t border-border pt-1">
          {close.map(({ label, tally }) => (
            <div key={label} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
              <dt className="text-foreground">{label}</dt>
              <dd className={tally.total > 0 ? "font-semibold tabular-nums text-foreground" : "text-muted-foreground"}>
                {tally.total > 0
                  ? t("statsRecord.wonOf", { won: tally.won, total: tally.total })
                  : t("statsRecord.nonePlayed")}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        record.sets.total > 0 && <p className="text-xs text-muted-foreground">{t("statsRecord.noClose")}</p>
      )}

      {(record.resultsFromScore > 0 || missing > 0) && (
        <div className="space-y-1 text-xs text-muted-foreground">
          {record.resultsFromScore > 0 && <p>{t("statsRecord.fromScore", { count: record.resultsFromScore })}</p>}
          {missing > 0 && <p>{t("statsRecord.missing", { count: missing })}</p>}
        </div>
      )}
    </div>
  );
}
