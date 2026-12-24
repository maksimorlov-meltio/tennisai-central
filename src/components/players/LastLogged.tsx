// ============================================================
// "Last logged 3 days ago, 20 Dec · expense" — the line that tells a coach who
// to chase. States the fact and stops there: no threshold decides who is "late".
// ============================================================
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { CoachPlayer } from "@/types";

interface LastLoggedProps {
  /** The server's row for this player; undefined while loading or when it has none. */
  player: CoachPlayer | undefined;
  isLoading: boolean;
  isError: boolean;
  className?: string;
}

export function LastLogged({ player, isLoading, isError, className }: LastLoggedProps) {
  const { t, formatDate, formatRelativeTime } = useT();

  let text: string;
  if (player) {
    text = player.lastLogged
      ? t("coachFile.lastLogged.line", {
          when: formatRelativeTime(player.lastLogged.at),
          date: formatDate(player.lastLogged.at, { day: "numeric", month: "short", year: "numeric" }),
          what: t(`coachFile.lastLogged.kind.${player.lastLogged.kind}`),
        })
      : t("coachFile.lastLogged.never");
  } else if (isLoading) {
    text = t("coachFile.lastLogged.loading");
  } else if (isError) {
    text = t("coachFile.lastLogged.error");
  } else {
    // Not in the server's answer: nothing is known, so nothing is claimed.
    return null;
  }
  return <p className={cn("text-xs", player?.lastLogged ? "text-foreground" : "text-muted-foreground", className)}>{text}</p>;
}
