// ============================================================
// Two periods side by side, for one player or for a group. No arrows and no
// colours: more sessions is not "better" in a week with a tournament in it, and
// that reading is the coach's to make.
// ============================================================
import { MIN_REGISTERS } from "@/lib/roster/progress";
import { useT } from "@/lib/i18n";
import type { AttendanceCount, MatchCount } from "@/types";

export interface ComparisonRow {
  label: string;
  /** Null: too little behind it to say. */
  current: string | null;
  previous: string | null;
}

interface PeriodComparisonProps {
  caption: string;
  rows: ComparisonRow[];
  /** Set when the earlier period holds nothing at all; said once, above the table. */
  nothingBefore: string | null;
}

export function PeriodComparison({ caption, rows, nothingBefore }: PeriodComparisonProps) {
  const { t } = useT();
  const cell = (value: string | null) =>
    value ?? <span className="font-normal text-muted-foreground">{t("coachTeam.compare.notEnough")}</span>;
  return (
    <div className="space-y-3">
      {nothingBefore && <p className="text-sm text-muted-foreground">{nothingBefore}</p>}
      <table className="w-full table-fixed text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <td className="py-1.5" />
            <th scope="col" className="py-1.5 pr-2 font-medium">{t("coachTeam.compare.current")}</th>
            {!nothingBefore && <th scope="col" className="py-1.5 font-medium">{t("coachTeam.compare.previous")}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.label} className="align-top">
              <th scope="row" className="break-words py-2 pr-2 font-normal text-muted-foreground">{row.label}</th>
              <td className="break-words py-2 pr-2 font-semibold text-foreground">{cell(row.current)}</td>
              {!nothingBefore && <td className="break-words py-2 text-foreground">{cell(row.previous)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The words for a count, the same wherever a coach reads one. */
export function useCountText() {
  const { t, formatNumber } = useT();
  return {
    sessions: (n: number) => (n === 0 ? t("coachTeam.count.none") : formatNumber(n)),
    /** `registers` is how many sessions the marks come from. */
    attendance: ({ attended, marked }: AttendanceCount, registers: number) =>
      registers < MIN_REGISTERS ? null : t("coachTeam.count.attended", { attended, marked }),
    matches: ({ played, won, lost }: MatchCount) => {
      if (played === 0) return t("coachTeam.count.none");
      const open = played - won - lost;
      return [
        t("coachTeam.count.record", { won, lost }),
        open > 0 && t("coachTeam.count.noResult", { count: open }),
      ].filter(Boolean).join(" · ");
    },
  };
}
