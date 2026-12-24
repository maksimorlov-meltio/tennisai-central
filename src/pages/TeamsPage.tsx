// The coach's teams. One team has its own page: see TeamPage.
import { useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Pencil, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { IdentityTrigger, STRETCH_TARGET_CARD, TeamActionsMenu } from "@/components/coach/EntityActionsMenu";
import { teamManageHref } from "@/components/coach/entityLinks";
import { TeamNextUp } from "@/components/coach/NextUpLines";
import { TeamNameDialog } from "@/components/coach/team/TeamNameDialog";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/responsive-dialog";
import { EmptyState, ErrorState } from "@/components/ui/shared";
import { useCoachPlayers } from "@/hooks/api/coach";
import { useCreateTeam, useDeleteTeam, useTeams, useUpdateTeam } from "@/hooks/api/queries";
import { interleave, slot, useT } from "@/lib/i18n";
import { mergeRoster } from "@/lib/roster/playerFile";
import { cn } from "@/lib/utils";
import { useConnections } from "@/store/ConnectionStore";
import type { ConnectedPlayer, Team } from "@/types";

const MONTH_YEAR: Intl.DateTimeFormatOptions = { year: "numeric", month: "short" };

function PlayerAvatar({ player }: { player: ConnectedPlayer }) {
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary text-xs">
      {player.firstName[0]}{player.lastName[0]}
    </div>
  );
}

function TeamCard({ team, onSelect, onRename, onDelete }: {
  team: Team; onSelect: () => void; onRename: () => void; onDelete: () => void;
}) {
  const { t, formatDate } = useT();
  return (
    // The whole card is the target, exactly as on the Players page — see
    // STRETCH_TARGET_CARD. Every control this card owns carries `relative
    // z-10` below, because that constant lifts links and nothing else.
    <div className={cn("group flex flex-col gap-4 rounded-xl border border-border bg-card p-5 transition-all hover:border-primary/20 hover:bg-accent/20", STRETCH_TARGET_CARD)}>
      <div className="flex items-start justify-between">
        {/* Tapping anywhere on the card opens the same menu as the "…" button. */}
        <TeamActionsMenu
          team={team}
          onManage={onSelect}
          trigger={
            <IdentityTrigger stretch name={team.name}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Users className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block font-semibold text-foreground">{team.name}</span>
                <span className="block text-xs text-muted-foreground">{t("teams.metaLine", { players: t("teams.playerCount", { count: team.players.length }), created: t("teams.createdOn", { date: formatDate(new Date(team.createdAt), MONTH_YEAR) }) })}</span>
              </span>
            </IdentityTrigger>
          }
        />
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 coarse:opacity-100">
            <Button size="icon" variant="ghost" aria-label={t("a11y.teams.rename", { name: team.name })} className="relative z-10 h-8 w-8 coarse:h-11 coarse:w-11" onClick={(e) => { e.stopPropagation(); onRename(); }}><Pencil className="h-3.5 w-3.5" /></Button>
            <Button size="icon" variant="ghost" aria-label={t("a11y.teams.delete", { name: team.name })} className="relative z-10 h-8 w-8 text-destructive hover:text-destructive coarse:h-11 coarse:w-11" onClick={(e) => { e.stopPropagation(); onDelete(); }}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
          <TeamActionsMenu team={team} onManage={onSelect} compact className="relative z-10" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex -space-x-2">{team.players.slice(0, 5).map((p) => (<PlayerAvatar key={p.id} player={p} />))}</div>
        {team.players.length > 5 && <span className="text-xs text-muted-foreground">{t("teams.morePlayers", { count: team.players.length - 5 })}</span>}
        {team.players.length === 0 && <span className="text-xs text-muted-foreground">{t("teams.noPlayersYet")}</span>}
      </div>
      {/* What the squad has coming up: whoever's tournament is soonest, and the squad's own next session. */}
      <TeamNextUp team={team} />
      <Button variant="outline" className="relative z-10 w-full gap-1.5 coarse:min-h-11" onClick={onSelect}>{t("coachTeam.open")}<ArrowLeft className="h-3.5 w-3.5 rotate-180" /></Button>
    </div>
  );
}

function DeleteTeamDialog({ open, onOpenChange, teamName, onConfirm, loading }: {
  open: boolean; onOpenChange: (open: boolean) => void; teamName: string; onConfirm: () => void; loading?: boolean;
}) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("teams.deleteTitle")}</DialogTitle>
          <DialogDescription>
            {interleave(t("teams.deleteBody", { name: slot(0) }), [
              <span key="name" className="font-semibold text-foreground">{teamName}</span>,
            ])}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button variant="destructive" disabled={loading} onClick={() => { onConfirm(); onOpenChange(false); }}><Trash2 className="mr-1.5 h-4 w-4" /> {loading ? t("teams.deleting") : t("teams.deleteConfirm")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function TeamsPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const coachId = user?.id ?? "";
  const { connectedPlayers: connections } = useConnections();
  const roster = useCoachPlayers();
  const connectedPlayers = useMemo(() => mergeRoster(connections, roster.data), [connections, roster.data]);

  const { data: allTeams = [], isLoading, error, refetch } = useTeams();
  const teams = useMemo(() => allTeams.filter((t) => t.coachId === coachId), [allTeams, coachId]);

  const createMut = useCreateTeam();
  const updateMut = useUpdateTeam();
  const deleteMut = useDeleteTeam();

  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<Team | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  const teamless = useMemo(() => {
    const placed = new Set(teams.flatMap((team) => team.players.map((p) => p.id)));
    return connectedPlayers.filter((p) => !placed.has(p.id));
  }, [teams, connectedPlayers]);

  // Links shared before a team had its own address.
  const requestedTeamId = searchParams.get("team");
  if (requestedTeamId) return <Navigate to={teamManageHref(requestedTeamId)} replace />;

  if (isLoading) return <PageSkeleton variant="cards" />;
  if (error) return <ErrorState error={error} message={t("states.load.teams")} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-bold text-foreground">{t("teams.title")}</h1><p className="text-sm text-muted-foreground">{t("teams.subtitle")}</p></div>
        <Button className="gap-2 self-start" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> {t("teams.create")}</Button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Users className="h-4 w-4" /></div><div><div className="text-xl font-bold text-foreground">{teams.length}</div><div className="text-xs text-muted-foreground">{t("teams.statTeams")}</div></div></div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><UserPlus className="h-4 w-4" /></div><div><div className="text-xl font-bold text-foreground">{connectedPlayers.length}</div><div className="text-xs text-muted-foreground">{t("teams.statConnected")}</div></div></div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Users className="h-4 w-4" /></div><div><div className="text-xl font-bold text-foreground">{new Set(teams.flatMap((t) => t.players.map((p) => p.id))).size}</div><div className="text-xs text-muted-foreground">{t("teams.statInTeams")}</div></div></div>
      </div>

      {teams.length > 0 && teamless.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("coachTeam.teamless", { count: teamless.length, names: teamless.map((p) => `${p.firstName} ${p.lastName}`.trim()).join(", ") })}
        </p>
      )}

      {teams.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6 text-muted-foreground" />}
          title={t("empty.teams.title")}
          description={t("empty.teams.description")}
          action={<Button onClick={() => setCreateOpen(true)} className="gap-1.5"><Plus className="h-4 w-4" /> {t("empty.teams.action")}</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team) => (<TeamCard key={team.id} team={team} onSelect={() => navigate(teamManageHref(team.id))} onRename={() => setRenameTarget(team)} onDelete={() => setDeleteTarget(team)} />))}
          <button onClick={() => setCreateOpen(true)} className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border p-8 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"><Plus className="h-8 w-8" /><span className="text-sm font-medium">{t("teams.createNew")}</span></button>
        </div>
      )}

      <TeamNameDialog open={createOpen} onOpenChange={setCreateOpen} title={t("teams.createTitle")} description={t("teams.createDescription")} initialName="" onSubmit={(name) => createMut.mutate({ name, coachId }, {
        // A team with nobody in it is half a team: go straight to picking players.
        onSuccess: ({ data }) => navigate(`${teamManageHref(data.id)}?add=1`),
      })} loading={createMut.isPending} />
      {renameTarget && <TeamNameDialog open={!!renameTarget} onOpenChange={(v) => !v && setRenameTarget(null)} title={t("teams.renameTitle")} description={t("teams.renameDescription")} initialName={renameTarget.name} onSubmit={(name) => { updateMut.mutate({ id: renameTarget.id, data: { name } }); setRenameTarget(null); }} loading={updateMut.isPending} />}
      {deleteTarget && <DeleteTeamDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)} teamName={deleteTarget.name} onConfirm={() => { deleteMut.mutate(deleteTarget.id); setDeleteTarget(null); }} loading={deleteMut.isPending} />}
    </div>
  );
}
