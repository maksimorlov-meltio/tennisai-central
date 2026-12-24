// ============================================================
// Statistics — every figure on this page is computed by the API from match
// rows the player logged. Nothing is seeded, sampled, smoothed or estimated.
//
// Ordered for a player on a phone: the record (counts, true from one match),
// what went wrong most, where and against whom, what would add more, then the
// figures that need more matches or somebody counting. A block with nothing to
// say is not drawn; NextNumbers names the one thing that would fill it.
// ============================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, ClipboardList, Plus, Swords, Target, Trophy, Users, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { EmptyState, ErrorState } from "@/components/ui/shared";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { useT } from "@/lib/i18n";
import {
  ExpandableMatchRow,
  MetricGroupCard,
  NextNumbers,
  OpponentRecordList,
  RacquetSplitList,
  RecordBlock,
  StatsTrend,
  SurfaceSplitList,
} from "@/components/stats";
import { useMatchStats, useMatches } from "@/hooks/api/matches";
import { IssueSummaryCard } from "@/components/matches/IssueSummaryCard";
import { useAuth } from "@/auth/AuthContext";
import { formatMatchDate, matchCountLabel } from "@/lib/stats/format";

/** How many of the latest results the record lists. */
const RECENT_FORM = 10;

export default function StatsPage() {
  const { t } = useT();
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
            : stats.firstMatchDate && stats.lastMatchDate && stats.firstMatchDate !== stats.lastMatchDate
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

  return (
    <div className="space-y-6">
      {header}

      <div className="grid gap-6 lg:grid-cols-2">
        <DashboardCard title={t("statsRecord.title")} icon={<Trophy className="h-4 w-4" />}>
          <RecordBlock stats={stats} />
        </DashboardCard>

        <IssueSummaryCard playerId={user?.id} />

        <DashboardCard title={t("stats.cards.bySurface")} icon={<Target className="h-4 w-4" />}>
          <SurfaceSplitList splits={stats.surfaces} minResults={stats.minimum.results} />
        </DashboardCard>

        {stats.record.opponents.length > 0 && (
          <DashboardCard title={t("statsRecord.opponents")} icon={<Users className="h-4 w-4" />}>
            <OpponentRecordList opponents={stats.record.opponents} />
          </DashboardCard>
        )}

        <NextNumbers stats={stats} />

        {stats.racquets.length > 0 && (
          <DashboardCard title={t("stats.cards.byRacquet")} icon={<Zap className="h-4 w-4" />}>
            <RacquetSplitList splits={stats.racquets} untagged={stats.matchesWithoutRacquet} minimum={stats.minimum} />
          </DashboardCard>
        )}

        <MetricGroupCard
          title={t("stats.cards.serve")}
          description={t("statsRecord.counted")}
          icon={<Swords className="h-4 w-4" />}
          items={serve}
          minimum={stats.minimum}
        />
        <MetricGroupCard
          title={t("stats.cards.returnRally")}
          description={t("statsRecord.counted")}
          icon={<BarChart3 className="h-4 w-4" />}
          items={returnAndRally}
          minimum={stats.minimum}
        />
      </div>

      {/* Below the win-rate minimum the record says everything this could. */}
      {user && stats.resultsRecorded >= stats.minimum.results && <StatsTrend playerId={user.id} />}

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
