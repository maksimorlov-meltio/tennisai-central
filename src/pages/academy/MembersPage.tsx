import { useState } from "react";
import { Link } from "react-router-dom";
import { UserPlus, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { useConnections } from "@/store/ConnectionStore";
import { academiesApi } from "@/api/endpoints/academies";
import { useAcademyMutation } from "@/hooks/api/academies";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useT } from "@/lib/i18n";
import type { AcademyDetail, AcademyMember } from "@/types/academies";
import { ConfirmButton, ManagedAcademy } from "./shared";

/** Invite one of the admin's own connections — nobody else can be added. */
function InviteCard({ academy }: { academy: AcademyDetail }) {
  const { t } = useT();
  const { user } = useAuth();
  const { activeRelationships } = useConnections();
  const [userId, setUserId] = useState("");
  const invite = useAcademyMutation(
    (id: string) => academiesApi.invite(academy.id, id),
    "invited",
    "inviteFailed",
  );

  const taken = new Set(academy.members.map((m) => m.userId));
  const candidates = new Map<string, { name: string; role: string }>();
  for (const r of activeRelationships) {
    const mine = r.fromUserId === user?.id;
    const id = mine ? r.toUserId : r.fromUserId;
    const role = mine ? r.toUserRole : r.fromUserRole;
    if (!taken.has(id) && (role === "player" || role === "coach")) {
      candidates.set(id, { name: mine ? r.toUserName : r.fromUserName, role });
    }
  }

  return (
    <DashboardCard title={t("academy.invite.title")} description={t("academy.invite.description")} icon={<UserPlus className="h-4 w-4" />}>
      {candidates.size === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("academy.invite.none")}{" "}
          <Link to="/connections" className="font-medium text-primary underline">{t("academy.invite.connect")}</Link>
        </p>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger className="flex-1" aria-label={t("academy.invite.choose")}>
              <SelectValue placeholder={t("academy.invite.choose")} />
            </SelectTrigger>
            <SelectContent>
              {[...candidates].map(([id, c]) => (
                <SelectItem key={id} value={id}>
                  {t("academy.invite.option", { name: c.name, role: t(`common.role.${c.role}`) })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            disabled={!candidates.has(userId) || invite.isPending}
            onClick={() => invite.mutate(userId, { onSuccess: () => setUserId("") })}
          >
            {t("academy.invite.submit")}
          </Button>
        </div>
      )}
    </DashboardCard>
  );
}

function MemberRow({ academy, member }: { academy: AcademyDetail; member: AcademyMember }) {
  const { t } = useT();
  const { user } = useAuth();
  const setRole = useAcademyMutation(
    (role: "admin" | "coach") => academiesApi.setRole(academy.id, member.userId, role),
    "roleChanged",
    "roleFailed",
  );
  const remove = useAcademyMutation(
    () => academiesApi.removeMember(academy.id, member.userId),
    "removed",
    "removeFailed",
  );
  const name = `${member.firstName} ${member.lastName}`;
  const invited = member.status === "invited";
  const onlyAdmin =
    member.role === "admin" && academy.members.filter((m) => m.role === "admin" && m.status === "member").length <= 1;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3" data-testid={`member-${member.userId}`}>
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate font-medium text-foreground">{name}</p>
        <p className="text-xs text-muted-foreground">
          {t(`academy.role.${member.role}`)} · {member.publicId}
          {invited && ` · ${t("academy.members.pending")}`}
        </p>
      </div>
      {!invited && member.role === "coach" && (
        <Button variant="outline" size="sm" disabled={setRole.isPending} onClick={() => setRole.mutate("admin")}>
          {t("academy.members.makeAdmin")}
        </Button>
      )}
      {!invited && member.role === "admin" && !onlyAdmin && (
        <Button variant="outline" size="sm" disabled={setRole.isPending} onClick={() => setRole.mutate("coach")}>
          {t("academy.members.makeCoach")}
        </Button>
      )}
      {onlyAdmin ? (
        <p className="text-xs text-muted-foreground">{t("academy.members.onlyAdmin")}</p>
      ) : (
        // Leaving is done from the overview, where its consequences are spelled out.
        member.userId !== user?.id && (
          <ConfirmButton
            label={invited ? t("academy.members.withdraw") : t("academy.members.remove")}
            title={t(invited ? "academy.members.withdrawTitle" : "academy.members.removeTitle", { name })}
            body={t(invited ? "academy.members.withdrawBody" : "academy.members.removeBody")}
            disabled={remove.isPending}
            onConfirm={() => remove.mutate(undefined)}
          />
        )
      )}
    </li>
  );
}

export default function MembersPage() {
  const { t } = useT();
  return (
    <ManagedAcademy title={t("academy.members.title")}>
      {(academy) => (
        <>
          <InviteCard academy={academy} />
          <DashboardCard title={t("academy.members.listTitle")} icon={<Users className="h-4 w-4" />} noPadding>
            <ul className="divide-y divide-border">
              {academy.members.map((m) => <MemberRow key={m.userId} academy={academy} member={m} />)}
            </ul>
            {academy.members.length === 1 && (
              <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
                {t("academy.members.alone")}
              </p>
            )}
          </DashboardCard>
        </>
      )}
    </ManagedAcademy>
  );
}
