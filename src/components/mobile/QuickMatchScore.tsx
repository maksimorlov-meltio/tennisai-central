// ============================================================
// Player quick action — enter a match score walking off court.
//
// The score is the only thing the save needs. Win or loss is read from it when
// it can be, the opponent is one tap on somebody already played (or a typed
// name), and what went wrong is asked AFTER the save (QuickMatchTags). Format,
// indoor/outdoor and the detailed counts live on the Matches page.
// The set rules are the SAME parser MatchForm uses (setScores.ts) and the save
// goes through the existing `useCreateMatch`.
// A failed save keeps every field as typed and says why inline.
// ============================================================

import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  MAX_SETS,
  parseSetRows,
  resultFromSets,
  type SetRowInput,
  type SetRowsError,
} from "@/components/matches/setScores";
import { useCreateMatch, useCreateOpponent, useMatches, useOpponents } from "@/hooks/api/matches";
import { useT } from "@/lib/i18n";
import type { Match, MatchResult, Surface } from "@/types";
import {
  buildMatchPayload,
  findOpponent,
  opponentName,
  splitOpponentName,
  suggestOpponents,
  toDateInput,
} from "@/components/mobile/quickActionsModel";
import { QuickChip, QuickFormError, QuickSheetFooter } from "@/components/mobile/QuickSheetParts";

const SURFACES: Surface[] = ["hard", "clay", "grass", "indoor"];
const RESULTS: MatchResult[] = ["win", "loss"];

/** Parser codes → this sheet's translated copy (MatchForm maps the same codes to its own). */
const SET_ERROR_KEY: Record<SetRowsError, string> = {
  incomplete: "quick.player.errors.setsIncomplete",
  range: "quick.player.errors.setsRange",
  tiebreak: "quick.player.errors.setsTiebreak",
  none: "quick.player.errors.setsNone",
};

const emptyRow = (): SetRowInput => ({ player: "", opponent: "" });

/** Two sets are waiting from the start; a third appears once they are split. */
function withDecider(rows: SetRowInput[]): SetRowInput[] {
  if (rows.length !== 2 || rows.some((r) => r.player === "" || r.opponent === "")) return rows;
  const won = rows.filter((r) => Number(r.player) > Number(r.opponent)).length;
  return won === 1 ? [...rows, emptyRow()] : rows;
}

export function QuickMatchScore({ onSaved }: { onSaved: (match: Match) => void }) {
  const { t } = useT();
  const { data: opponents = [] } = useOpponents();
  const { data: matches = [] } = useMatches();
  const createMatch = useCreateMatch();
  const createOpponent = useCreateOpponent();

  const [opponentId, setOpponentId] = useState<string | null>(null);
  const [typedName, setTypedName] = useState("");
  const [date, setDate] = useState(() => toDateInput(new Date()));
  // Prefilled with the surface of the last match on file, until the player picks.
  const [pickedSurface, setSurface] = useState<Surface | null>(null);
  const lastSurface = [...matches].sort((a, b) => b.date.localeCompare(a.date))[0]?.surface;
  const surface: Surface = pickedSurface ?? lastSurface ?? "hard";
  const [sets, setSets] = useState<SetRowInput[]>(() => [emptyRow(), emptyRow()]);
  // null: follow the score. A match with a finished score always has a result
  // (the server reads it the same way), so there is no "leave it out" for one.
  const [pickedResult, setPickedResult] = useState<MatchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const saving = createMatch.isPending || createOpponent.isPending;
  const parsedNow = parseSetRows(sets);
  const scoreResult = parsedNow.ok ? resultFromSets(parsedNow.sets) : null;
  const result = pickedResult ?? scoreResult;

  const typeGames = (index: number, side: "player" | "opponent", value: string) => {
    const wasEmpty = sets[index][side] === "";
    setSets((prev) => withDecider(prev.map((row, i) => (i === index ? { ...row, [side]: value } : row))));
    // 0 and 2-9 are complete as typed, so the cursor moves on. 1 may become 10.
    if (wasEmpty && /^[02-9]$/.test(value)) boxes.current[index * 2 + (side === "player" ? 1 : 2)]?.focus();
  };
  const addSet = () => setSets((prev) => (prev.length >= MAX_SETS ? prev : [...prev, emptyRow()]));
  const removeSet = (index: number) =>
    setSets((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;

    if (!date || Number.isNaN(Date.parse(date))) {
      setError(t("quick.player.errors.date"));
      return;
    }
    const parsed = parseSetRows(sets);
    if (parsed.ok === false) {
      setError(t(SET_ERROR_KEY[parsed.error]));
      return;
    }
    setError(null);

    try {
      let against = opponentId ?? (typedName.trim() ? findOpponent(opponents, typedName)?.id : undefined) ?? null;
      if (!against && typedName.trim()) {
        against = (await createOpponent.mutateAsync(splitOpponentName(typedName))).data.id;
        // Kept, so a retry after a failed match save does not add them twice.
        setOpponentId(against);
      }
      const res = await createMatch.mutateAsync(
        buildMatchPayload({ opponentId: against, date, surface, scoreSets: parsed.sets, result }),
      );
      onSaved(res.data);
    } catch (err) {
      // The hooks have already toasted. Keep the input; say why here too.
      setError((err as { message?: string })?.message ?? t("quick.player.errors.save"));
    }
  };

  const setLabel = (index: number) => t("quick.player.set", { n: index + 1 });
  const suggestions = suggestOpponents(opponents, matches, typedName);

  const gamesBox = (row: SetRowInput, index: number, side: "player" | "opponent") => (
    <Input
      ref={(el) => {
        boxes.current[index * 2 + (side === "player" ? 0 : 1)] = el;
      }}
      aria-label={`${setLabel(index)} — ${t(side === "player" ? "quick.player.you" : "quick.player.them")}`}
      type="number"
      min={0}
      max={30}
      inputMode="numeric"
      className="text-center"
      value={row[side]}
      onChange={(e) => typeGames(index, side, e.target.value)}
    />
  );

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-4">
      <fieldset className="space-y-2">
        <div className="flex items-end justify-between gap-3">
          <legend className="contents">
            <span className="block text-sm font-medium leading-none">{t("quick.player.sets")}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{t("quick.player.setsHint")}</span>
          </legend>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={addSet}
            disabled={sets.length >= MAX_SETS}
          >
            <Plus className="h-3.5 w-3.5" /> {t("quick.player.addSet")}
          </Button>
        </div>
        {/* Wide numeric boxes side by side: a games count is one or two digits,
            and a thumb wants a target, not a narrow column. */}
        <div className="grid grid-cols-[3.25rem_1fr_1fr_auto] items-center gap-2">
          <span />
          <span className="text-xs text-muted-foreground">{t("quick.player.you")}</span>
          <span className="text-xs text-muted-foreground">{t("quick.player.them")}</span>
          <span />
          {sets.map((row, index) => (
            <div key={index} className="contents">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {setLabel(index)}
              </span>
              {gamesBox(row, index, "player")}
              {gamesBox(row, index, "opponent")}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => removeSet(index)}
                disabled={sets.length <= 1}
                aria-label={t("quick.player.removeSet", { n: index + 1 })}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("quick.player.result")}>
          <span className="mr-1 text-sm font-medium">{t("quick.player.result")}</span>
          {RESULTS.map((r) => (
            <QuickChip key={r} selected={result === r} onClick={() => setPickedResult(result === r || r === scoreResult ? null : r)}>
              {t(`quick.player.${r}`)}
            </QuickChip>
          ))}
        </div>
        {scoreResult && result === scoreResult && (
          <p className="text-xs text-muted-foreground">{t("quickMatch.fromScore")}</p>
        )}
        {scoreResult && result && result !== scoreResult && (
          <p className="text-xs text-muted-foreground">{t(`quickMatch.scoreSays.${scoreResult}`)}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="quick-match-opponent">{t("quick.player.opponent")}</Label>
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("quickMatch.recentOpponents")}>
            {suggestions.map((o) => (
              <QuickChip
                key={o.id}
                selected={opponentId === o.id}
                onClick={() => {
                  setOpponentId(opponentId === o.id ? null : o.id);
                  setTypedName("");
                }}
              >
                {opponentName(o)}
              </QuickChip>
            ))}
          </div>
        )}
        <Input
          id="quick-match-opponent"
          value={typedName}
          onChange={(e) => {
            setTypedName(e.target.value);
            setOpponentId(null);
          }}
          placeholder={t(opponents.length > 0 ? "quickMatch.typeOther" : "quickMatch.typeName")}
          maxLength={80}
          autoComplete="off"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="quick-match-date">{t("quick.player.date")}</Label>
          <Input id="quick-match-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quick-match-surface">{t("quick.player.surface")}</Label>
          <Select value={surface} onValueChange={(v) => setSurface(v as Surface)}>
            <SelectTrigger id="quick-match-surface">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SURFACES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`quick.player.surfaces.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{t("quick.player.details")}</p>

      <QuickFormError message={error} />

      <QuickSheetFooter>
        <Button type="submit" size="lg" className="flex-1" disabled={saving}>
          {saving ? t("quick.player.submitting") : t("quick.player.submit")}
        </Button>
      </QuickSheetFooter>
    </form>
  );
}
