// ============================================================
// After a match is saved: aces and double faults, if the player remembers.
//
// The only two serve figures a player can honestly recall walking off court.
// First serves in need somebody counting from the side, so they stay on the
// Matches page. A dash is "not counted" and is stored as nothing, never as 0;
// one tap on minus says a real zero, and another takes it back.
//
// Each change saves itself. One save runs at a time and always sends the
// latest numbers, so quick taps cannot arrive out of order, and closing the
// sheet mid-save loses nothing.
// ============================================================
import { useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuickFormError } from "@/components/mobile/QuickSheetParts";
import { useUpdateMatch } from "@/hooks/api/matches";
import { useT } from "@/lib/i18n";
import { NO_VALUE } from "@/lib/stats/format";

const FIELDS = ["aces", "doubleFaults"] as const;
type Counts = Record<(typeof FIELDS)[number], number | null>;

export function QuickMatchCounts({ matchId, onChange }: { matchId: string; onChange: () => void }) {
  const { t, formatNumber } = useT();
  const update = useUpdateMatch({ quiet: true });
  const [counts, setCounts] = useState<Counts>({ aces: null, doubleFaults: null });
  const [failed, setFailed] = useState(false);
  const wanted = useRef(counts);
  const saved = useRef(counts);
  const saving = useRef(false);

  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      while (wanted.current !== saved.current) {
        const sending = wanted.current;
        await update.mutateAsync({ id: matchId, input: sending });
        saved.current = sending;
      }
    } catch {
      wanted.current = saved.current;
      setCounts(saved.current); // back to what the server has
      setFailed(true);
    } finally {
      saving.current = false;
    }
  };

  const step = (field: keyof Counts, by: 1 | -1) => {
    const now = wanted.current[field];
    const next = by === 1 ? (now ?? 0) + 1 : now === null ? 0 : now === 0 ? null : now - 1;
    wanted.current = { ...wanted.current, [field]: next };
    setCounts(wanted.current);
    setFailed(false);
    onChange();
    void save();
  };

  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium text-foreground">{t("statsRecord.quick.title")}</p>
        <p className="text-xs text-muted-foreground">{t("statsRecord.quick.hint")}</p>
      </div>
      {FIELDS.map((field) => {
        const label = t(`matches.detail.${field}`);
        const value = counts[field];
        return (
          <div key={field} role="group" aria-label={label} className="flex items-center justify-between gap-3">
            <span className="text-sm text-foreground">{label}</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 touch-manipulation"
                aria-label={t("statsRecord.quick.less", { label })}
                onClick={() => step(field, -1)}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <output className="w-10 text-center text-base font-semibold tabular-nums text-foreground">
                {value === null ? NO_VALUE : formatNumber(value)}
              </output>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 touch-manipulation"
                aria-label={t("statsRecord.quick.more", { label })}
                onClick={() => step(field, 1)}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        );
      })}
      <QuickFormError message={failed ? t("statsRecord.quick.failed") : null} />
    </div>
  );
}
