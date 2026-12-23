// ============================================================
// Player quick action — record an expense: amount, category, date.
//
// The date is today, the currency is the one used last, and the tournament is
// linked when exactly one is being played on that day. The API requires a
// description, so it is made from the category (and tournament) rather than
// asked for. A half-typed entry survives closing the sheet.
// ============================================================
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CoachVisibilityNote } from "@/components/CoachVisibilityNote";
import { toDateInput } from "@/components/mobile/quickActionsModel";
import { EXPENSE_CHIPS, parseAmount, tournamentsOn } from "@/components/mobile/quickEntryModel";
import { QuickChip, QuickFormError, QuickSheetFooter } from "@/components/mobile/QuickSheetParts";
import { useCreateFinanceEntry, useFinanceEntries, useFinanceSummary, usePlayerTournaments } from "@/hooks/api/queries";
import { DraftRestoredNotice } from "@/lib/drafts/DraftRestoredNotice";
import { draftKey, useFormDraft } from "@/lib/drafts/useFormDraft";
import { useT } from "@/lib/i18n";
import type { FinanceEntry, FinanceExpenseCategory } from "@/types";

const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "PLN", "CZK"];

interface ExpenseDraft {
  amount: string;
  category: FinanceExpenseCategory | "";
  /** "" = today / last used. */
  date: string;
  currency: string;
  /** null = not touched (link the obvious one); "" = linked to none. */
  tournamentId: string | null;
}

const EMPTY: ExpenseDraft = { amount: "", category: "", date: "", currency: "", tournamentId: null };

export function QuickExpense({ playerId, onSaved }: { playerId: string; onSaved: (entry: FinanceEntry) => void }) {
  const { t } = useT();
  const { data: entries = [] } = useFinanceEntries(playerId);
  const { data: summary } = useFinanceSummary(playerId);
  const { data: tournaments = [] } = usePlayerTournaments();
  const create = useCreateFinanceEntry();

  const [form, setForm] = useState<ExpenseDraft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const draft = useFormDraft<ExpenseDraft>(draftKey("quick-expense", playerId), form, setForm);
  const set = (patch: Partial<ExpenseDraft>) => setForm((f) => ({ ...f, ...patch }));

  const date = form.date || toDateInput(new Date());
  const lastExpense = [...entries]
    .filter((e) => (e.kind ?? "expense") === "expense")
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const currency = form.currency || lastExpense?.currency || summary?.currency || "EUR";
  const nearby = tournamentsOn(tournaments, date);
  const wanted = form.tournamentId ?? (nearby.length === 1 ? nearby[0].tournamentId : "");
  const linked = nearby.find((e) => e.tournamentId === wanted);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (create.isPending) return;
    const amount = parseAmount(form.amount);
    if (amount === null) return setError(t("quickEntry.expense.errors.amount"));
    if (!form.category) return setError(t("quickEntry.expense.errors.category"));
    setError(null);
    const label = t(`finance.category.${form.category}`);
    try {
      const res = await create.mutateAsync({
        playerId,
        data: {
          kind: "expense",
          category: form.category,
          description: linked ? `${label} — ${linked.tournament.name}` : label,
          amount,
          currency,
          date,
          ...(linked ? { tournamentId: linked.tournamentId } : {}),
        },
      });
      draft.clear();
      onSaved(res.data);
    } catch (err) {
      setError((err as { message?: string })?.message ?? t("quickEntry.expense.errors.save"));
    }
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

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="quick-expense-amount">{t("quickEntry.expense.amount")}</Label>
          <Input
            id="quick-expense-amount"
            inputMode="decimal"
            autoFocus
            autoComplete="off"
            value={form.amount}
            onChange={(e) => set({ amount: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quick-expense-currency">{t("quickEntry.expense.currency")}</Label>
          <Select value={currency} onValueChange={(v) => set({ currency: v })}>
            <SelectTrigger id="quick-expense-currency" className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([currency, ...CURRENCIES])].map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="block text-sm font-medium leading-none">{t("quickEntry.expense.category")}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("quickEntry.expense.category")}>
          {EXPENSE_CHIPS.map((c) => (
            <QuickChip key={c} selected={form.category === c} onClick={() => set({ category: c })}>
              {t(`finance.category.${c}`)}
            </QuickChip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="quick-expense-date">{t("quickEntry.expense.date")}</Label>
        <Input id="quick-expense-date" type="date" value={date} onChange={(e) => set({ date: e.target.value })} />
      </div>

      {nearby.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-sm font-medium leading-none">{t("quickEntry.expense.tournament")}</span>
          <div className="flex flex-wrap gap-2">
            {nearby.map((e) => (
              <QuickChip
                key={e.id}
                selected={linked?.id === e.id}
                onClick={() => set({ tournamentId: linked?.id === e.id ? "" : e.tournamentId })}
              >
                {e.tournament.name}
              </QuickChip>
            ))}
          </div>
        </div>
      )}

      <CoachVisibilityNote what="expense" />
      <QuickFormError message={error} />

      <QuickSheetFooter>
        <Button type="submit" size="lg" className="flex-1" disabled={create.isPending}>
          {create.isPending ? t("quickEntry.saving") : t("quickEntry.expense.submit")}
        </Button>
      </QuickSheetFooter>
    </form>
  );
}
