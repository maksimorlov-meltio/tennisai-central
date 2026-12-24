// "What to work on", for the player. Rules over what they logged — not AI, and
// it says so. Mount it on the player's own dashboard with their user id.
import { Target } from "lucide-react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { ErrorState, LoadingState } from "@/components/ui/shared";
import { useFocus } from "@/hooks/api/focus";
import { useT } from "@/lib/i18n";
import { itemEvidence, itemTitle, missingText } from "./focusText";

export function FocusCard({ playerId }: { playerId: string }) {
  const { t } = useT();
  const { data, isLoading, error, refetch } = useFocus(playerId);

  return (
    <section aria-label={t("focus.card.title")}>
      <DashboardCard title={t("focus.card.title")} icon={<Target className="h-4 w-4 text-primary" />}>
        {isLoading ? (
          <LoadingState className="py-0" rows={2} />
        ) : error || !data ? (
          <ErrorState className="py-4" error={error} message={t("focus.card.error")} onRetry={() => void refetch()} />
        ) : (
          <div className="space-y-3">
            {data.items.length === 0 && (
              <p className="text-sm text-foreground">
                {t(data.status === "too_little_data" ? "focus.card.tooLittle" : "focus.card.nothing")}
              </p>
            )}
            {data.items.length > 0 && (
              <ul className="divide-y divide-border">
                {data.items.map((item) => (
                  <li key={`${item.code}-${item.tag ?? ""}`} className="py-2 first:pt-0 last:pb-0">
                    <p className="text-sm font-medium text-foreground">{itemTitle(t, item, "player")}</p>
                    <p className="break-words text-sm text-foreground">{itemEvidence(t, item, "player")}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(`focus.player.items.${item.code}.next`)}
                      {item.confidence === "low" && ` ${t("focus.card.early")}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {data.missing.length > 0 && (
              <div>
                <p className="text-xs font-medium text-foreground">{t("focus.card.logNext")}</p>
                <ul className="list-disc pl-4 text-xs text-muted-foreground">
                  {data.missing.map((m) => (
                    <li key={m.code}>{missingText(t, m, "player")}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="border-t border-border pt-2 text-xs text-muted-foreground">{t("focus.card.how")}</p>
          </div>
        )}
      </DashboardCard>
    </section>
  );
}
