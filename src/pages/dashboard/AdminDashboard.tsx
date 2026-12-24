// An academy admin's landing page. Every figure comes from the academy the
// account runs; there is nothing here about the rest of the platform.
import { Link } from "react-router-dom";
import { Building2, Link2, UserRound, Users } from "lucide-react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { StatCard } from "@/components/dashboard/StatCard";
import { GetStartedCard } from "@/components/dashboard/GetStartedCard";
import { adminItems } from "@/components/dashboard/firstRunItems";
import { useAcademy, useAcademyLoad, useMyAcademies } from "@/hooks/api/academies";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/shared";
import { useAuth } from "@/auth/AuthContext";
import { useT } from "@/lib/i18n";
import { CoachLoadFigures, LoadSpread } from "@/pages/academy/CoachLoad";
import { fullName, rosterOf } from "@/pages/academy/roster";
import type { AcademyDetail } from "@/types/academies";

function Overview({ academy }: { academy: AcademyDetail }) {
  const { t } = useT();
  const load = useAcademyLoad(academy.id);
  const { coaches, players, unassigned, pending } = rosterOf(academy);

  const body = () => {
    if (load.error) {
      return <ErrorState message={t("academy.load.error")} error={load.error} onRetry={() => void load.refetch()} />;
    }
    if (!load.data) return <LoadingState />;
    if (!load.data.coaches.length) {
      return <p className="text-sm text-muted-foreground">{t("academy.structure.noCoaches")}</p>;
    }
    const average = load.data.coaches.length > 1 ? load.data.average : null;
    return (
      <div className="space-y-4">
        <LoadSpread coaches={load.data.coaches} average={load.data.average} />
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {load.data.coaches.map((figures) => {
            const coach = coaches.find((c) => c.userId === figures.coachId);
            return (
              coach && (
                <li key={figures.coachId} data-testid={`load-${figures.coachId}`}>
                  <p className="mb-2 font-medium text-foreground">{fullName(coach)}</p>
                  <CoachLoadFigures load={figures} average={average} />
                </li>
              )
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">{t("academy.load.method")}</p>
      </div>
    );
  };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("academy.dashboard.coaches")} value={coaches.length} icon={<UserRound className="h-4 w-4" />} />
        <StatCard label={t("academy.dashboard.players")} value={players.length} icon={<Users className="h-4 w-4" />} />
        <StatCard label={t("academy.dashboard.unassigned")} value={unassigned.length} icon={<Link2 className="h-4 w-4" />} />
        <StatCard label={t("academy.dashboard.pending")} value={pending} icon={<Building2 className="h-4 w-4" />} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/academy/structure">{t("academy.dashboard.openStructure")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/academy/members">{t("academy.tabs.members")}</Link>
        </Button>
      </div>
      <DashboardCard title={t("academy.load.title")} description={academy.name} icon={<UserRound className="h-4 w-4" />}>
        {body()}
      </DashboardCard>
    </>
  );
}

export default function AdminDashboard() {
  const { t } = useT();
  const { user } = useAuth();
  const mine = useMyAcademies(user?.id);
  const academyId = mine.data?.academies.find((a) => a.myRole === "admin")?.id;
  const detail = useAcademy(academyId);

  const body = () => {
    const failed = mine.error ? mine : detail.error ? detail : null;
    if (failed) {
      return <ErrorState message={t("academy.loadError")} error={failed.error} onRetry={() => void failed.refetch()} />;
    }
    if (!mine.data || (academyId && !detail.data)) return <LoadingState />;
    if (!detail.data) {
      return (
        <EmptyState
          icon={<Building2 className="h-6 w-6 text-muted-foreground" />}
          title={t("academy.notAdmin.title")}
          description={t("academy.dashboard.noAcademy")}
          action={<Button asChild variant="outline"><Link to="/academy">{t("academy.notAdmin.action")}</Link></Button>}
        />
      );
    }
    return <Overview academy={detail.data} />;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("dashboard.admin.header.title")}</h1>
        <p className="text-muted-foreground">{t("dashboard.admin.header.subtitle")}</p>
      </div>

      {/* First-run checklist — rendered once the answers are known so no tick can be wrong. */}
      {mine.data && (
        <GetStartedCard
          storageKey={`admin:${user?.id ?? ""}`}
          items={adminItems(t, { hasAcademy: Boolean(academyId) })}
        />
      )}
      {body()}
    </div>
  );
}
