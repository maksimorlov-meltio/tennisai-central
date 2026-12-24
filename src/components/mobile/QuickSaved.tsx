// ============================================================
// What a quick save changed. Each kind reads the lists it needs — refetched
// by the mutation's own invalidation — and hands them to the pure rules in
// lib/quickFeedback/whatChanged.ts.
// ============================================================
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoachVisibilityNote } from "@/components/CoachVisibilityNote";
import { QuickCheckInExtras } from "@/components/mobile/QuickCheckInExtras";
import { QuickChip, QuickFormError, QuickSheetFooter } from "@/components/mobile/QuickSheetParts";
import { QuickMatchCounts } from "@/components/mobile/QuickMatchCounts";
import { QuickMatchTags } from "@/components/mobile/QuickMatchTags";
import type { SavedStringJob } from "@/components/mobile/QuickStringJob";
import { useMatches } from "@/hooks/api/matches";
import {
  useFinanceEntries,
  useFinanceSummary,
  usePlayerTournaments,
  useStringSetups,
  useTrainings,
  useUpdateStringSetup,
} from "@/hooks/api/queries";
import { useT } from "@/lib/i18n";
import {
  type ChangeLine,
  checkInChanges,
  expenseChanges,
  matchChanges,
  stringChanges,
  trainingChanges,
} from "@/lib/quickFeedback/whatChanged";
import type { FinanceEntry, Match, StringSetupRetiredReason, TrainingSession } from "@/types";

export type QuickSaveResult =
  | { kind: "match"; match: Match }
  | { kind: "expense"; playerId: string; entry: FinanceEntry }
  | { kind: "string"; playerId: string; job: SavedStringJob }
  | { kind: "training"; training: TrainingSession; name: string }
  | { kind: "checkin"; playerId: string; training: TrainingSession };

interface Source {
  isFetching?: boolean;
  error?: unknown;
  refetch?: () => unknown;
}

function Panel({
  sources,
  primary,
  lines,
  onDone,
  children,
}: {
  sources: Source[];
  /** The list the answer hangs on; without it there is nothing to say. */
  primary: Source;
  lines: ChangeLine[];
  onDone: () => void;
  children?: React.ReactNode;
}) {
  const { t, formatCurrency, formatDate } = useT();
  const loading = sources.some((s) => s.isFetching);

  const text = (line: ChangeLine) => {
    const vars: Record<string, string | number> = { ...line.vars };
    if (typeof vars.surface === "string") vars.surface = t(`quick.player.surfaces.${vars.surface}`);
    if (typeof vars.category === "string") vars.category = t(`finance.category.${vars.category}`);
    if (typeof vars.month === "string") {
      vars.month = formatDate(new Date(`${vars.month}-01T00:00:00`), { month: "long" });
    }
    for (const [name, m] of Object.entries(line.money ?? {})) vars[name] = formatCurrency(m.amount, m.currency);
    return t(`quickSaved.msg.${line.code}`, vars);
  };

  return (
    <div className="flex flex-col gap-4 px-4">
      <p role="status" className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Check className="h-4 w-4 text-primary" aria-hidden="true" />
        {t("quickSaved.saved")}
      </p>
      {loading ? (
        <p className="text-sm text-muted-foreground">{t("quickSaved.loading")}</p>
      ) : primary.error ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{t("quickSaved.failed")}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void primary.refetch?.()}>
            {t("quickEntry.retry")}
          </Button>
        </div>
      ) : lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("quickSaved.nothing")}</p>
      ) : (
        <ul className="space-y-2">
          {lines.map((line) => (
            <li key={line.code} className="border border-border bg-card px-3 py-2 text-sm text-foreground">
              {text(line)}
            </li>
          ))}
        </ul>
      )}
      {children}
      <QuickSheetFooter>
        <Button type="button" size="lg" className="flex-1" onClick={onDone}>
          {t("quickSaved.done")}
        </Button>
      </QuickSheetFooter>
    </div>
  );
}

function MatchSaved({ match, onDone }: { match: Match; onDone: () => void }) {
  const matches = useMatches();
  const tournaments = usePlayerTournaments();
  const [tagging, setTagging] = useState(false);
  const lines = matchChanges({ now: new Date(), saved: match, matches: matches.data, tournaments: tournaments.data });
  // Every tag and count refetches the match list. Once tagging has begun that refetch
  // must not blank the lines above the chips and move them under the thumb.
  const sources = tagging && matches.data ? [] : [matches, tournaments];
  return (
    <Panel sources={sources} primary={matches} lines={lines} onDone={onDone}>
      <QuickMatchTags matchId={match.id} onTag={() => setTagging(true)} />
      <QuickMatchCounts matchId={match.id} onChange={() => setTagging(true)} />
    </Panel>
  );
}

function ExpenseSaved({ playerId, entry, onDone }: { playerId: string; entry: FinanceEntry; onDone: () => void }) {
  const entries = useFinanceEntries(playerId);
  const summary = useFinanceSummary(playerId);
  const tournaments = usePlayerTournaments();
  const lines = expenseChanges({
    now: new Date(),
    saved: entry,
    entries: entries.data,
    summary: summary.data,
    tournaments: tournaments.data,
  });
  return (
    <Panel sources={[entries, summary, tournaments]} primary={entries} lines={lines} onDone={onDone}>
      <CoachVisibilityNote what="expense" />
    </Panel>
  );
}

const OTHER_REASONS: StringSetupRetiredReason[] = ["broke", "dead", "other"];

function StringSaved({ playerId, job, onDone }: { playerId: string; job: SavedStringJob; onDone: () => void }) {
  const { t } = useT();
  const setups = useStringSetups(playerId);
  const trainings = useTrainings();
  const tournaments = usePlayerTournaments();
  const update = useUpdateStringSetup();
  const [reason, setReason] = useState<StringSetupRetiredReason | null>(null);
  const { previous, retireFailed } = job;
  const lines = stringChanges({
    now: new Date(),
    playerId,
    saved: job.setup,
    previous,
    setups: setups.data,
    trainings: trainings.data,
    tournaments: tournaments.data,
  });

  const why = async (next: StringSetupRetiredReason) => {
    if (!previous) return;
    try {
      await update.mutateAsync({ id: previous.id, playerId, data: { retiredReason: next } });
      setReason(next);
    } catch {
      // The hook has already said so; the chip simply stays unselected.
    }
  };

  return (
    <Panel sources={[setups, trainings, tournaments]} primary={setups} lines={lines} onDone={onDone}>
      {retireFailed && <QuickFormError message={t("quickSaved.retireFailed")} />}
      {previous && !retireFailed && (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{t("quickSaved.why")}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("quickSaved.why")}>
            {OTHER_REASONS.map((r) => (
              <QuickChip key={r} selected={reason === r} onClick={() => void why(r)}>
                {t(`quickSaved.reason.${r}`)}
              </QuickChip>
            ))}
          </div>
        </div>
      )}
      <CoachVisibilityNote what="string" />
    </Panel>
  );
}

function TrainingSaved({ training, name, onDone }: { training: TrainingSession; name: string; onDone: () => void }) {
  const trainings = useTrainings();
  const lines = trainingChanges({ now: new Date(), saved: training, name, trainings: trainings.data });
  return <Panel sources={[trainings]} primary={trainings} lines={lines} onDone={onDone} />;
}

function CheckInSaved({ playerId, training, onDone }: { playerId: string; training: TrainingSession; onDone: () => void }) {
  const trainings = useTrainings();
  const tournaments = usePlayerTournaments();
  const lines = checkInChanges({
    now: new Date(),
    playerId,
    saved: training,
    trainings: trainings.data,
    tournaments: tournaments.data,
  });
  return (
    <Panel sources={[trainings, tournaments]} primary={trainings} lines={lines} onDone={onDone}>
      <QuickCheckInExtras playerId={playerId} training={training} />
      <CoachVisibilityNote what="checkin" />
    </Panel>
  );
}

export function QuickSaved({ result, onDone }: { result: QuickSaveResult; onDone: () => void }) {
  switch (result.kind) {
    case "match":
      return <MatchSaved match={result.match} onDone={onDone} />;
    case "expense":
      return <ExpenseSaved playerId={result.playerId} entry={result.entry} onDone={onDone} />;
    case "string":
      return <StringSaved playerId={result.playerId} job={result.job} onDone={onDone} />;
    case "checkin":
      return <CheckInSaved playerId={result.playerId} training={result.training} onDone={onDone} />;
    case "training":
      return <TrainingSaved training={result.training} name={result.name} onDone={onDone} />;
  }
}
