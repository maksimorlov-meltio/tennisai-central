// The group as a whole: four answers at the top, and this month beside last.
import { TrendingUp } from "lucide-react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { PeriodComparison, useCountText } from "@/components/coach/PeriodComparison";
import { useT } from "@/lib/i18n";
import { quietMembers } from "@/lib/roster/progress";
import type { TeamOverview, TeamPeriod } from "@/types";

export function TeamGlance({ overview, now }: { overview: TeamOverview; now: Date }) {
  const { t } = useT();
  const text = useCountText();
  const { current, members } = overview;
  const quiet = quietMembers(members, now);

  const tiles = [
    { label: t("coachTeam.glance.sessions"), value: text.sessions(current.sessions) },
    {
      label: t("coachTeam.glance.attendance"),
      value: current.attendance.marked ? t("coachTeam.count.attended", { ...current.attendance }) : t("coachTeam.count.notMarked"),
      detail: current.sessions > 0 ? t("coachTeam.glance.registers", { registers: current.registers, sessions: current.sessions }) : undefined,
    },
    { label: t("coachTeam.glance.matches"), value: text.matches(current.matches) },
    {
      label: t("coachTeam.glance.quiet"),
      value: quiet.length ? t("coachTeam.glance.quietCount", { count: quiet.length, total: members.length }) : t("coachTeam.glance.quietNone"),
      detail: quiet.map((m) => m.firstName).join(", ") || undefined,
    },
  ];
  return (
    <section aria-label={t("coachTeam.glance.label")}>
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="min-w-0 border border-border bg-card px-3 py-2">
            <dt className="text-[11px] text-muted-foreground">{tile.label}</dt>
            <dd className="break-words text-sm font-semibold text-foreground">
              {tile.value}
              {tile.detail && <span className="block text-xs font-normal text-muted-foreground">{tile.detail}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const isEmpty = (p: TeamPeriod) => p.sessions === 0 && p.matches.played === 0;

export function TeamProgress({ overview }: { overview: TeamOverview }) {
  const { t } = useT();
  const text = useCountText();
  const { current, previous } = overview;
  const row = (label: string, of: (p: TeamPeriod) => string | null) => ({ label, current: of(current), previous: of(previous) });

  return (
    <section aria-label={t("coachTeam.progress.title")}>
      <DashboardCard title={t("coachTeam.progress.title")} description={t("coachTeam.progress.description")} icon={<TrendingUp className="h-4 w-4" />}>
        {isEmpty(current) && isEmpty(previous) ? (
          <p className="text-sm text-muted-foreground">{t("coachTeam.progress.empty")}</p>
        ) : (
          <PeriodComparison
            caption={t("coachTeam.progress.title")}
            nothingBefore={isEmpty(previous) ? t("coachTeam.compare.nothingBefore") : null}
            rows={[
              row(t("coachTeam.progress.sessions"), (p) => text.sessions(p.sessions)),
              row(t("coachTeam.members.attendance"), (p) => text.attendance(p.attendance, p.registers)),
              row(t("coachTeam.members.matches"), (p) => text.matches(p.matches)),
            ]}
          />
        )}
      </DashboardCard>
    </section>
  );
}
