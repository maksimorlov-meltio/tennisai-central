// What would add more to this page: one specific action per missing number,
// and nothing at all once nothing is missing.
import { Link } from "react-router-dom";
import { Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { hasValue } from "@/lib/stats/format";
import { useT } from "@/lib/i18n";
import type { AggregateMatchStats } from "@/types";

export function NextNumbers({ stats }: { stats: AggregateMatchStats }) {
  const { t } = useT();
  const { serve, returnGame } = stats;
  const steps: string[] = [];
  const undecided = stats.matchesPlayed - stats.resultsRecorded;
  if (undecided > 0) steps.push(t("statsRecord.next.result", { count: undecided }));
  const more = stats.minimum.results - stats.resultsRecorded;
  if (more > 0) steps.push(t("statsRecord.next.winRate", { count: more }));
  if (!hasValue(serve.aces) && !hasValue(serve.doubleFaults)) steps.push(t("statsRecord.next.serve"));
  if (!hasValue(serve.firstServePct) && !hasValue(returnGame.returnPointsWonPct)) steps.push(t("statsRecord.next.points"));
  if (stats.racquets.length === 0) steps.push(t("statsRecord.next.racket"));
  if (steps.length === 0) return null;
  return (
    <DashboardCard title={t("statsRecord.next.title")} icon={<Unlock className="h-4 w-4" />}>
      <ul className="space-y-2 text-sm text-foreground">
        {steps.map((step) => (
          <li key={step} className="border-l-2 border-primary pl-3">{step}</li>
        ))}
      </ul>
      <Button asChild variant="outline" size="sm" className="mt-4 coarse:min-h-11">
        <Link to="/matches">{t("statsRecord.next.open")}</Link>
      </Button>
    </DashboardCard>
  );
}
