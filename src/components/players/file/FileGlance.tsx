// ============================================================
// The four answers a coach opens the file for, before any scrolling: how the
// last session felt, how the last match went, how old the strings are, what
// the season has cost. Each tile jumps to its section. A tile whose request
// failed says so; one with nothing behind it says that, never a zero.
// ============================================================
import { useT } from "@/lib/i18n";
import { useStringSetups, useTrainings } from "@/hooks/api/queries";
import { useMatches } from "@/hooks/api/matches";
import { usePlayerExpenses } from "@/hooks/api/coach";
import { formatMatchDate, formatScore, SHORT_MATCH_DATE } from "@/lib/stats/format";
import { feedbackBy, pastSessionsOf, stringAgeDays } from "@/lib/roster/playerFile";
import { currentSetupFor } from "@/components/equipment/RacketStringing";
import { RECENT_MATCHES } from "./sections";
import type { ConnectedPlayer } from "@/types";

interface TileProps {
  href: string;
  label: string;
  query: { isLoading: boolean; error: unknown };
  value: string | null;
  detail?: string;
  empty: string;
}

function Tile({ href, label, query, value, detail, empty }: TileProps) {
  const { t } = useT();
  const quiet = query.isLoading ? t("states.loading") : query.error ? t("coachFile.glance.unavailable") : value ? null : empty;
  return (
    <a
      href={href}
      className="min-w-0 border border-border bg-card px-3 py-2 transition-colors hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="block text-[11px] text-muted-foreground">{label}</span>
      {quiet ? (
        <span className="block text-sm text-muted-foreground">{quiet}</span>
      ) : (
        <>
          <span className="block break-words text-sm font-semibold text-foreground">{value}</span>
          {detail && <span className="block break-words text-xs text-muted-foreground">{detail}</span>}
        </>
      )}
    </a>
  );
}

export function FileGlance({ player, now }: { player: ConnectedPlayer; now: Date }) {
  const { t, formatDate, formatCurrency } = useT();
  const trainings = useTrainings();
  const matches = useMatches(player.id, RECENT_MATCHES);
  const setups = useStringSetups(player.id);
  const expenses = usePlayerExpenses(player.id);

  const session = pastSessionsOf(player.id, trainings.data ?? [], now)[0];
  const feedback = session ? feedbackBy(player.id, session) : null;
  const match = matches.data?.[0];
  // One set per frame: a restring recorded without retiring the old set leaves
  // two marked current, and the old one is not in the racket any more.
  const allSetups = setups.data ?? [];
  const ages = [...new Set(allSetups.map((s) => s.racketItemId))]
    .map((racketId) => currentSetupFor(allSetups, racketId))
    .map((s) => (s ? stringAgeDays(s, now) : null))
    .filter((d): d is number => d !== null);
  const oldest = ages.length ? Math.max(...ages) : null;
  const totals = expenses.data?.totals ?? [];

  return (
    <nav aria-label={t("coachFile.glance.label")} className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Tile
        href="#sessions"
        label={t("coachFile.glance.session")}
        query={trainings}
        value={session ? (feedback ? t(`training.feedback.feeling.${feedback.feeling}`) : t("coachFile.sessions.noFeedback", { name: player.firstName })) : null}
        detail={session && formatDate(session.startDate, SHORT_MATCH_DATE)}
        empty={t("coachFile.glance.noSession")}
      />
      <Tile
        href="#matches"
        label={t("coachFile.glance.match")}
        query={matches}
        value={match ? t(`matches.result.${match.result ?? "notRecorded"}`) : null}
        detail={match && `${formatScore(match.scoreSets)} · ${formatMatchDate(match.date, SHORT_MATCH_DATE)}`}
        empty={t("coachFile.glance.noMatch")}
      />
      <Tile
        href="#strings"
        label={t("coachFile.glance.strings")}
        query={setups}
        value={oldest === null ? null : oldest === 0 ? t("nextUp.today") : t("coachFile.days", { count: oldest })}
        empty={t("coachFile.glance.noStrings")}
      />
      <Tile
        href="#spending"
        label={expenses.data ? t("coachFile.glance.spending", { season: expenses.data.season.label }) : t("coachFile.spending.title")}
        query={expenses}
        value={totals.length ? totals.map((b) => formatCurrency(b.total, b.currency)).join(" · ") : null}
        empty={t("coachFile.glance.noSpending")}
      />
    </nav>
  );
}
