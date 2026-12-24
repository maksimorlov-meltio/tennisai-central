// A pooled figure with its sample on the same line. A percentage over too few
// points is shown as the counts behind it ("34 of 55") instead.
import { canStatePct, formatCount, formatOutOf, formatPct, formatRatio, formatSample } from "@/lib/stats/format";
import type { PctMinimum, StatMetric } from "@/types";

export type MetricKind = "pct" | "count" | "ratio";

export interface MetricTileProps {
  label: string;
  metric: StatMetric;
  kind: MetricKind;
  minimum: PctMinimum;
}

function formatMetric(metric: StatMetric, kind: MetricKind, minimum: PctMinimum): string {
  if (kind === "count") return formatCount(metric);
  if (kind === "ratio") return formatRatio(metric);
  const counts = formatOutOf(metric.won ?? 0, metric.total ?? 0);
  return canStatePct(metric, minimum) ? `${formatPct(metric)} (${counts})` : counts;
}

export function MetricTile({ label, metric, kind, minimum }: MetricTileProps) {
  return (
    <div className="border-b border-border py-3 first:pt-0 last:border-b-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="text-lg font-semibold text-foreground">{formatMetric(metric, kind, minimum)}</p>
        <span className="text-xs text-muted-foreground">{formatSample(metric)}</span>
      </div>
    </div>
  );
}
