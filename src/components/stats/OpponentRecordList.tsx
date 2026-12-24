// Who was played, most recently first. A player's own results only: opponents
// are never ordered by strength or compared with one another.
import { formatMatchDate, matchCountLabel } from "@/lib/stats/format";
import { useT } from "@/lib/i18n";
import type { OpponentRecord } from "@/types";

/** Enough to recognise a season's regulars without becoming a directory. */
const SHOWN = 6;

export function OpponentRecordList({ opponents }: { opponents: OpponentRecord[] }) {
  const { t } = useT();
  return (
    <ul className="divide-y divide-border">
      {opponents.slice(0, SHOWN).map((o) => (
        <li key={o.opponentId} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="break-words text-sm font-medium text-foreground">{o.name}</p>
            {o.lastPlayed && (
              <p className="text-xs text-muted-foreground">
                {t("statsRecord.lastPlayed", { date: formatMatchDate(o.lastPlayed) })}
              </p>
            )}
          </div>
          <span className="shrink-0 text-sm text-foreground">
            {o.resultsRecorded > 0
              ? t("statsRecord.wonOf", { won: o.wins, total: o.resultsRecorded })
              : t("statsRecord.noResult", { sample: matchCountLabel(o.matches) })}
          </span>
        </li>
      ))}
    </ul>
  );
}
