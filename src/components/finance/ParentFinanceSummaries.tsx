// The parent dashboard's finance card: each child's season costs where the
// child has shared them, and otherwise what to ask the child to do.
import { useFinanceSummary } from "@/hooks/api/queries";
import { useAccessInstruction } from "@/components/finance/NoFinanceAccess";
import { SeasonCosts } from "@/components/finance/SeasonCosts";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

interface Child {
  id: string;
  firstName: string;
  /** False when this parent may not read the child at all, so cannot be granted. */
  shareable: boolean;
}

function ChildCosts({ child }: { child: Child }) {
  const { t } = useT();
  const instruction = useAccessInstruction();
  const { data, error, isLoading, refetch } = useFinanceSummary(child.shareable ? child.id : "");
  const refused = !child.shareable || (error as { status?: number } | null)?.status === 403;

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{child.firstName}</h3>
      {refused ? (
        <p className="text-sm text-muted-foreground">{instruction(child.firstName, child.shareable)}</p>
      ) : error ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{t("states.load.finance")}</p>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>{t("states.retry")}</Button>
        </div>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">{t("states.loading")}</p>
      ) : (
        <SeasonCosts summary={data} />
      )}
    </section>
  );
}

export function ParentFinanceSummaries({ players }: { players: Child[] }) {
  return (
    <div className="space-y-5">
      {players.map((child) => (
        <ChildCosts key={child.id} child={child} />
      ))}
    </div>
  );
}
