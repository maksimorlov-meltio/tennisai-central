// One W/L chip per match. A match with no result renders a dashed "—" chip
// rather than being silently dropped or counted as a loss.
import { NO_VALUE, formatMatchDate } from "@/lib/stats/format";
import { cn } from "@/lib/utils";
import type { RecentFormMatch } from "@/types";
import { useT } from "@/lib/i18n";

export function FormChip({ entry }: { entry: RecentFormMatch }) {
  const { t } = useT();
  if (entry.result === null) {
    return (
      <span
        title={t("stats.form.resultNotRecorded")}
        className="flex h-7 w-7 items-center justify-center border border-dashed border-border text-xs text-muted-foreground"
      >
        {NO_VALUE}
      </span>
    );
  }
  return (
    <span
      title={entry.date ? formatMatchDate(entry.date) : undefined}
      className={cn(
        "flex h-7 w-7 items-center justify-center text-xs font-bold",
        entry.result === "win" ? "bg-primary/15 text-primary" : "bg-muted text-foreground",
      )}
    >
      {entry.result === "win" ? t("stats.form.win") : t("stats.form.loss")}
    </span>
  );
}
