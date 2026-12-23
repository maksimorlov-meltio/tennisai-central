// The academy as it is: who has no coach, then each coach with their players
// and their load. Assigning and moving use the same two writes as before; the
// server's rules decide what is allowed.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Link2, UserRound, Users } from "lucide-react";
import { academiesApi } from "@/api/endpoints/academies";
import { useAcademyLoad, useAcademyMutation } from "@/hooks/api/academies";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/shared";
import { useT } from "@/lib/i18n";
import type { AcademyDetail, AcademyLoad, AcademyMember } from "@/types/academies";
import { CoachLoadFigures, LoadSpread } from "./CoachLoad";
import { ConfirmButton, ManagedAcademy } from "./shared";
import { fullName, rosterOf } from "./roster";

function Picker({ people, value, onChange, label, placeholder }: {
  people: AcademyMember[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="min-w-0 flex-1" aria-label={label}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {people.map((p) => <SelectItem key={p.userId} value={p.userId}>{fullName(p)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** A player nobody in the academy coaches yet. */
function UnassignedPlayer({ academyId, player, coaches }: {
  academyId: string;
  player: AcademyMember;
  coaches: AcademyMember[];
}) {
  const { t } = useT();
  const [coachId, setCoachId] = useState("");
  const assign = useAcademyMutation(
    (id: string) => academiesApi.assign(academyId, id, player.userId),
    "assigned",
    "assignFailed",
  );
  const name = fullName(player);
  return (
    <li className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center" data-testid={`unassigned-${player.userId}`}>
      <p className="min-w-0 flex-1 truncate font-medium text-foreground">{name}</p>
      {coaches.length > 0 && (
        <div className="flex gap-2 sm:w-80">
          <Picker
            people={coaches}
            value={coachId}
            onChange={setCoachId}
            label={t("academy.structure.chooseFor", { player: name })}
            placeholder={t("academy.structure.choose")}
          />
          <Button
            disabled={!coaches.some((c) => c.userId === coachId) || assign.isPending}
            onClick={() => assign.mutate(coachId, { onSuccess: () => setCoachId("") })}
          >
            {t("academy.structure.assign")}
          </Button>
        </div>
      )}
    </li>
  );
}

function AssignedPlayer({ academy, coach, player, coaches }: {
  academy: AcademyDetail;
  coach: AcademyMember;
  player: AcademyMember;
  coaches: AcademyMember[];
}) {
  const { t } = useT();
  const [targetId, setTargetId] = useState("");
  const has = new Set(academy.assignments.filter((a) => a.playerId === player.userId).map((a) => a.coachId));
  const targets = coaches.filter((c) => !has.has(c.userId));
  const target = targets.find((c) => c.userId === targetId);
  const names = { player: fullName(player), coach: fullName(coach) };

  const end = useAcademyMutation(
    () => academiesApi.unassign(academy.id, coach.userId, player.userId),
    "unassigned",
    "unassignFailed",
  );
  // The new assignment goes first: if it is refused, nothing has changed and
  // the player is never left without the coach they had.
  const move = useAcademyMutation(
    async (toId: string) => {
      await academiesApi.assign(academy.id, toId, player.userId);
      await academiesApi.unassign(academy.id, coach.userId, player.userId);
    },
    "moved",
    "moveFailed",
  );
  const busy = end.isPending || move.isPending;

  return (
    <li className="space-y-2 py-3" data-testid={`assigned-${coach.userId}-${player.userId}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium text-foreground">{names.player}</p>
        <ConfirmButton
          label={t("academy.structure.end")}
          title={t("academy.structure.endTitle", names)}
          body={t("academy.structure.endBody")}
          disabled={busy}
          onConfirm={() => end.mutate(undefined)}
        />
      </div>
      {targets.length > 0 && (
        <div className="flex gap-2">
          <Picker
            people={targets}
            value={targetId}
            onChange={setTargetId}
            label={t("academy.structure.moveFor", { player: names.player })}
            placeholder={t("academy.structure.movePlaceholder")}
          />
          <ConfirmButton
            destructive={false}
            label={t("academy.structure.move")}
            title={t("academy.structure.moveTitle", { player: names.player, coach: target ? fullName(target) : "" })}
            body={t("academy.structure.moveBody", {
              player: names.player,
              coach: target ? fullName(target) : "",
              previous: names.coach,
            })}
            disabled={!target || busy}
            onConfirm={() => move.mutate(targetId, { onSuccess: () => setTargetId("") })}
          />
        </div>
      )}
    </li>
  );
}

type LoadQuery = { data?: AcademyLoad; error: unknown; refetch: () => unknown };

function CoachCard({ academy, coach, coaches, players, load }: {
  academy: AcademyDetail;
  coach: AcademyMember;
  coaches: AcademyMember[];
  players: AcademyMember[];
  load: LoadQuery;
}) {
  const { t } = useT();
  const [playerId, setPlayerId] = useState("");
  const assign = useAcademyMutation(
    (id: string) => academiesApi.assign(academy.id, coach.userId, id),
    "assigned",
    "assignFailed",
  );
  const ids = new Set(academy.assignments.filter((a) => a.coachId === coach.userId).map((a) => a.playerId));
  const mine = players.filter((p) => ids.has(p.userId));
  const others = players.filter((p) => !ids.has(p.userId));
  const figures = load.data?.coaches.find((c) => c.coachId === coach.userId);
  const name = fullName(coach);

  return (
    <section data-testid={`coach-${coach.userId}`}>
      <DashboardCard title={name} description={t(`academy.role.${coach.role}`)} icon={<UserRound className="h-4 w-4" />}>
        {figures ? (
          <CoachLoadFigures load={figures} average={load.data!.coaches.length > 1 ? load.data!.average : null} />
        ) : (
          !load.error && <p className="text-sm text-muted-foreground">{t("academy.load.loading")}</p>
        )}
        {mine.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("academy.structure.noPlayers")}</p>
        ) : (
          <ul className="mt-1 divide-y divide-border">
            {mine.map((p) => (
              <AssignedPlayer key={p.userId} academy={academy} coach={coach} player={p} coaches={coaches} />
            ))}
          </ul>
        )}
        {others.length > 0 && (
          <div className="mt-3 flex gap-2 border-t border-border pt-3">
            <Picker
              people={others}
              value={playerId}
              onChange={setPlayerId}
              label={t("academy.structure.addPlayerFor", { coach: name })}
              placeholder={t("academy.structure.addPlayer")}
            />
            <Button
              variant="outline"
              disabled={!others.some((p) => p.userId === playerId) || assign.isPending}
              onClick={() => assign.mutate(playerId, { onSuccess: () => setPlayerId("") })}
            >
              {t("academy.structure.assign")}
            </Button>
          </div>
        )}
      </DashboardCard>
    </section>
  );
}

function Structure({ academy }: { academy: AcademyDetail }) {
  const { t } = useT();
  const load = useAcademyLoad(academy.id);
  const { coaches, players, unassigned } = rosterOf(academy);

  if (!coaches.length && !players.length) {
    return (
      <EmptyState
        icon={<Link2 className="h-6 w-6 text-muted-foreground" />}
        title={t("academy.structure.emptyTitle")}
        description={t("academy.structure.emptyDescription")}
        action={
          <Button asChild variant="outline">
            <Link to="/academy/members">{t("academy.tabs.members")}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">{t("academy.structure.help")}</p>
      <DashboardCard
        title={t("academy.structure.unassignedTitle", { count: unassigned.length })}
        icon={<Users className="h-4 w-4" />}
        noPadding
      >
        {unassigned.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">
            {t(players.length ? "academy.structure.allAssigned" : "academy.structure.noPlayerMembers")}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {unassigned.map((p) => (
              <UnassignedPlayer key={p.userId} academyId={academy.id} player={p} coaches={coaches} />
            ))}
          </ul>
        )}
      </DashboardCard>

      {coaches.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("academy.structure.noCoaches")}</p>
      ) : (
        <>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">{t("academy.load.title")}</h2>
            {load.error ? (
              <ErrorState message={t("academy.load.error")} error={load.error} onRetry={() => void load.refetch()} />
            ) : !load.data ? (
              <LoadingState />
            ) : (
              <LoadSpread coaches={load.data.coaches} average={load.data.average} />
            )}
            <p className="text-xs text-muted-foreground">{t("academy.load.method")}</p>
          </div>
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {coaches.map((c) => (
              <CoachCard key={c.userId} academy={academy} coach={c} coaches={coaches} players={players} load={load} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

export default function StructurePage() {
  const { t } = useT();
  return (
    <ManagedAcademy title={t("academy.structure.title")}>
      {(academy) => <Structure academy={academy} />}
    </ManagedAcademy>
  );
}
