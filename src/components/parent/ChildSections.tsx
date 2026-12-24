// ============================================================
// One child, as their parent sees them: week, trainings, matches,
// tournaments. Read-only, and every figure is the server's.
// ============================================================

import { useState } from "react";
import { Calendar, Dumbbell, Swords, Trophy } from "lucide-react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { PlayerMatchResults } from "@/components/matches/PlayerMatchResults";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, StatusBadge } from "@/components/ui/shared";
import { useCalendarEvents, usePlayerTournaments } from "@/hooks/api/queries";
import { useMatches } from "@/hooks/api/matches";
import { useChildTrainings } from "@/hooks/api/parent";
import { useT } from "@/lib/i18n";
import { inNextWeek, splitByTime } from "./schedule";
import type { LinkedChild, ParentTraining } from "@/types";

const DAY: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
const DAY_TIME: Intl.DateTimeFormatOptions = { ...DAY, hour: "2-digit", minute: "2-digit" };
const PAGE = 5;

const rowClass = "rounded-lg border border-border bg-secondary/30 px-4 py-3";

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-4 text-center text-sm text-muted-foreground">{children}</p>;
}

/** A list that starts short and grows on request. */
function Rows<T>({ items, empty, render }: { items: T[]; empty: string; render: (item: T) => React.ReactNode }) {
  const { t } = useT();
  const [shown, setShown] = useState(PAGE);
  if (items.length === 0) return <Empty>{empty}</Empty>;
  return (
    <div className="space-y-2">
      {items.slice(0, shown).map(render)}
      {items.length > shown && (
        <Button variant="ghost" size="sm" className="w-full" onClick={() => setShown((n) => n + PAGE)}>
          {t("parent.showMore")}
        </Button>
      )}
    </div>
  );
}

function TrainingRow({ training }: { training: ParentTraining }) {
  const { t, formatDate } = useT();
  const details = [training.location, training.coachName, training.isGroup ? t("parent.trainings.group") : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={rowClass}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 break-words text-sm font-medium text-foreground">{training.title}</p>
        {training.status === "cancelled" ? (
          <span className="text-xs font-medium text-muted-foreground">{t("parent.trainings.cancelled")}</span>
        ) : training.attendance ? (
          <span className="text-xs font-medium text-muted-foreground">
            {t(`parent.trainings.attendance.${training.attendance}`)}
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{formatDate(new Date(training.startDate), DAY_TIME)}</p>
      {details && <p className="text-xs text-muted-foreground">{details}</p>}
      {training.goal && <p className="mt-1 text-xs text-foreground">{training.goal}</p>}
    </div>
  );
}

function Week({ childId }: { childId: string }) {
  const { t, formatDate } = useT();
  const { data: events, isLoading, error, refetch } = useCalendarEvents();
  const week = inNextWeek((events ?? []).filter((e) => e.playerId === childId));
  return (
    <DashboardCard title={t("parent.week.title")} icon={<Calendar className="h-4 w-4" />}>
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} message={t("parent.week.error")} onRetry={() => void refetch()} className="py-6" />
      ) : (
        <Rows
          items={week}
          empty={t("parent.week.empty")}
          render={(e) => (
            <div key={e.id} className={rowClass}>
              <p className="break-words text-sm font-medium text-foreground">{e.title}</p>
              <p className="text-xs text-muted-foreground">
                {formatDate(new Date(e.startDate), DAY_TIME)}
                {e.location ? ` · ${e.location}` : ""}
              </p>
            </div>
          )}
        />
      )}
    </DashboardCard>
  );
}

function Trainings({ childId }: { childId: string }) {
  const { t } = useT();
  const { data, isLoading, error, refetch } = useChildTrainings(childId);
  const { upcoming, past } = splitByTime(data ?? []);
  return (
    <DashboardCard title={t("parent.trainings.title")} icon={<Dumbbell className="h-4 w-4" />}>
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} message={t("parent.trainings.error")} onRetry={() => void refetch()} className="py-6" />
      ) : (
        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("parent.trainings.upcoming")}
            </h3>
            <Rows
              items={upcoming}
              empty={t("parent.trainings.noUpcoming")}
              render={(x) => <TrainingRow key={x.id} training={x} />}
            />
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("parent.trainings.past")}
            </h3>
            <Rows items={past} empty={t("parent.trainings.noPast")} render={(x) => <TrainingRow key={x.id} training={x} />} />
          </div>
        </div>
      )}
    </DashboardCard>
  );
}

function Matches({ child }: { child: LinkedChild }) {
  const { t, formatDate } = useT();
  const { data, isLoading, error, refetch } = useMatches(child.id);
  return (
    <DashboardCard title={t("parent.matches.title")} icon={<Swords className="h-4 w-4" />}>
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} message={t("parent.matches.error")} onRetry={() => void refetch()} className="py-6" />
      ) : (
        <div className="space-y-6">
          <Rows
            items={data ?? []}
            empty={t("parent.matches.empty")}
            render={(m) => (
              <div key={m.id} className={rowClass}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-medium text-foreground">
                    {m.opponentName ? t("parent.matches.versus", { name: m.opponentName }) : t("parent.matches.noOpponent")}
                  </p>
                  {m.result && (
                    <span className="text-xs font-semibold text-foreground">{t(`parent.matches.result.${m.result}`)}</span>
                  )}
                </div>
                <p className="text-sm tabular-nums text-foreground">
                  {m.scoreSets.map((s) => `${s.player}-${s.opponent}${s.tiebreak ? ` (${s.tiebreak})` : ""}`).join("  ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(new Date(m.date), DAY)} · {t(`matches.surface.${m.surface}`)}
                  {m.competition ? ` · ${m.competition}` : ""}
                </p>
              </div>
            )}
          />
          {(data?.length ?? 0) > 0 && (
            <PlayerMatchResults
              key={child.id}
              player={{ id: child.id, playerPublicId: child.publicId, firstName: child.firstName, lastName: child.lastName, connectedSince: "" }}
            />
          )}
        </div>
      )}
    </DashboardCard>
  );
}

function Tournaments({ childId }: { childId: string }) {
  const { t, formatDate } = useT();
  const { data, isLoading, error, refetch } = usePlayerTournaments();
  const { upcoming, past } = splitByTime(
    (data ?? [])
      .filter((pt) => pt.playerId === childId)
      .map((pt) => ({ ...pt, startDate: pt.tournament.startDate, endDate: pt.tournament.endDate })),
  );
  return (
    <DashboardCard title={t("parent.tournaments.title")} icon={<Trophy className="h-4 w-4" />}>
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} message={t("parent.tournaments.error")} onRetry={() => void refetch()} className="py-6" />
      ) : (
        <Rows
          items={[...upcoming, ...past]}
          empty={t("parent.tournaments.empty")}
          render={(pt) => (
            <div key={pt.id} className={`${rowClass} flex flex-wrap items-center justify-between gap-2`}>
              <div className="min-w-0">
                <p className="break-words text-sm font-medium text-foreground">{pt.tournament.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(new Date(pt.startDate), DAY)} · {pt.tournament.city}, {pt.tournament.country}
                </p>
              </div>
              <StatusBadge status={pt.status} />
            </div>
          )}
        />
      )}
    </DashboardCard>
  );
}

export function ChildSections({ child }: { child: LinkedChild }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Week childId={child.id} />
      <Trainings childId={child.id} />
      <Matches child={child} />
      <Tournaments childId={child.id} />
    </div>
  );
}
