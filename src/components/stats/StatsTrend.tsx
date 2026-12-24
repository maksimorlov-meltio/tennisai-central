// ============================================================
// One player's figures over time.
//
// Every percentage is computed by the server from logged matches, and is
// absent when a month (or quarter) holds too little to state one. Each row
// prints what it was computed from, and with too few such rows the counts so
// far are listed as they are, with no percentage and no bar. Works for any player the signed-in user may read: the server
// decides, a refusal renders as "no access".
//
// Horizontal bars rather than a line: on a phone each row has room for its
// sample, and an empty month is a visible gap instead of a slope across it.
// ============================================================
import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { QuickChip } from "@/components/mobile/QuickSheetParts";
import { ErrorState, LoadingState } from "@/components/ui/shared";
import { useMatchTrends } from "@/hooks/api/matches";
import { formatPct, matchCountLabel, toCalendarDate } from "@/lib/stats/format";
import { useT } from "@/lib/i18n";
import type { MatchTrends, MatchTrendSeries, TrendBucket, TrendMetricId } from "@/types";

export interface StatsTrendProps {
  /** Whose matches. */
  playerId: string;
  className?: string;
}

export function StatsTrend({ playerId, className }: StatsTrendProps) {
  const { t } = useT();
  const { data, isLoading, error, refetch } = useMatchTrends(playerId);
  const [picked, setPicked] = useState<TrendMetricId | null>(null);

  // A figure nobody ever entered the counts for is not offered.
  const series = (data?.series ?? []).filter((s) => s.matches > 0);
  const active = series.find((s) => s.metric === picked) ?? series.find((s) => s.enough) ?? series[0];

  return (
    <DashboardCard
      title={t("statsTrend.title")}
      description={t("statsTrend.description")}
      icon={<TrendingUp className="h-4 w-4" />}
      className={className}
    >
      {isLoading ? (
        <LoadingState className="py-2" />
      ) : error || !data ? (
        <ErrorState className="py-6" error={error} message={t("statsTrend.failed")} onRetry={() => void refetch()} />
      ) : !active ? (
        <p className="py-2 text-sm text-muted-foreground">{t("statsTrend.empty")}</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("statsTrend.pick")}>
            {series.map((s) => (
              <QuickChip key={s.metric} selected={s.metric === active.metric} onClick={() => setPicked(s.metric)}>
                {t(`statsTrend.metric.${s.metric}`)}
              </QuickChip>
            ))}
          </div>
          {active.enough ? (
            <TrendRows series={active} />
          ) : (
            <SoFar series={active} needed={data.minimum.buckets} />
          )}
          <Rule series={active} minimum={data.minimum} />
        </div>
      )}
    </DashboardCard>
  );
}

function Rule({ series, minimum }: { series: MatchTrendSeries; minimum: MatchTrends["minimum"] }) {
  const { t } = useT();
  return (
    <p className="text-xs text-muted-foreground">
      {series.metric === "winRatePct"
        ? t("statsTrend.ruleResults", { results: minimum.results, buckets: minimum.buckets })
        : t(series.metric === "gamesWonPct" ? "statsTrend.ruleGames" : "statsTrend.rulePoints", {
            points: minimum.points,
            matches: minimum.matches,
            buckets: minimum.buckets,
          })}
    </p>
  );
}

/** The words for one series' rows: its periods and what each was computed from. */
function useTrendWords(series: MatchTrendSeries) {
  const { t, formatDate } = useT();

  const period = (bucket: TrendBucket) => {
    const start = toCalendarDate(bucket.start);
    if (series.granularity === "month") return formatDate(start, { month: "short", year: "numeric" });
    const end = new Date(start.getFullYear(), start.getMonth() + 2, 1);
    return t("statsTrend.quarter", {
      from: formatDate(start, { month: "short" }),
      to: formatDate(end, { month: "short", year: "numeric" }),
    });
  };

  const counts = (bucket: TrendBucket) => {
    const from = t(`statsTrend.sample.${series.metric}`, { won: bucket.won, total: bucket.total });
    // For the win rate the sample already is a number of matches.
    return series.metric === "winRatePct"
      ? from
      : t("statsTrend.withMatches", { from, sample: matchCountLabel(bucket.matches) });
  };

  return { period, counts };
}

/** Too few periods for a trend: what is known, and how far along it is. */
function SoFar({ series, needed }: { series: MatchTrendSeries; needed: number }) {
  const { t } = useT();
  const { period, counts } = useTrendWords(series);
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border" aria-label={t(`statsTrend.metric.${series.metric}`)}>
        {series.buckets
          .filter((b) => b.matches > 0)
          .map((b) => (
            <li key={b.start} className="flex items-baseline justify-between gap-3 py-2 text-sm first:pt-0">
              <span className="text-foreground">{period(b)}</span>
              <span className="text-right tabular-nums text-foreground">{counts(b)}</span>
            </li>
          ))}
      </ul>
      <p className="text-sm font-medium text-foreground">
        {t("statsTrend.progress", { done: series.buckets.filter((b) => b.value !== null).length, needed })}
      </p>
    </div>
  );
}

function TrendRows({ series }: { series: MatchTrendSeries }) {
  const { t } = useT();
  const { period, counts } = useTrendWords(series);
  const sample = (bucket: TrendBucket) => {
    if (bucket.matches === 0) return t("statsTrend.none");
    return bucket.value === null ? t("statsTrend.tooFew", { from: counts(bucket) }) : counts(bucket);
  };

  return (
    <ol className="space-y-3" aria-label={t(`statsTrend.metric.${series.metric}`)}>
      {series.buckets.map((bucket) => (
        <li key={bucket.start}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-foreground">{period(bucket)}</span>
            {/* A real 0% prints as 0%; only null is a dash. */}
            <span className={bucket.value === null ? "text-muted-foreground" : "font-semibold tabular-nums text-foreground"}>
              {formatPct(bucket.value)}
            </span>
          </div>
          <div className="mt-1 h-2 bg-muted" aria-hidden="true">
            {bucket.value !== null && <div className="h-full bg-primary" style={{ width: `${bucket.value}%` }} />}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{sample(bucket)}</p>
        </li>
      ))}
    </ol>
  );
}
