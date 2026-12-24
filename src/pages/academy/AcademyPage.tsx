// Academy overview — found one, answer invitations, see where you belong.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Link2, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { academiesApi } from "@/api/endpoints/academies";
import { useAcademyMutation, useMyAcademies } from "@/hooks/api/academies";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/shared";
import { useT } from "@/lib/i18n";
import type { AcademyInvitation, AcademySummary } from "@/types/academies";
import { AcademyTabs, ConfirmButton } from "./shared";

function CreateAcademy() {
  const { t } = useT();
  const [name, setName] = useState("");
  const create = useAcademyMutation(academiesApi.create, "created", "createFailed");
  return (
    <DashboardCard title={t("academy.create.title")} description={t("academy.create.description")} icon={<Building2 className="h-4 w-4" />}>
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(name.trim());
        }}
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="academy-name">{t("academy.create.nameLabel")}</Label>
          <Input id="academy-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" disabled={name.trim().length < 2 || create.isPending}>
          {t("academy.create.submit")}
        </Button>
      </form>
    </DashboardCard>
  );
}

function Invitation({ invitation }: { invitation: AcademyInvitation }) {
  const { t } = useT();
  const accept = useAcademyMutation(academiesApi.accept, "joined", "acceptFailed");
  const decline = useAcademyMutation(academiesApi.decline, "declined", "declineFailed");
  const busy = accept.isPending || decline.isPending;
  return (
    <DashboardCard
      title={t("academy.invitation.title", { name: invitation.name })}
      description={t("academy.invitation.from", { names: invitation.admins.join(", ") })}
      icon={<Building2 className="h-4 w-4" />}
    >
      {/* What accepting means, said before the button rather than after. */}
      <p className="text-sm text-foreground">{t(`academy.invitation.consent.${invitation.role}`)}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => accept.mutate(invitation.id)}>{t("academy.invitation.accept")}</Button>
        <Button disabled={busy} variant="outline" onClick={() => decline.mutate(invitation.id)}>
          {t("academy.invitation.decline")}
        </Button>
      </div>
    </DashboardCard>
  );
}

function Membership({ academy, userId }: { academy: AcademySummary; userId: string }) {
  const { t } = useT();
  const leave = useAcademyMutation(
    (academyId: string) => academiesApi.removeMember(academyId, userId),
    "left",
    "leaveFailed",
  );
  const list = (label: string, names: string[]) =>
    names.length > 0 && (
      <div>
        <dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt>
        <dd className="text-sm text-foreground">{names.join(", ")}</dd>
      </div>
    );
  return (
    <DashboardCard
      title={academy.name}
      description={t(`academy.role.${academy.myRole}`)}
      icon={<Building2 className="h-4 w-4" />}
      action={
        <ConfirmButton
          label={t("academy.leave.action")}
          title={t("academy.leave.title", { name: academy.name })}
          body={t("academy.leave.body")}
          disabled={leave.isPending}
          onConfirm={() => leave.mutate(academy.id)}
        />
      }
    >
      <dl className="space-y-3">
        {list(t("academy.overview.admins"), academy.admins)}
        {list(t("academy.overview.myCoaches"), academy.myCoaches.map((c) => c.name))}
        {list(t("academy.overview.myPlayers"), academy.myPlayers.map((p) => p.name))}
      </dl>
      {academy.myRole === "admin" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="outline" className="gap-1.5">
            <Link to="/academy/members"><Users className="h-4 w-4" /> {t("academy.tabs.members")}</Link>
          </Button>
          <Button asChild variant="outline" className="gap-1.5">
            <Link to="/academy/structure"><Link2 className="h-4 w-4" /> {t("academy.tabs.structure")}</Link>
          </Button>
        </div>
      )}
    </DashboardCard>
  );
}

export default function AcademyPage() {
  const { t } = useT();
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useMyAcademies(user?.id);

  const body = () => {
    if (error) return <ErrorState message={t("academy.loadError")} error={error} onRetry={() => void refetch()} />;
    if (isLoading || !data || !user) return <LoadingState />;
    const empty = !data.canCreate && !data.academies.length && !data.invitations.length;
    return (
      <>
        {data.academies.some((a) => a.myRole === "admin") && <AcademyTabs />}
        {data.invitations.map((i) => <Invitation key={i.id} invitation={i} />)}
        {data.academies.map((a) => <Membership key={a.id} academy={a} userId={user.id} />)}
        {data.canCreate && <CreateAcademy />}
        {empty && (
          <EmptyState
            icon={<Building2 className="h-6 w-6 text-muted-foreground" />}
            title={t("academy.empty.title")}
            description={t("academy.empty.description")}
            action={<Button asChild variant="outline"><Link to="/connections">{t("academy.empty.action")}</Link></Button>}
          />
        )}
      </>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("academy.title")}</h1>
        <p className="text-muted-foreground">{t("academy.subtitle")}</p>
      </div>
      {body()}
    </div>
  );
}
