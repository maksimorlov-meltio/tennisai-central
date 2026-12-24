// ============================================================
// /players/:playerId — everything one coach may read about one player.
//
// Built from docs/coach/brief.md (PROVISIONAL), rows 1–4, 6 and 7. Row 5,
// trips, has no record to read yet, so it is not here.
//
// The four tiles at the top answer the common questions without scrolling;
// the sections below hold the detail. The server decides access on every
// request — this page only refuses early for an id that is nobody the coach
// is linked to, before asking for any of their data.
// ============================================================
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/shared";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PlayerActionsMenu } from "@/components/coach/EntityActionsMenu";
import { LastLogged } from "@/components/players/LastLogged";
import { FileGlance } from "@/components/players/file/FileGlance";
import { BagSection, MatchesSection, SessionsSection, SpendingSection, StringsSection } from "@/components/players/file/sections";
import { ProgressSection } from "@/components/players/file/ProgressSection";
import { BriefingSection } from "@/components/focus/BriefingSection";
import { StatsTrend } from "@/components/stats";
import { PlayerMatchResults } from "@/components/matches/PlayerMatchResults";
import { useCoachPlayers } from "@/hooks/api/coach";
import { mergeRoster } from "@/lib/roster/playerFile";
import { useConnections } from "@/store/ConnectionStore";
import { useT } from "@/lib/i18n";

export default function PlayerFilePage() {
  const { t } = useT();
  const { playerId = "" } = useParams();
  const { connectedPlayers } = useConnections();
  const roster = useCoachPlayers();
  // Either source is enough to open the page: if the roster request fails, a
  // connected player's file still loads, minus the last-logged line.
  const player = useMemo(
    () => mergeRoster(connectedPlayers, roster.data).find((p) => p.id === playerId),
    [connectedPlayers, roster.data, playerId],
  );
  const now = useMemo(() => new Date(), []);

  if (!player) {
    if (roster.isLoading) return <PageSkeleton variant="page" />;
    if (roster.error) return <ErrorState error={roster.error} message={t("coachFile.loadError.player")} onRetry={() => void roster.refetch()} />;
    return (
      <EmptyState
        icon={<Users className="h-6 w-6 text-muted-foreground" />}
        title={t("coachFile.notLinked.title")}
        description={t("coachFile.notLinked.description")}
        action={<Button asChild><Link to="/players">{t("coachFile.back")}</Link></Button>}
      />
    );
  }

  return (
    // Keyed by player: switching files must never show one player's opened
    // match or expanded list under another's name.
    <div key={player.id} className="space-y-4">
      <div>
        <Link to="/players" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground coarse:min-h-11">
          <ArrowLeft className="h-3 w-3" /> {t("coachFile.back")}
        </Link>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold text-foreground">{player.firstName} {player.lastName}</h1>
            <LastLogged player={roster.data?.find((p) => p.id === player.id)} isLoading={roster.isLoading} isError={!!roster.error} />
          </div>
          <PlayerActionsMenu player={player} />
        </div>
      </div>

      <FileGlance player={player} now={now} />

      <BriefingSection playerId={player.id} playerName={player.firstName} />

      <ProgressSection player={player} now={now} />
      {/* Stats over time, the same component the player sees on their own
          Stats page. The server decides whether this coach may read it. */}
      <StatsTrend playerId={player.id} />

      {/* The record in plain counts, from the first match. */}
      <PlayerMatchResults key={player.id} player={player} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SessionsSection player={player} now={now} />
        <MatchesSection player={player} />
        <StringsSection player={player} now={now} />
        <BagSection player={player} />
        <SpendingSection player={player} />
      </div>
    </div>
  );
}
