// One season's costs for the dashboard cards: the main currency by category,
// and every other currency named beside it. Amounts are never added across
// currencies.
import { useT } from "@/lib/i18n";
import type { FinanceSummary } from "@/types";

export function SeasonCosts({ summary }: { summary: FinanceSummary | undefined }) {
  const { t, formatCurrency } = useT();
  const spent = (summary?.perCurrency ?? []).filter((b) => b.expenses > 0);
  const main = spent.find((b) => b.currency === summary?.currency) ?? spent[0];
  const season = summary?.season?.label ?? "";

  if (!main) {
    return <p className="py-4 text-center text-sm text-muted-foreground">{t("accountStatus.finance.noCosts", { season })}</p>;
  }

  const others = spent.filter((b) => b !== main);
  return (
    <div className="space-y-3">
      {Object.entries(main.byCategory)
        .sort((a, b) => b[1] - a[1])
        .map(([category, amount]) => (
          <div key={category} className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{t(`finance.category.${category}`)}</p>
            <p className="text-sm font-semibold text-foreground">{formatCurrency(amount, main.currency)}</p>
          </div>
        ))}
      <div className="flex items-center justify-between gap-3 border-t border-border pt-2">
        <p className="text-sm font-medium text-foreground">
          {others.length ? t("accountStatus.finance.totalIn", { currency: main.currency }) : t("dashboard.common.financeTotal")}
        </p>
        <p className="text-sm font-bold text-foreground">{formatCurrency(main.expenses, main.currency)}</p>
      </div>
      {others.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {t("accountStatus.finance.alsoSpent", {
            list: others.map((b) => formatCurrency(b.expenses, b.currency)).join(", "),
          })}
        </p>
      )}
    </div>
  );
}
