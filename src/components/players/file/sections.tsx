// ============================================================
// The sections of the coach's player file. Each reads its own hooks — the
// same ones, with the same keys, as the rest of the app — and shows only what
// was entered.
// ============================================================
import { useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Dumbbell, Package, Wallet, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IssueSummaryCard } from "@/components/matches/IssueSummaryCard";
import { ExpandableMatchRow } from "@/components/stats/ExpandableMatchRow";
import { RacketStringing, currentSetupFor } from "@/components/equipment/RacketStringing";
import { StringFormPill, StringItemRow } from "@/components/equipment/StringItemRow";
import { CATEGORY_ORDER, CONDITION_STYLES, categoryPlural, conditionLabel, getConditionLevel } from "@/components/equipment/categories";
import { playerScheduleHref } from "@/components/coach/entityLinks";
import { useEquipment, useStringSetups, useTrainings } from "@/hooks/api/queries";
import { useMatches } from "@/hooks/api/matches";
import { usePlayerExpenses } from "@/hooks/api/coach";
import { isUsedUp } from "@/lib/equipment/bag";
import { feedbackBy, pastSessionsOf, stringAgeDays } from "@/lib/roster/playerFile";
import { formatMatchDate } from "@/lib/stats/format";
import { useT } from "@/lib/i18n";
import type { ConnectedPlayer, EquipmentItem } from "@/types";
import { FileSection } from "./FileSection";

export const RECENT_MATCHES = 5;
const RECENT_SESSIONS = 3;
const RECENT_EXPENSES = 5;
const ICON = "h-4 w-4";

interface SectionProps {
  player: ConnectedPlayer;
  now: Date;
}

export function SessionsSection({ player, now }: SectionProps) {
  const { t, formatDate } = useT();
  const { data = [], isLoading, error, refetch } = useTrainings();
  const sessions = pastSessionsOf(player.id, data, now).slice(0, RECENT_SESSIONS);

  return (
    <FileSection
      id="sessions"
      title={t("coachFile.sessions.title")}
      description={t("coachFile.sessions.description")}
      icon={<Dumbbell className={ICON} />}
      action={
        <Button size="sm" variant="ghost" className="shrink-0 text-xs coarse:min-h-11" asChild>
          <Link to={playerScheduleHref(player.id)}>{t("coachFile.sessions.all")}</Link>
        </Button>
      }
      isLoading={isLoading}
      error={error}
      errorMessage={t("coachFile.loadError.sessions")}
      onRetry={() => void refetch()}
      empty={sessions.length === 0 ? t("coachFile.sessions.empty", { name: player.firstName }) : null}
    >
      <ul className="divide-y divide-border">
        {sessions.map((s) => {
          const feedback = feedbackBy(player.id, s);
          const mark = s.attendance?.find((a) => a.playerId === player.id)?.status;
          return (
            <li key={s.id} className="py-2 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 break-words text-sm font-medium text-foreground">{s.title}</p>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDate(s.startDate, { weekday: "short", day: "numeric", month: "short" })}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {feedback ? (
                  <span className="font-medium text-foreground">
                    {t(`training.feedback.feeling.${feedback.feeling}`)} · {t("coachFile.sessions.energy", { level: feedback.energyLevel })}
                  </span>
                ) : (
                  t("coachFile.sessions.noFeedback", { name: player.firstName })
                )}
                {mark && ` · ${t(`training.attendance.status.${mark}`)}`}
              </p>
              {feedback?.note && <p className="mt-0.5 break-words text-xs text-foreground">“{feedback.note}”</p>}
            </li>
          );
        })}
      </ul>
    </FileSection>
  );
}

export function MatchesSection({ player }: { player: ConnectedPlayer }) {
  const { t } = useT();
  const { data: matches = [], isLoading, error, refetch } = useMatches(player.id, RECENT_MATCHES);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <FileSection
        id="matches"
        title={t("coachFile.matches.title")}
        icon={<ClipboardList className={ICON} />}
        isLoading={isLoading}
        error={error}
        errorMessage={t("coachFile.loadError.matches")}
        onRetry={() => void refetch()}
        empty={matches.length === 0 ? t("coachFile.matches.empty", { name: player.firstName }) : null}
      >
        {matches.map((m) => (
          <ExpandableMatchRow key={m.id} match={m} isOpen={openId === m.id} onToggle={() => setOpenId(openId === m.id ? null : m.id)} />
        ))}
      </FileSection>
      <IssueSummaryCard playerId={player.id} />
    </div>
  );
}

function Condition({ item }: { item: EquipmentItem }) {
  const { t } = useT();
  if (!item.condition) return <span className="text-xs text-muted-foreground">{t("coachFile.bag.conditionUnknown")}</span>;
  return (
    <span className={`inline-flex border px-2 py-0 text-[10px] font-medium ${CONDITION_STYLES[getConditionLevel(item.category, item.condition)]}`}>
      {conditionLabel(item.category, item.condition)}
    </span>
  );
}

export function StringsSection({ player, now }: SectionProps) {
  const { t } = useT();
  const equipment = useEquipment(player.id);
  const setups = useStringSetups(player.id);
  const rackets = (equipment.data ?? []).filter((i) => i.category === "racket");
  const error = equipment.error ?? setups.error;

  return (
    <FileSection
      id="strings"
      title={t("coachFile.strings.title")}
      icon={<Zap className={ICON} />}
      isLoading={equipment.isLoading || setups.isLoading}
      error={error}
      errorMessage={equipment.error ? t("coachFile.loadError.equipment") : t("coachFile.loadError.strings")}
      onRetry={() => { void equipment.refetch(); void setups.refetch(); }}
      empty={rackets.length === 0 ? t("coachFile.strings.empty", { name: player.firstName }) : null}
    >
      <ul className="divide-y divide-border">
        {rackets.map((racket) => {
          const current = currentSetupFor(setups.data ?? [], racket.id);
          const age = current ? stringAgeDays(current, now) : null;
          return (
            <li key={racket.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-words text-sm font-medium text-foreground">{racket.name}</p>
                <Condition item={racket} />
              </div>
              {current && (
                <p className="text-sm font-semibold text-foreground">
                  {age !== null && <>{age === 0 ? t("coachFile.strings.ageToday") : t("coachFile.strings.age", { count: age })} · </>}
                  {typeof current.hoursPlayed === "number"
                    ? t("coachFile.strings.hours", { hours: current.hoursPlayed })
                    : t("coachFile.strings.hoursUnknown")}
                </p>
              )}
              {/* A coach who strings for the player may already record a restring
                  (stringSetups routes), so the same control is offered here. */}
              <RacketStringing racket={racket} setups={setups.data ?? []} canEdit />
            </li>
          );
        })}
      </ul>
    </FileSection>
  );
}

export function BagSection({ player }: { player: ConnectedPlayer }) {
  const { t } = useT();
  const { data = [], isLoading, error, refetch } = useEquipment(player.id);
  // Only the reel's rackets-left figure reads this; without it the bag still stands.
  const { data: setups = [] } = useStringSetups(player.id);
  const items = CATEGORY_ORDER.filter((c) => c !== "racket").flatMap((c) =>
    data.filter((i) => i.category === c && !(c === "string" && isUsedUp(i))),
  );

  return (
    <FileSection
      id="bag"
      title={t("coachFile.bag.title")}
      icon={<Package className={ICON} />}
      isLoading={isLoading}
      error={error}
      errorMessage={t("coachFile.loadError.equipment")}
      onRetry={() => void refetch()}
      empty={items.length === 0 ? t("coachFile.bag.empty") : null}
    >
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <li key={item.id} className="py-2 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-foreground">
                {item.name}
                {item.category === "string" && <StringFormPill item={item} />}
              </span>
              <Condition item={item} />
            </div>
            <p className="text-xs text-muted-foreground">
              {categoryPlural(item.category)}
              {item.acquiredDate && ` · ${t("coachFile.bag.since", { date: formatMatchDate(item.acquiredDate) })}`}
            </p>
            {item.category === "string" && <StringItemRow item={item} setups={setups} className="mt-1" />}
          </li>
        ))}
      </ul>
    </FileSection>
  );
}

export function SpendingSection({ player }: { player: ConnectedPlayer }) {
  const { t, formatCurrency } = useT();
  const { data, isLoading, error, refetch } = usePlayerExpenses(player.id);
  const [showAll, setShowAll] = useState(false);
  // To the cent: the default rounds, and 12.50 is not what 13 says.
  const money = (amount: number, currency: string) => formatCurrency(amount, currency, { maximumFractionDigits: 2 });
  const entries = data?.entries ?? [];
  const shown = showAll ? entries : entries.slice(0, RECENT_EXPENSES);

  return (
    <FileSection
      id="spending"
      title={t("coachFile.spending.title")}
      description={t("coachFile.spending.description")}
      icon={<Wallet className={ICON} />}
      isLoading={isLoading}
      error={error}
      errorMessage={t("coachFile.loadError.spending")}
      onRetry={() => void refetch()}
      empty={entries.length === 0 ? t("coachFile.spending.empty", { name: player.firstName }) : null}
    >
      {data && (
        <div className="space-y-4">
          {data.totals.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("coachFile.spending.noneThisSeason", { season: data.season.label })}</p>
          )}
          {data.totals.map((b) => (
            <div key={b.currency} className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {t("coachFile.spending.season", { season: data.season.label })}{" "}
                <span className="text-lg font-bold text-foreground">{money(b.total, b.currency)}</span>
              </p>
              <ul className="flex flex-wrap gap-2">
                {Object.entries(b.byCategory)
                  .sort((x, y) => y[1] - x[1])
                  .map(([category, amount]) => (
                    <li key={category} className="border border-border bg-secondary/40 px-2 py-0.5 text-xs text-foreground">
                      {t(`finance.category.${category}`)} · {money(amount, b.currency)}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          <ul className="divide-y divide-border border-t border-border">
            {shown.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="break-words text-sm text-foreground">{e.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {[t(`finance.category.${e.category}`), formatMatchDate(e.date), e.tournament?.name].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-foreground">{money(e.amount, e.currency)}</span>
              </li>
            ))}
          </ul>
          {entries.length > RECENT_EXPENSES && (
            <Button size="sm" variant="outline" className="coarse:min-h-11" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
              {showAll ? t("coachFile.spending.showLess") : t("coachFile.spending.showAll", { count: entries.length })}
            </Button>
          )}
        </div>
      )}
    </FileSection>
  );
}
