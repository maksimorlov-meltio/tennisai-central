// What a parent sees when a player has not shared their money: exactly what to
// ask the player to do, or why asking would not help.
import { Lock } from "lucide-react";
import { useParentChildren } from "@/hooks/api/parent";
import { EmptyState } from "@/components/ui/shared";
import { useT } from "@/lib/i18n";

/** The sentence for one player. `shareable` is false when the player cannot grant it. */
export function useAccessInstruction() {
  const { t } = useT();
  return (name: string, shareable: boolean) =>
    shareable
      ? t("accountStatus.finance.ask", {
          name,
          page: t("finance.title"),
          tab: t("finance.tabs.access"),
          level: t("finance.access.level.view"),
          button: t("finance.access.grant"),
        })
      : t("accountStatus.finance.notGuardian", { name });
}

export function NoFinanceAccess({ player }: { player?: { id: string; firstName: string } }) {
  const { t } = useT();
  const instruction = useAccessInstruction();
  const { data: children, isLoading } = useParentChildren();
  if (isLoading) return null;
  // Only a child this parent may read can grant them anything.
  const shareable = !children || children.some((c) => c.id === player?.id);
  return (
    <EmptyState
      icon={<Lock className="h-6 w-6 text-muted-foreground" />}
      title={t("finance.noAccess.title")}
      description={instruction(player?.firstName ?? t("accountStatus.finance.yourChild"), shareable)}
    />
  );
}
