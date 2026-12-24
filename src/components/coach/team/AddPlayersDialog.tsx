// ============================================================
// Pick several of the coach's own players and add them in one go. Every row
// says which teams that player is already in; a player already in this team is
// shown, ticked and locked, so nobody has to wonder where they went.
// ============================================================
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/responsive-dialog";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/ui/shared";
import { useCoachPlayers } from "@/hooks/api/coach";
import { useAddTeamMembers } from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";
import { mergeRoster } from "@/lib/roster/playerFile";
import { useConnections } from "@/store/ConnectionStore";
import type { Team } from "@/types";

/** The server's limit for one request. */
const MAX_AT_ONCE = 50;

interface AddPlayersDialogProps {
  team: Team;
  /** All of the coach's teams: where else each player already is. */
  teams: readonly Team[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddPlayersDialog({ open, onOpenChange, ...rest }: AddPlayersDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {/* Mounted per opening, so a cancelled selection does not come back. */}
        {open && <Picker {...rest} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function Picker({ team, teams, onDone }: Pick<AddPlayersDialogProps, "team" | "teams"> & { onDone: () => void }) {
  const { t } = useT();
  const { connectedPlayers } = useConnections();
  const roster = useCoachPlayers();
  const add = useAddTeamMembers();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  const inTeam = new Set(team.players.map((p) => p.id));
  const players = useMemo(
    () =>
      mergeRoster(connectedPlayers, roster.data)
        .map((player) => ({
          player,
          name: `${player.firstName} ${player.lastName}`.trim(),
          teamNames: teams.filter((x) => x.players.some((p) => p.id === player.id)).map((x) => x.name),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [connectedPlayers, roster.data, teams],
  );
  const shown = players.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  // Only people still on offer: a refetch may have moved one into the team.
  const chosen = players.filter((p) => picked.has(p.player.id) && !inTeam.has(p.player.id)).map((p) => p.player);

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("coachTeam.add.title", { team: team.name })}</DialogTitle>
        <DialogDescription>{t("coachTeam.add.description")}</DialogDescription>
      </DialogHeader>

      {players.length === 0 ? (
        roster.isLoading ? (
          <LoadingState className="py-0" />
        ) : roster.error ? (
          <ErrorState className="py-4" error={roster.error} message={t("coachTeam.add.loadError")} onRetry={() => void roster.refetch()} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("teams.noConnected")}{" "}
            <Link to="/connections" className="text-primary underline underline-offset-4">{t("players.connect")}</Link>
          </p>
        )
      ) : (
        <>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input aria-label={t("a11y.search.players")} placeholder={t("players.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          {shown.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">{t("teams.noMatch")}</p>
          ) : (
            <ul className="max-h-[45vh] divide-y divide-border overflow-y-auto border-y border-border">
              {shown.map(({ player, name, teamNames }) => {
                const already = inTeam.has(player.id);
                const where = already
                  ? t("coachTeam.add.already")
                  : teamNames.length
                    ? t("coachTeam.add.inTeams", { teams: teamNames.join(", ") })
                    : t("teams.noTeam");
                return (
                  <li key={player.id}>
                    <label className={`flex min-h-11 items-center gap-3 px-1 py-2 ${already ? "opacity-60" : "cursor-pointer hover:bg-accent/30"}`}>
                      <Checkbox
                        checked={already || picked.has(player.id)}
                        disabled={already || add.isPending}
                        onCheckedChange={(on) => toggle(player.id, on === true)}
                      />
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-medium text-foreground">{name}</span>{" "}
                        <span className="block break-words text-xs text-muted-foreground">{where}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <DialogFooter>
        <Button variant="outline" className="coarse:min-h-11" onClick={onDone}>{t("common.cancel")}</Button>
        <Button
          className="coarse:min-h-11"
          disabled={chosen.length === 0 || chosen.length > MAX_AT_ONCE || add.isPending}
          onClick={() => add.mutate({ teamId: team.id, players: chosen }, { onSuccess: onDone })}
        >
          {add.isPending ? t("teams.saving") : chosen.length === 0 ? t("coachTeam.add.open") : t("coachTeam.add.submit", { count: chosen.length })}
        </Button>
      </DialogFooter>
    </>
  );
}
