// A card of pooled figures that shows the ones with data and names the rest in
// one line — a column of dashes tells a player nothing. With no data at all
// the card is not rendered; the page says once how to get these numbers.
import type { ReactNode } from "react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { MetricTile, type MetricKind } from "@/components/stats/MetricTile";
import { hasValue } from "@/lib/stats/format";
import { useT } from "@/lib/i18n";
import type { PctMinimum, StatMetric } from "@/types";

export interface MetricGroupItem {
  label: string;
  metric: StatMetric;
  kind: MetricKind;
}

export function MetricGroupCard({ title, description, icon, items, minimum }: {
  title: string;
  description: string;
  icon: ReactNode;
  items: MetricGroupItem[];
  minimum: PctMinimum;
}) {
  const { t } = useT();
  const shown = items.filter((i) => hasValue(i.metric));
  const missing = items.filter((i) => !hasValue(i.metric));
  if (shown.length === 0) return null;
  return (
    <DashboardCard title={title} description={description} icon={icon}>
      <div>
        {shown.map((item) => (
          <MetricTile key={item.label} {...item} minimum={minimum} />
        ))}
      </div>
      {missing.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {t("statsTrend.notCounted", { list: missing.map((i) => i.label).join(", ") })}
        </p>
      )}
    </DashboardCard>
  );
}
