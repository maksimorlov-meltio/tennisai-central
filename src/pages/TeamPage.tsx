// ============================================================
// /teams/:teamId — one group: who is in it, who has gone quiet, what they did.
//
// Built from docs/coach/brief.md (PROVISIONAL), rows 1, 2, 3 and 7. Which teams
// exist and who is in them comes from the teams list, which the server already
// narrows to this coach and to players still linked to him; the numbers are a
// second request that can fail without taking the list of names with it.
// ============================================================
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, ListChecks, Pencil, UserPlus, Users } from "lucide-react";
import { AddPlayersDialog } from "@/components/coach/team/AddPlayersDialog";
import { TeamMembers } from "@/components/coach/team/TeamMembers";
import { TeamNameDialog } from "@/components/coach/team/TeamNameDialog";
import { TeamGlance, TeamProgress } from "@/components/coach/team/TeamNumbers";
import { teamCalendarHref, teamScheduleHref } from "@/components/coach/entityLinks";
import { TeamNextUp } from "@/components/coach/NextUpLines";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/shared";
import { useTeamOverview, useTeams, useUpdateTeam } from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";

export default function TeamPage() {
  const { t } = useT();
  const { teamId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const teams = useTeams();
  const team = teams.data?.find((x) => x.id === teamId);
  // Not asked for a team that is not in this coach's own list.
  const overview = useTeamOverview(team && team.players.length > 0 ? team.id : undefined);
  const rename = useUpdateTeam();
  const [renaming, setRenaming] = useState(false);
  const now = useMemo(() => new Date(), []);

  // ?add=1 is how a team just created opens straight on picking its players.
  const adding = params.has("add");
  const setAdding = (open: boolean) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (open) next.set("add", "1");
      else next.delete("add");
      return next;
    }, { replace: true });

  if (!team) {
    if (teams.error) return <ErrorState error={teams.error} message={t("states.load.teams")} onRetry={() => void teams.refetch()} />;
    // A team created a second ago is not in the cached list yet.
    if (teams.isLoading || teams.isFetching) return <PageSkeleton variant="page" />;
    return (
      <EmptyState
        icon={<Users className="h-6 w-6 text-muted-foreground" />}
        title={t("coachTeam.notFound.title")}
        description={t("coachTeam.notFound.description")}
        action={<Button asChild><Link to="/teams">{t("a11y.teams.back")}</Link></Button>}
      />
    );
  }

  return (
    <div key={team.id} className="space-y-4">
      <div>
        <Link to="/teams" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground coarse:min-h-11">
          <ArrowLeft className="h-3 w-3" /> {t("a11y.teams.back")}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1">
            <h1 className="min-w-0 break-words text-2xl font-bold text-foreground">{team.name}</h1>
            <Button variant="ghost" size="icon" aria-label={t("a11y.teams.rename", { name: team.name })} className="h-8 w-8 shrink-0 coarse:h-11 coarse:w-11" onClick={() => setRenaming(true)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className="gap-1.5 coarse:min-h-11" onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" /> {t("coachTeam.add.open")}</Button>
            <Button variant="outline" className="gap-1.5 coarse:min-h-11" asChild><Link to={teamScheduleHref(team.id)}><ListChecks className="h-4 w-4" /> {t("players.menu.schedule")}</Link></Button>
            <Button variant="outline" className="gap-1.5 coarse:min-h-11" asChild><Link to={teamCalendarHref(team.id)}><CalendarDays className="h-4 w-4" /> {t("players.menu.calendar")}</Link></Button>
          </div>
        </div>
      </div>

      {team.players.length > 0 &&
        (overview.data ? (
          <TeamGlance overview={overview.data} now={now} />
        ) : overview.error ? (
          <ErrorState className="border border-border py-4" error={overview.error} message={t("coachTeam.loadError")} onRetry={() => void overview.refetch()} />
        ) : (
          <LoadingState className="py-0" rows={2} />
        ))}

      <TeamMembers team={team} members={overview.data?.members} isLoading={overview.isLoading} isError={!!overview.error} onAdd={() => setAdding(true)} />
      {overview.data && <TeamProgress overview={overview.data} />}
      {team.players.length > 0 && <TeamNextUp team={team} />}

      <AddPlayersDialog team={team} teams={teams.data ?? []} open={adding} onOpenChange={setAdding} />
      {renaming && (
        <TeamNameDialog
          open
          onOpenChange={setRenaming}
          title={t("teams.renameTitle")}
          description={t("teams.renameDescription")}
          initialName={team.name}
          onSubmit={(name) => rename.mutate({ id: team.id, data: { name } })}
          loading={rename.isPending}
        />
      )}
    </div>
  );
}
