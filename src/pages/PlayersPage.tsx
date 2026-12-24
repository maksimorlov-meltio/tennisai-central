import { useConnections } from "@/store/ConnectionStore";
import { useT } from "@/lib/i18n";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { EmptyState, StatusBadge } from "@/components/ui/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowRight, Users, Search, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PlayerStatsDrawer } from "@/components/players/PlayerStatsDrawer";
import { PlayerEquipmentDrawer } from "@/components/equipment/PlayerEquipmentDrawer";
import { IdentityTrigger, PlayerActionsMenu, STRETCH_TARGET_CARD } from "@/components/coach/EntityActionsMenu";
import { cn } from "@/lib/utils";
import { PlayerTeamChips } from "@/components/coach/PlayerTeamChips";
import { PlayerNextUp } from "@/components/coach/NextUpLines";
import { useTeams } from "@/hooks/api/queries";
import { useCoachPlayers } from "@/hooks/api/coach";
import { LastLogged } from "@/components/players/LastLogged";
import { playerFileHref } from "@/components/coach/entityLinks";
import { mergeRoster } from "@/lib/roster/playerFile";
import type { ConnectedPlayer } from "@/types";

export default function PlayersPage() {
  const { t, formatDate } = useT();
  const { connectedPlayers: connections } = useConnections();
  // Connections alone miss a player an academy assigned to this coach; the
  // server's roster has both. If it fails, the page still works from the
  // connections and each card says it could not load the last-logged line.
  const roster = useCoachPlayers();
  const connectedPlayers = useMemo(() => mergeRoster(connections, roster.data), [connections, roster.data]);
  // Team chips are derived from the teams the coach already has; no extra call per player.
  const { data: teams = [] } = useTeams();
  const [search, setSearch] = useState("");
  const [statsPlayer, setStatsPlayer] = useState<ConnectedPlayer | null>(null);
  const [equipmentPlayer, setEquipmentPlayer] = useState<ConnectedPlayer | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Deep link: /players?player=<id> opens that player's stats drawer. The coach
  // dashboard's "View" links point here.
  const requestedPlayerId = searchParams.get("player");
  useEffect(() => {
    if (!requestedPlayerId) return;
    const match = connectedPlayers.find((p) => p.id === requestedPlayerId);
    if (match) setStatsPlayer(match);
  }, [requestedPlayerId, connectedPlayers]);

  /** Closing also drops the deep-link param, so a reload doesn't reopen it. */
  const closeStats = () => {
    setStatsPlayer(null);
    if (searchParams.has("player")) {
      const next = new URLSearchParams(searchParams);
      next.delete("player");
      setSearchParams(next, { replace: true });
    }
  };

  const filtered = connectedPlayers.filter((p) =>
    !search || `${p.firstName} ${p.lastName}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("players.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("players.subtitle")}</p>
        </div>
        <Button className="gap-2 self-start" asChild>
          <Link to="/connections"><UserPlus className="h-4 w-4" /> {t("players.connect")}</Link>
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label={t("a11y.search.players")} placeholder={t("players.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      {filtered.length === 0 ? (
        connectedPlayers.length === 0 ? (
          // First run: no roster at all. The one next step is a connection.
          <EmptyState
            icon={<Users className="h-6 w-6 text-muted-foreground" />}
            title={t("empty.players.title")}
            description={t("empty.players.description")}
            action={
              <Button asChild className="gap-1.5">
                <Link to="/connections"><UserPlus className="h-4 w-4" /> {t("empty.players.action")}</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState icon={<Users className="h-6 w-6 text-muted-foreground" />} title={t("empty.players.filtered.title")} description={t("empty.players.filtered.description")} />
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((player) => (
            <DashboardCard
              key={player.id}
              // THE WHOLE CARD IS THE TARGET, not just the name. A coach
              // reading a roster aims at a person, and the person on this page
              // is the card; a 200px-wide name inside a 400px-wide card is a
              // smaller target than it looks like.
              //
              // STRETCH_TARGET_CARD carries everything that makes that work
              // (and everything that would break if a class went missing) —
              // read it there rather than re-deriving it here. The hover tint
              // matches the team cards on /teams so the two roster pages
              // behave and look the same.
              className={cn(STRETCH_TARGET_CARD, "transition-colors hover:border-primary/20 hover:bg-accent/20")}
              title={
                // Tapping anywhere on the card opens the same menu as "Actions".
                <PlayerActionsMenu
                  player={player}
                  onViewStats={setStatsPlayer}
                  onViewEquipment={setEquipmentPlayer}
                  trigger={
                    // No `-m-1 p-1` under `stretch`: that pair existed to give
                    // the name a slightly larger hit area and a tint that
                    // cleared the text. Both now belong to the card.
                    <IdentityTrigger stretch name={`${player.firstName} ${player.lastName}`}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-base font-bold text-primary">
                        {player.firstName[0]}{player.lastName[0]}
                      </span>
                      <span className="text-sm font-semibold text-foreground">{player.firstName} {player.lastName}</span>
                    </IdentityTrigger>
                  }
                />
              }
            >
              <div className="min-w-0 space-y-1.5">
                <p className="font-mono text-xs text-muted-foreground">{player.playerPublicId}</p>
                {player.connectedSince && (
                  <p className="text-xs text-muted-foreground">{t("players.connectedSince", { date: formatDate(new Date(player.connectedSince)) })}</p>
                )}
                {/* Who to chase. Real records only — see server/src/coach. */}
                <LastLogged player={roster.data?.find((p) => p.id === player.id)} isLoading={roster.isLoading} isError={!!roster.error} />
                <PlayerTeamChips teams={teams} playerId={player.id} />
                {/* What this player has coming up, so the whole roster reads at a glance. */}
                <PlayerNextUp playerId={player.id} className="pt-1" />
              </div>
              {/*
                Everything a coach can do with one player sits behind one menu.
                The file, Schedule and Calendar leave for pages about this
                player; Stats and Equipment open drawers over this page.
              */}
              <div className="mt-3 flex items-center gap-2">
                <StatusBadge status="active" />
                <Button size="sm" variant="ghost" className="ml-auto gap-1 text-xs coarse:min-h-11" asChild>
                  <Link to={playerFileHref(player.id)} aria-label={t("coachFile.openFor", { name: `${player.firstName} ${player.lastName}` })}>
                    {t("coachFile.open")} <ArrowRight className="h-3 w-3" />
                  </Link>
                </Button>
                <PlayerActionsMenu
                  player={player}
                  // `relative z-10` keeps this button above the card-wide
                  // overlay. Without it the press lands on the overlay and
                  // opens the identity trigger’s copy of the menu instead —
                  // the same items, but anchored to the name rather than to
                  // the button that was pressed.
                  className="relative z-10"
                  onViewStats={setStatsPlayer}
                  onViewEquipment={setEquipmentPlayer}
                />
              </div>
            </DashboardCard>
          ))}
        </div>
      )}

      <PlayerStatsDrawer player={statsPlayer} open={!!statsPlayer} onOpenChange={(o) => { if (!o) closeStats(); }} />
      <PlayerEquipmentDrawer player={equipmentPlayer} open={!!equipmentPlayer} onOpenChange={(o) => { if (!o) setEquipmentPlayer(null); }} />
    </div>
  );
}
