// ============================================================
// Player quick action — how did the session go: energy 1–5 and a feeling.
//
// The session is the latest one without a check-in. The second of the two taps
// saves; tags and a note are offered afterwards (QuickSaved). Both values are
// the ones PATCH /trainings/:id/feedback already takes — the server requires
// both, so neither is filled in for the player.
// ============================================================
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CoachVisibilityNote } from "@/components/CoachVisibilityNote";
import { QuickChip, QuickFormError, QuickSheetFooter } from "@/components/mobile/QuickSheetParts";
import { useSaveTrainingFeedback, useTrainings } from "@/hooks/api/queries";
import { DraftRestoredNotice } from "@/lib/drafts/DraftRestoredNotice";
import { draftKey, useFormDraft } from "@/lib/drafts/useFormDraft";
import { useT } from "@/lib/i18n";
import { checkInCandidates } from "@/lib/sessionCheckIn";
import type { PlayerFeeling, TrainingSession } from "@/types";

const ENERGY = [1, 2, 3, 4, 5];
const FEELINGS: PlayerFeeling[] = ["awful", "bad", "okay", "good", "great"];
const MAX_PICKS = 4;

interface CheckInDraft {
  trainingId: string;
  energy: number | null;
  feeling: PlayerFeeling | null;
}

const EMPTY: CheckInDraft = { trainingId: "", energy: null, feeling: null };

export function QuickSessionCheckIn({
  playerId,
  trainingId,
  onSaved,
}: {
  playerId: string;
  /** The session the player tapped, when they came from one. */
  trainingId?: string;
  onSaved: (training: TrainingSession) => void;
}) {
  const { t, formatDate } = useT();
  const trainings = useTrainings();
  const save = useSaveTrainingFeedback();
  const saving = useRef(false);
  const [form, setForm] = useState<CheckInDraft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const draft = useFormDraft<CheckInDraft>(draftKey("quick-checkin", playerId), form, setForm);

  if (trainings.isLoading) {
    return <p className="px-4 pb-8 text-sm text-muted-foreground">{t("checkIn.loading")}</p>;
  }
  if (trainings.error || !trainings.data) {
    return (
      <div className="space-y-2 px-4 pb-8">
        <QuickFormError message={t("checkIn.loadFailed")} />
        <Button type="button" variant="outline" size="sm" onClick={() => void trainings.refetch()}>
          {t("quickEntry.retry")}
        </Button>
      </div>
    );
  }

  const open = checkInCandidates(playerId, trainings.data, new Date());
  if (open.length === 0) {
    return (
      <div className="px-4 pb-8 text-sm text-muted-foreground">
        <p>{t("checkIn.none")}</p>
      </div>
    );
  }

  const byId = (id?: string) => open.find((s) => s.id === id);
  const session = byId(form.trainingId) ?? byId(trainingId) ?? open[0];
  // Numbers picked for a session that is no longer open do not move to another.
  const stale = form.trainingId !== "" && !byId(form.trainingId);
  const energy = stale ? null : form.energy;
  const feeling = stale ? null : form.feeling;
  // The one the player came for stays on the list even if it is an older one.
  const picks = open.slice(0, MAX_PICKS);
  if (!picks.includes(session)) picks[picks.length - 1] = session;

  const label = (s: TrainingSession) =>
    `${formatDate(s.startDate, { weekday: "short", day: "numeric", month: "short" })} · ${s.title}`;

  const submit = async (values: CheckInDraft) => {
    if (saving.current || values.energy === null || values.feeling === null) return;
    saving.current = true;
    setError(null);
    try {
      const res = await save.mutateAsync({
        id: session.id,
        feedback: {
          feeling: values.feeling,
          energyLevel: values.energy,
          tags: [],
          submittedAt: new Date().toISOString(),
          submittedBy: playerId,
        },
      });
      draft.clear();
      onSaved(res.data);
    } catch {
      // The hook has already toasted. Both picks stay; say so where the thumb is.
      setError(t("checkIn.saveFailed"));
    } finally {
      saving.current = false;
    }
  };

  const pick = (patch: Partial<CheckInDraft>) => {
    const next = { energy, feeling, ...patch, trainingId: session.id };
    setForm(next);
    void submit(next);
  };

  return (
    <div className="flex flex-col gap-4 px-4">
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

      {picks.length === 1 ? (
        <p className="text-sm font-medium text-foreground">{label(session)}</p>
      ) : (
        <div className="space-y-1.5" role="group" aria-label={t("checkIn.which")}>
          <p className="text-sm text-muted-foreground">{t("checkIn.which")}</p>
          <div className="flex flex-col gap-2">
            {picks.map((s) => (
              <QuickChip
                key={s.id}
                selected={s.id === session.id}
                onClick={() => setForm({ energy, feeling, trainingId: s.id })}
              >
                <span className="block text-left">{label(s)}</span>
              </QuickChip>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-1.5" role="group" aria-label={t("training.feedback.energyLabel")}>
        <p className="text-sm text-muted-foreground">{t("training.feedback.energyLabel")}</p>
        <div className="grid grid-cols-5 gap-2">
          {ENERGY.map((n) => (
            <QuickChip key={n} selected={energy === n} onClick={() => pick({ energy: n })}>
              {n}
            </QuickChip>
          ))}
        </div>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>1 · {t("training.feedback.exhausted")}</span>
          <span>5 · {t("training.feedback.fullEnergy")}</span>
        </div>
      </div>

      <div className="space-y-1.5" role="group" aria-label={t("checkIn.feeling")}>
        <p className="text-sm text-muted-foreground">{t("checkIn.feeling")}</p>
        <div className="flex flex-wrap gap-2">
          {FEELINGS.map((f) => (
            <QuickChip key={f} selected={feeling === f} onClick={() => pick({ feeling: f })}>
              {t(`training.feedback.feeling.${f}`)}
            </QuickChip>
          ))}
        </div>
      </div>

      <CoachVisibilityNote what="checkin" />
      <QuickFormError message={error} />

      {energy !== null && feeling !== null ? (
        <QuickSheetFooter>
          <Button
            type="button"
            size="lg"
            className="flex-1"
            disabled={save.isPending}
            onClick={() => void submit({ energy, feeling, trainingId: session.id })}
          >
            {save.isPending ? t("quickEntry.saving") : t("checkIn.submit")}
          </Button>
        </QuickSheetFooter>
      ) : (
        <p className="pb-6 text-xs text-muted-foreground">{t("checkIn.autoSave")}</p>
      )}
    </div>
  );
}
