// The phone's way around: up to four destinations and "More", under the thumb
// on every screen. Roles with quick actions get that button in the middle.

import { MoreHorizontal, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { QuickActions } from "@/components/mobile/QuickActions";
import { quickActionsFor } from "@/components/mobile/quickActionsModel";
import { activeTabFor, tabsFor, type NavTab } from "@/components/search/navRegistry";
import { NavBadge, type NavBadgeCounts } from "@/components/navigation/badges";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

const SLOT =
  "relative flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium leading-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const slotState = (active: boolean) => (active ? "font-semibold text-primary" : "text-muted-foreground");
/** The pill behind the icon: "you are here" reads without relying on colour alone. */
const iconState = (active: boolean) =>
  cn("flex h-7 w-12 items-center justify-center rounded-full [&>svg]:h-5 [&>svg]:w-5", active && "bg-primary/15");

export function BottomNav({
  role,
  pathname,
  counts,
  moreOpen,
  onMore,
}: {
  role: UserRole;
  pathname: string;
  counts: NavBadgeCounts;
  moreOpen: boolean;
  onMore: () => void;
}) {
  const { t } = useT();
  const tabs = tabsFor(role);
  const active = activeTabFor(role, pathname);
  const hasQuickActions = quickActionsFor(role).length > 0;

  const renderTab = (tab: NavTab) => {
    const isActive = !moreOpen && active === tab.to;
    return (
      <Link key={tab.to} to={tab.to} aria-current={isActive ? "page" : undefined} className={cn(SLOT, slotState(isActive))}>
        <span className={iconState(isActive)}>{tab.icon}</span>
        <span className="max-w-full truncate">{t(tab.labelKey)}</span>
        <NavBadge to={tab.to} counts={counts} className="absolute left-1/2 top-1 ml-2" />
      </Link>
    );
  };
  const moreActive = moreOpen || active === null;

  return (
    <nav
      data-testid="bottom-nav"
      aria-label={t("nav.tabs.aria")}
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] md:hidden"
    >
      {tabs.slice(0, 2).map(renderTab)}
      {hasQuickActions && (
        <QuickActions
          trigger={
            <button type="button" aria-label={t("nav.tabs.logAria")} className={cn(SLOT, "font-semibold text-foreground")}>
              <span className="flex h-9 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Plus className="h-5 w-5" />
              </span>
              <span className="max-w-full truncate">{t("nav.tabs.log")}</span>
            </button>
          }
        />
      )}
      {tabs.slice(2).map(renderTab)}
      <button type="button" onClick={onMore} aria-expanded={moreOpen} aria-haspopup="dialog" className={cn(SLOT, slotState(moreActive))}>
        <span className={iconState(moreActive)}>
          <MoreHorizontal />
        </span>
        <span className="max-w-full truncate">{t("nav.tabs.more")}</span>
      </button>
    </nav>
  );
}
