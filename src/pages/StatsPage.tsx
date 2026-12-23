// ============================================================
// Statistics — every figure on this page is computed by the API from match
// rows the player logged. Nothing is seeded, sampled, smoothed or estimated.
//
// Ordered for a player on a phone: what happened (record, last results), where
// it is going (StatsTrend), what to work on (tags), then the details. Figures
// that need point-by-point counts appear once somebody has entered them.
// ============================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, BarChart3, ClipboardList, Plus, Swords, Target, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { EmptyState, ErrorState } from "@/components/ui/shared";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { useT } from "@/lib/i18n";
import {
  ExpandableMatchRow,
  HeadlineCard,
  MetricGroupCard,
  RacquetSplitList,
  RecentFormStrip,
  StatsTrend,
  SurfaceSplitList,
} from "@/components/stats";
import { useMatchStats, useMatches } from "@/hooks/api/matches";
import { IssueSummaryCard } from "@/components/matches/IssueSummaryCard";
import { useAuth } from "@/auth/AuthContext";
import { formatMatchDate, formatPct, formatWinLoss, hasValue, matchCountLabel } from "@/lib/stats/format";

/** How many of the latest results the form strip shows. */
const RECENT_FORM = 10;

export default function StatsPage() {
  const { t, formatNumber } = useT();
  const [openMatchId, setOpenMatchId] = useState<string | null>(null);
  const { user } = useAuth();

  const { data: matches = [], isLoading: matchesLoading, error: matchesError, refetch: refetchMatches } = useMatches();
  const {
    data: stats,
    isLoading: statsLoading,
    error: statsError,
    refetch: refetchStats,
  } = useMatchStats(undefined, RECENT_FORM);

  const retry = () => {
    void refetchStats();
    void refetchMatches();
  };

  if (statsLoading || matchesLoading) return <PageSkeleton variant="dashboard" />;

  if (statsError || matchesError || !stats) {
    return <ErrorState error={statsError ?? matchesError} message={t("states.load.stats")} onRetry={retry} />;
  }

  const header = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("stats.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {stats.matchesPlayed === 0
            ? t("stats.overview")
            : stats.firstMatchDate && stats.lastMatchDate
              ? t("stats.computedFromRange", {
                  sample: matchCountLabel(stats.matchesPlayed),
                  from: formatMatchDate(stats.firstMatchDate),
                  to: formatMatchDate(stats.lastMatchDate),
                })
              : `${t("stats.computedFrom", { sample: matchCountLabel(stats.matchesPlayed) })}.`}
        </p>
      </div>
      <Button asChild variant="outline" className="gap-2 self-start">
        <Link to="/matches">
          <Plus className="h-4 w-4" /> {t("matches.logMatch")}
        </Link>
      </Button>
    </div>
  );

  if (stats.matchesPlayed === 0) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          icon={<BarChart3 className="h-6 w-6 text-muted-foreground" />}
          title={t("empty.stats.title")}
          description={t("empty.stats.description")}
          action={
            <Button asChild className="gap-1.5">
              <Link to="/matches">
                <ClipboardList className="h-4 w-4" /> {t("empty.stats.action")}
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const serve = [
    { label: t("stats.metric.firstServeIn"), metric: stats.serve.firstServePct, kind: "pct" as const },
    { label: t("stats.metric.firstServePointsWon"), metric: stats.serve.firstServeWonPct, kind: "pct" as const },
    { label: t("stats.metric.secondServePointsWon"), metric: stats.serve.secondServeWonPct, kind: "pct" as const },
    { label: t("stats.metric.aces"), metric: stats.serve.aces, kind: "count" as const },
    { label: t("stats.metric.doubleFaults"), metric: stats.serve.doubleFaults, kind: "count" as const },
    { label: t("stats.metric.breakPointsSaved"), metric: stats.breakPoints.savePct, kind: "pct" as const },
  ];
  const returnAndRally = [
    { label: t("stats.metric.returnPointsWon"), metric: stats.returnGame.returnPointsWonPct, kind: "pct" as const },
    { label: t("stats.metric.breakPointsConverted"), metric: stats.breakPoints.conversionPct, kind: "pct" as const },
    { label: t("stats.metric.winners"), metric: stats.rally.winners, kind: "count" as const },
    { label: t("stats.metric.unforcedErrors"), metric: stats.rally.unforcedErrors, kind: "count" as const },
    { label: t("stats.metric.winnerToUnforced"), metric: stats.rally.winnerToUnforcedRatio, kind: "ratio" as const },
    { label: t("stats.metric.netPointsWon"), metric: stats.rally.netPointsWonPct, kind: "pct" as const },
  ];
  const anyCounts = [...serve, ...returnAndRally].some((i) => hasValue(i.metric));

  return (
    <div className="space-y-6">
      {header}

      {/* ── Headline ── */}
      <div className="grid gap-4 sm:grid-cols-3">
        <HeadlineCard
          label={t("stats.headline.matchesPlayed")}
          value={formatNumber(stats.matchesPlayed)}
          caption={
            stats.resultsRecorded === stats.matchesPlayed
              ? t("stats.headline.allWithResult")
              : t("stats.headline.someWithResult", { count: stats.resultsRecorded })
          }
        />
        <HeadlineCard
          label={t("stats.headline.winLoss")}
          value={formatWinLoss(stats.wins, stats.losses)}
          caption={stats.resultsRecorded > 0 ? t("stats.headline.winsLosses") : t("stats.headline.noResults")}
        />
        <HeadlineCard
          label={t("stats.headline.winRate")}
          value={formatPct(stats.winRatePct)}
          caption={
            stats.resultsRecorded > 0
              ? t("stats.headline.fromWithResult", { sample: matchCountLabel(stats.resultsRecorded) })
              : t("stats.headline.noResults")
          }
        />
      </div>

      <DashboardCard
        title={t("stats.cards.recentForm")}
        description={t("stats.cards.recentFormDescription", { sample: matchCountLabel(stats.recentForm.sampleSize) })}
        icon={<Activity className="h-4 w-4" />}
      >
        <RecentFormStrip form={stats.recentForm} />
      </DashboardCard>

      {user && <StatsTrend playerId={user.id} />}

      {/* ── What keeps coming back — the tags from the last five matches, read as a pattern ── */}
      <IssueSummaryCard playerId={user?.id} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ── Surfaces ── */}
        <DashboardCard
          title={t("stats.cards.bySurface")}
          description={t("stats.cards.bySurfaceDescription")}
          icon={<Target className="h-4 w-4" />}
        >
          <SurfaceSplitList splits={stats.surfaces} />
        </DashboardCard>

        {/* ── Rackets & tension — the split a player changing strings came for ── */}
        <DashboardCard
          title={t("stats.cards.byRacquet")}
          description={t("stats.cards.byRacquetDescription")}
          icon={<Zap className="h-4 w-4" />}
        >
          <RacquetSplitList splits={stats.racquets} untagged={stats.matchesWithoutRacquet} />
        </DashboardCard>

        <MetricGroupCard
          title={t("stats.cards.serve")}
          description={t("stats.cards.serveDescription")}
          icon={<Swords className="h-4 w-4" />}
          items={serve}
        />
        <MetricGroupCard
          title={t("stats.cards.returnRally")}
          description={t("stats.cards.returnRallyDescription")}
          icon={<BarChart3 className="h-4 w-4" />}
          items={returnAndRally}
        />
      </div>

      {!anyCounts && (
        <div className="border border-dashed border-border p-4">
          <p className="text-sm font-medium text-foreground">{t("statsTrend.countsTitle")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("statsTrend.countsBody")}</p>
        </div>
      )}

      {/* ── Recent matches — drill down to the match behind the numbers ── */}
      <DashboardCard
        title={t("stats.cards.recentMatches")}
        description={t("stats.cards.recentMatchesDescription")}
        icon={<ClipboardList className="h-4 w-4" />}
        action={
          <Button asChild variant="ghost" size="sm">
            <Link to="/matches">{t("stats.cards.viewAll")}</Link>
          </Button>
        }
      >
        {matches.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("stats.cards.noMatches")}</p>
        ) : (
          <div>
            {matches.slice(0, 5).map((match) => (
              <ExpandableMatchRow
                key={match.id}
                match={match}
                isOpen={openMatchId === match.id}
                onToggle={() => setOpenMatchId(openMatchId === match.id ? null : match.id)}
              />
            ))}
          </div>
        )}
      </DashboardCard>
    </div>
  );
}
