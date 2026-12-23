// ============================================================
// Player quick action — record a string job: racket, string, tension, date.
//
// All four come filled from the last job, so "same again" is one tap. The set
// that was in the frame is retired the same day, as the Restring dialog does;
// why it came off can be corrected after the save. Tension is kilograms, as
// stored, with pounds shown beside it. Cost, stringer and notes stay on the
// Equipment page.
// ============================================================
import { useState } from "react";
import { Link } from "react-router-dom";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CoachVisibilityNote } from "@/components/CoachVisibilityNote";
import { toDateInput } from "@/components/mobile/quickActionsModel";
import {
  defaultRacketId,
  lastJobOn,
  pickableStrings,
  repeatLast,
  setToRetire,
} from "@/components/mobile/quickEntryModel";
import { QuickChip, QuickFormError, QuickSheetFooter } from "@/components/mobile/QuickSheetParts";
import { useCreateStringSetup, useEquipment, useStringSetups, useUpdateStringSetup } from "@/hooks/api/queries";
import { DraftRestoredNotice } from "@/lib/drafts/DraftRestoredNotice";
import { draftKey, useFormDraft } from "@/lib/drafts/useFormDraft";
import { TENSION_MAX_KG, TENSION_MIN_KG, formatTensionKg, parseTensionKg } from "@/lib/equipment/tension";
import { useT } from "@/lib/i18n";
import type { StringSetup } from "@/types";

const SAME = "__same__";
const OTHER = "__other__";
const STEP_KG = 0.5;

export interface SavedStringJob {
  setup: StringSetup;
  /** The set this job took out, if any. */
  previous: StringSetup | null;
  /** The job was saved but the old set could not be marked as taken out. */
  retireFailed: boolean;
}

/** null / "" = not touched, so the prefill applies and no draft is written for it. */
interface JobDraft {
  racketId: string;
  pick: string;
  name: string;
  tension: string | null;
  crosses: string | null;
  date: string;
}

const EMPTY: JobDraft = { racketId: "", pick: "", name: "", tension: null, crosses: null, date: "" };

function TensionField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const { t, formatNumber } = useT();
  const kg = parseTensionKg(value);
  const step = (by: number) => {
    if (kg !== null) onChange(String(Math.min(TENSION_MAX_KG, Math.max(TENSION_MIN_KG, kg + by))));
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="icon" aria-label={t("quickEntry.string.looser", { label })} onClick={() => step(-STEP_KG)} disabled={kg === null}>
          <Minus className="h-4 w-4" />
        </Button>
        <Input id={id} inputMode="decimal" className="text-center" value={value} onChange={(e) => onChange(e.target.value)} />
        <Button type="button" variant="outline" size="icon" aria-label={t("quickEntry.string.tighter", { label })} onClick={() => step(STEP_KG)} disabled={kg === null}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {kg !== null && <p className="text-xs text-muted-foreground">{formatTensionKg(kg, formatNumber)}</p>}
    </div>
  );
}

export function QuickStringJob({
  playerId,
  onSaved,
  onDone,
}: {
  playerId: string;
  onSaved: (job: SavedStringJob) => void;
  onDone: () => void;
}) {
  const { t } = useT();
  const equipment = useEquipment(playerId);
  const history = useStringSetups(playerId);
  const create = useCreateStringSetup();
  const retire = useUpdateStringSetup();

  const [form, setForm] = useState<JobDraft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const draft = useFormDraft<JobDraft>(draftKey("quick-string", playerId), form, setForm);
  const set = (patch: Partial<JobDraft>) => setForm((f) => ({ ...f, ...patch }));

  if (equipment.isLoading || history.isLoading) {
    return <p role="status" className="px-4 pb-8 text-sm text-muted-foreground">{t("quickEntry.string.loading")}</p>;
  }
  // Without the history a save could leave two sets "in" one frame.
  if (equipment.error || history.error) {
    return (
      <div className="space-y-3 px-4 pb-8">
        <QuickFormError message={t("quickEntry.string.loadFailed")} />
        <Button type="button" variant="outline" onClick={() => { void equipment.refetch(); void history.refetch(); }}>
          {t("quickEntry.retry")}
        </Button>
      </div>
    );
  }

  const items = equipment.data ?? [];
  const setups = history.data ?? [];
  const rackets = items.filter((i) => i.category === "racket");

  if (rackets.length === 0) {
    return (
      <div className="space-y-3 px-4 pb-8">
        <p className="text-sm text-muted-foreground">{t("quickEntry.string.noRacket")}</p>
        <Button asChild>
          <Link to="/equipment" onClick={onDone}>{t("quickEntry.string.addRacket")}</Link>
        </Button>
      </div>
    );
  }

  const racketId = rackets.some((r) => r.id === form.racketId) ? form.racketId : defaultRacketId(rackets, setups);
  const last = lastJobOn(setups, racketId);
  const same = repeatLast(last, items, setups);
  const others = pickableStrings(items, setups).filter((o) => !same?.itemIds.includes(o.item.id));
  const pick = form.pick || (same ? SAME : "");
  const date = form.date || toDateInput(new Date());
  const tension = form.tension ?? (last ? String(last.tensionMainsKg) : "");
  // A second figure only when the job being repeated had one.
  const hasCrosses = pick === SAME && last?.tensionCrossesKg !== undefined;
  const crosses = form.crosses ?? String(last?.tensionCrossesKg ?? "");
  const saving = create.isPending || retire.isPending;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!racketId) return setError(t("quickEntry.string.errors.racket"));
    const mainsKg = parseTensionKg(tension);
    const crossesKg = hasCrosses ? parseTensionKg(crosses) : null;
    if (mainsKg === null || (hasCrosses && crossesKg === null)) {
      return setError(t("equipment.restring.tensionError", { min: TENSION_MIN_KG, max: TENSION_MAX_KG }));
    }
    setError(null);

    const strings =
      pick === SAME
        ? same?.data
        : pick === OTHER
          ? form.name.trim()
            ? { mainsCustomName: form.name.trim() }
            : {}
          : others.find((o) => o.item.id === pick)?.data;
    const previous = setToRetire(setups, racketId, date);

    let setup: StringSetup;
    try {
      const res = await create.mutateAsync({
        playerId,
        data: {
          racketItemId: racketId,
          tensionMainsKg: mainsKg,
          ...(crossesKg !== null && crossesKg !== mainsKg ? { tensionCrossesKg: crossesKg } : {}),
          ...strings,
          strungAt: date,
        },
      });
      setup = res.data;
    } catch (err) {
      setError((err as { message?: string })?.message ?? t("quickEntry.string.errors.save"));
      return;
    }
    draft.clear();
    // The job is saved from here on: a failure below must not invite a second save.
    let retireFailed = false;
    if (previous) {
      try {
        await retire.mutateAsync({ id: previous.id, playerId, data: { retiredAt: date, retiredReason: "switched" } });
      } catch {
        retireFailed = true;
      }
    }
    onSaved({ setup, previous, retireFailed });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 px-4">
      <DraftRestoredNotice
        savedAt={draft.restoredAt}
        discardLabel={t("quickEntry.draft.discard")}
        onDiscard={() => {
          draft.clear();
          setForm(EMPTY);
        }}
        onDismiss={draft.acknowledge}
      >
        {t("quickEntry.draft.restored")}
      </DraftRestoredNotice>

      <div className="space-y-1.5">
        <span className="block text-sm font-medium leading-none">{t("quickEntry.string.racket")}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("quickEntry.string.racket")}>
          {rackets.map((r) => (
            <QuickChip
              key={r.id}
              selected={r.id === racketId}
              onClick={() => set({ racketId: r.id, pick: "", name: "", tension: null, crosses: null })}
            >
              {r.name}
            </QuickChip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="block text-sm font-medium leading-none">{t("quickEntry.string.string")}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("quickEntry.string.string")}>
          {same && (
            <QuickChip selected={pick === SAME} onClick={() => set({ pick: SAME })}>
              {t("quickEntry.string.same", { name: same.label })}
            </QuickChip>
          )}
          {others.map((o) => (
            <QuickChip key={o.item.id} selected={pick === o.item.id} onClick={() => set({ pick: o.item.id })}>
              {o.item.name}
            </QuickChip>
          ))}
          <QuickChip selected={pick === OTHER} onClick={() => set({ pick: OTHER })}>
            {t("quickEntry.string.other")}
          </QuickChip>
        </div>
        {pick === OTHER && (
          <Input
            aria-label={t("quickEntry.string.otherName")}
            placeholder={t("quickEntry.string.otherName")}
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        )}
      </div>

      <TensionField
        id="quick-string-tension"
        label={t("quickEntry.string.tension")}
        value={tension}
        onChange={(v) => set({ tension: v })}
      />
      {hasCrosses && (
        <TensionField
          id="quick-string-crosses"
          label={t("quickEntry.string.crosses")}
          value={crosses}
          onChange={(v) => set({ crosses: v })}
        />
      )}

      <div className="space-y-1.5">
        <Label htmlFor="quick-string-date">{t("quickEntry.string.date")}</Label>
        <Input id="quick-string-date" type="date" value={date} onChange={(e) => set({ date: e.target.value })} />
      </div>

      <CoachVisibilityNote what="string" />
      <QuickFormError message={error} />

      <QuickSheetFooter>
        <Button type="submit" size="lg" className="flex-1" disabled={saving}>
          {saving ? t("quickEntry.saving") : t("quickEntry.string.submit")}
        </Button>
      </QuickSheetFooter>
    </form>
  );
}
