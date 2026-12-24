// ============================================================
// Who is in the team and what each of them has recorded. The names come from
// the team itself, so if the numbers fail to load the coach still has the list,
// the links and the remove button.
// ============================================================
import { useState } from "react";
import { Link } from "react-router-dom";
import { UserMinus, Users } from "lucide-react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { LastLogged } from "@/components/players/LastLogged";
import { playerFileHref } from "@/components/coach/entityLinks";
import { useCountText } from "@/components/coach/PeriodComparison";
import { useRemoveTeamMember } from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";
import { MEMBER_SORTS, sortMembers, type MemberSort } from "@/lib/roster/progress";
import type { ConnectedPlayer, Team, TeamMemberOverview } from "@/types";

interface TeamMembersProps {
  team: Team;
  members: TeamMemberOverview[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onAdd: () => void;
}

export function TeamMembers({ team, members, isLoading, isError, onAdd }: TeamMembersProps) {
  const { t } = useT();
  const remove = useRemoveTeamMember();
  const [sort, setSort] = useState<MemberSort>("lastLogged");
  const [leaving, setLeaving] = useState<ConnectedPlayer | null>(null);

  const facts = new Map((members ?? []).map((m) => [m.id, m]));
  const order = new Map(sortMembers(members ?? [], sort).map((m, i) => [m.id, i]));
  // Somebody added a moment ago has no numbers yet; they go last, not missing.
  const rows = [...team.players].sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) || 0);

  return (
    <section aria-label={t("coachTeam.members.title")}>
      <DashboardCard title={t("coachTeam.members.title")} description={t("coachTeam.members.description")} icon={<Users className="h-4 w-4" />}>
        {rows.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("teams.rosterEmpty")}</p>
            <Button className="coarse:min-h-11" onClick={onAdd}>{t("coachTeam.add.open")}</Button>
          </div>
        ) : (
          <>
            {members && rows.length > 1 && (
              <div role="group" aria-label={t("coachTeam.sort.label")} className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground" aria-hidden="true">{t("coachTeam.sort.label")}</span>
                {MEMBER_SORTS.map((key) => (
                  <Button key={key} size="sm" variant={sort === key ? "secondary" : "ghost"} aria-pressed={sort === key} className="h-8 px-2 text-xs coarse:min-h-11" onClick={() => setSort(key)}>
                    {t(`coachTeam.sort.${key}`)}
                  </Button>
                ))}
              </div>
            )}
            <ul className="divide-y divide-border">
              {rows.map((player) => {
                const name = `${player.firstName} ${player.lastName}`.trim();
                const member = facts.get(player.id);
                return (
                  <li key={player.id} aria-label={name} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={playerFileHref(player.id)}
                          aria-label={t("coachFile.openFor", { name })}
                          className="inline-flex items-center break-words text-sm font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline coarse:min-h-11"
                        >
                          {name}
                        </Link>
                        <LastLogged player={member && { ...member, playerPublicId: player.playerPublicId }} isLoading={isLoading} isError={isError} />
                      </div>
                      <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive coarse:h-11 coarse:w-11" aria-label={t("coachTeam.remove.label", { name })} onClick={() => setLeaving(player)}>
                        <UserMinus className="h-4 w-4" />
                      </Button>
                    </div>
                    {member && <MemberFacts member={member} />}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </DashboardCard>

      <AlertDialog open={!!leaving} onOpenChange={(open) => !open && setLeaving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("coachTeam.remove.title", { name: leaving?.firstName ?? "", team: team.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("coachTeam.remove.body")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="coarse:min-h-11">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction className="coarse:min-h-11" onClick={() => leaving && remove.mutate({ teamId: team.id, playerId: leaving.id })}>
              {t("teams.remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function MemberFacts({ member }: { member: TeamMemberOverview }) {
  const { t } = useT();
  const text = useCountText();
  const { due, ok, unknown } = member.strings;
  const strings =
    due > 0
      ? t("coachTeam.strings.due", { count: due })
      : ok > 0
        ? unknown > 0 ? t("coachTeam.strings.okPartly", { count: unknown }) : t("coachTeam.strings.ok")
        : unknown > 0 ? t("coachTeam.strings.unknown") : t("coachTeam.strings.none");

  const facts = [
    { label: t("coachTeam.members.sessions"), value: text.sessions(member.sessions) },
    {
      label: t("coachTeam.members.attendance"),
      // One player, one period: a plain count, so a single mark is worth saying.
      value: member.attendance.marked ? t("coachTeam.count.attended", { ...member.attendance }) : t("coachTeam.count.notMarked"),
    },
    { label: t("coachTeam.members.matches"), value: text.matches(member.matches) },
    { label: t("coachTeam.members.strings"), value: strings, strong: due > 0 },
  ];
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-4">
      {facts.map((f) => (
        <div key={f.label} className="min-w-0">
          <dt className="text-[11px] text-muted-foreground">{f.label}</dt>
          <dd className={`break-words text-sm text-foreground ${f.strong ? "font-semibold" : ""}`}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
