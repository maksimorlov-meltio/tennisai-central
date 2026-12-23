// ============================================================
// Change over time on the player file: this 28 days beside the 28 before, from
// the sessions, the player's own feedback and the match list. Match statistics
// over time are not computed here; see the slot in PlayerFilePage.
// ============================================================
import { TrendingUp } from "lucide-react";
import { PeriodComparison, useCountText } from "@/components/coach/PeriodComparison";
import { useMatches } from "@/hooks/api/matches";
import { useTrainings } from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";
import { MIN_ANSWERS, playerProgress, type PlayerPeriod } from "@/lib/roster/progress";
import type { ConnectedPlayer } from "@/types";
import { FileSection } from "./FileSection";

const isEmpty = (p: PlayerPeriod) => p.sessions === 0 && p.matches.played === 0;

export function ProgressSection({ player, now }: { player: ConnectedPlayer; now: Date }) {
  const { t, formatDecimal } = useT();
  const text = useCountText();
  const trainings = useTrainings();
  const matches = useMatches(player.id);
  const { current, previous } = playerProgress(player.id, trainings.data ?? [], matches.data ?? [], now);
  const row = (label: string, of: (p: PlayerPeriod) => string | null) => ({ label, current: of(current), previous: of(previous) });

  return (
    <FileSection
      id="progress"
      title={t("coachTeam.player.title")}
      description={t("coachTeam.player.description")}
      icon={<TrendingUp className="h-4 w-4" />}
      isLoading={trainings.isLoading || matches.isLoading}
      error={trainings.error ?? matches.error}
      errorMessage={trainings.error ? t("coachFile.loadError.sessions") : t("coachFile.loadError.matches")}
      onRetry={() => { void trainings.refetch(); void matches.refetch(); }}
      empty={isEmpty(current) && isEmpty(previous) ? t("coachTeam.player.empty", { name: player.firstName }) : null}
    >
      <PeriodComparison
        caption={t("coachTeam.player.title")}
        nothingBefore={isEmpty(previous) ? t("coachTeam.compare.nothingBefore") : null}
        rows={[
          row(t("coachTeam.members.sessions"), (p) => text.sessions(p.sessions)),
          row(t("coachTeam.members.attendance"), (p) => text.attendance(p, p.marked)),
          row(t("coachTeam.player.feeling"), (p) => (p.answers >= MIN_ANSWERS ? t("coachTeam.player.goodOrGreat", { good: p.goodOrGreat, answers: p.answers }) : null)),
          row(t("coachTeam.player.energy"), (p) => (p.energy === null ? null : t("coachTeam.player.energyMean", { mean: formatDecimal(p.energy, 1), answers: p.answers }))),
          row(t("coachTeam.members.matches"), (p) => text.matches(p.matches)),
        ]}
      />
    </FileSection>
  );
}
