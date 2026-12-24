// ============================================================
// One player's match record, for the coach and the parent.
//
// The same record block as the player's own Stats page, then who they played
// (not for a parent, who gets counts only here), surfaces and rackets.
//
// Every number comes from GET /api/matches/stats, computed server-side, and is
// rendered through the same helpers and components as the player's own Stats
// page (`src/components/stats/`). Nothing is recomputed here: a coach and a
// player looking at the same matches must read the same figures, and a second
// implementation of the arithmetic is how that stops being true.
// ============================================================

import { Swords, Target, Users, Zap } from "lucide-react";
import { OpponentRecordList, RacquetSplitList, RecordBlock, SurfaceSplitList } from "@/components/stats";
import { useMatchStats } from "@/hooks/api/matches";
import { useT } from "@/lib/i18n";
import type { ConnectedPlayer } from "@/types";

/** The recent-form window. Five results is what fits on one line in a drawer. */
const RECENT_FORM = 5;

function SubHeading({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {icon}
      {children}
    </h4>
  );
}

export function PlayerMatchResults({ player }: { player: ConnectedPlayer }) {
  const { t } = useT();
  // What actually stops one player's figures appearing under another's name is
  // the `key={player.id}` on this component in PlayerStatsDrawer: a remount has
  // no previous query for `useMatchStats`'s `keepPreviousData` to carry over,
  // so the switch shows the loading line rather than stale numbers.
  //
  // `isPlaceholderData` is the belt to that braces. It costs one condition and
  // it is what would hold if that key were ever dropped — which is exactly the
  // kind of change whose consequence is invisible without it.
  const { data: stats, isLoading, isPlaceholderData, error } = useMatchStats(player.id, RECENT_FORM);

  return (
    <div className="space-y-4">
      <SubHeading icon={<Swords className="h-3 w-3" />}>{t("nextUp.matches.title")}</SubHeading>

      {isLoading || isPlaceholderData ? (
        <p className="text-sm text-muted-foreground">{t("states.loading")}</p>
      ) : error ? (
        <p className="text-sm text-destructive">{t("states.load.stats")}</p>
      ) : !stats || stats.matchesPlayed === 0 ? (
        // Honest zero: no chips, no 0% win rate, no empty surface bars.
        <p className="text-sm text-muted-foreground">{t("nextUp.matches.empty")}</p>
      ) : (
        <div className="space-y-4">
          <RecordBlock stats={stats} />

          {stats.record.opponents.length > 0 && (
            <div>
              <SubHeading icon={<Users className="h-3 w-3" />}>{t("statsRecord.opponents")}</SubHeading>
              <OpponentRecordList opponents={stats.record.opponents} />
            </div>
          )}

          <div>
            <SubHeading icon={<Target className="h-3 w-3" />}>{t("stats.cards.bySurface")}</SubHeading>
            <SurfaceSplitList splits={stats.surfaces} minResults={stats.minimum.results} />
          </div>

          {/* Only when there is something to say: a coach's drawer is short. */}
          {stats.racquets.length > 0 && (
            <div>
              <SubHeading icon={<Zap className="h-3 w-3" />}>{t("stats.cards.byRacquet")}</SubHeading>
              <RacquetSplitList splits={stats.racquets} untagged={stats.matchesWithoutRacquet} minimum={stats.minimum} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
