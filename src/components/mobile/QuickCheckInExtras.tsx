// The optional part of a check-in, offered once it is already saved: the
// existing tags and a short note. Nothing here is needed.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QuickChip, QuickFormError } from "@/components/mobile/QuickSheetParts";
import { useSaveTrainingFeedback } from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";
import { feedbackBy } from "@/lib/roster/playerFile";
import { PLAYER_FEEDBACK_TAGS, type PlayerFeedbackTag, type TrainingSession } from "@/types";

export function QuickCheckInExtras({ playerId, training }: { playerId: string; training: TrainingSession }) {
  const { t } = useT();
  const save = useSaveTrainingFeedback();
  const [tags, setTags] = useState<PlayerFeedbackTag[]>([]);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "added" | "failed">("idle");
  const feedback = feedbackBy(playerId, training);
  if (!feedback) return null;

  const add = async () => {
    setState("idle");
    try {
      await save.mutateAsync({
        id: training.id,
        feedback: { ...feedback, tags, note: note.trim() || undefined },
      });
      setState("added");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{t("checkIn.more")}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("checkIn.more")}>
        {PLAYER_FEEDBACK_TAGS.map((tag) => (
          <QuickChip
            key={tag}
            selected={tags.includes(tag)}
            onClick={() => {
              setState("idle");
              setTags((all) => (all.includes(tag) ? all.filter((x) => x !== tag) : [...all, tag]));
            }}
          >
            {t(`training.feedback.tag.${tag}`)}
          </QuickChip>
        ))}
      </div>
      <Label htmlFor="quick-checkin-note">{t("checkIn.note")}</Label>
      <Textarea
        id="quick-checkin-note"
        rows={2}
        maxLength={200}
        value={note}
        onChange={(e) => {
          setState("idle");
          setNote(e.target.value);
        }}
      />
      {state === "failed" && <QuickFormError message={t("checkIn.moreFailed")} />}
      {state === "added" ? (
        <p role="status" className="text-sm text-foreground">{t("checkIn.added")}</p>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={save.isPending || (tags.length === 0 && !note.trim())}
          onClick={() => void add()}
        >
          {save.isPending ? t("quickEntry.saving") : t("checkIn.add")}
        </Button>
      )}
    </div>
  );
}
