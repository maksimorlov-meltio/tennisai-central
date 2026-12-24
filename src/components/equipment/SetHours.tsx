// ============================================================
// Hours on the set in the racket, and whether it is due for a restring.
//
// "Due" is decided by the server (server/src/recommend/restringDue.ts) from the
// player's own finished sets; this only shows it. Hours are typed, not guessed
// from the calendar: a player with three rackets has not put every session on
// one of them. Without hours or without two finished sets it says what is
// missing instead of showing a made-up interval.
// ============================================================
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUpdateStringSetup } from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";
import type { StringSetup } from "@/types";

/** The server's own limit. */
const MAX_HOURS = 2000;

/** "12" / "12,5" → hours; null for anything unusable. */
export function parseHours(input: string): number | null {
  const s = input.trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= MAX_HOURS ? Math.round(n * 10) / 10 : null;
}

export function SetHours({ setup, canEdit }: { setup: StringSetup; canEdit: boolean }) {
  const { t, formatNumber } = useT();
  const update = useUpdateStringSetup();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const parsed = parseHours(draft);
  const invalid = draft.trim() !== "" && parsed === null;

  const hours = setup.hoursPlayed;
  const status = setup.restring;
  const dueAt = status?.dueAtHours;

  const save = () => {
    if (parsed === null) return;
    update.mutate(
      { id: setup.id, playerId: setup.playerId, data: { hoursPlayed: parsed } },
      { onSuccess: () => setEditing(false) },
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {status?.state === "due" && (
        <span className="border border-primary/40 bg-primary/10 px-1.5 text-[11px] font-medium text-primary" data-testid="restring-due">
          {t("stringVenue.due.badge")}
        </span>
      )}
      <span>
        {hours === undefined ? t("stringVenue.due.noHours") : t("stringVenue.due.hours", { hours: formatNumber(hours) })}
        {" · "}
        {dueAt === undefined ? t("stringVenue.due.noInterval") : t("stringVenue.due.interval", { hours: formatNumber(dueAt) })}
      </span>
      {canEdit && !editing && (
        <button
          type="button"
          className="underline underline-offset-2 hover:text-foreground"
          onClick={() => { setDraft(hours === undefined ? "" : String(hours)); setEditing(true); }}
        >
          {t("stringVenue.due.update")}
        </button>
      )}
      {canEdit && editing && (
        <form className="flex flex-wrap items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            inputMode="decimal"
            className="h-7 w-20 text-xs"
            aria-label={t("stringVenue.due.inputLabel")}
            aria-invalid={invalid}
            autoFocus
          />
          <Button type="submit" size="sm" className="h-7 px-2 text-xs" disabled={parsed === null || update.isPending}>
            {t("stringVenue.due.save")}
          </Button>
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setEditing(false)}>
            {t("stringVenue.due.cancel")}
          </Button>
          {invalid && <span role="alert" className="text-destructive">{t("stringVenue.due.invalid", { max: MAX_HOURS })}</span>}
        </form>
      )}
    </div>
  );
}
