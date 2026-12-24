// Everything that is not on the bottom bar, one tap away, under headings.

import { Bell, LogOut, User } from "lucide-react";
import { Link } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { accountItems, isUnder, moreGroupsFor } from "@/components/search/navRegistry";
import { NavBadge, type NavBadgeCounts } from "@/components/navigation/badges";
import { SUPPORTED_LOCALES, useT, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

const LANGUAGE_KEY: Record<Locale, string> = { en: "language.english", es: "language.spanish" };

const TILE =
  "flex min-h-12 items-center gap-2 border border-border px-3 py-2 text-left text-sm font-medium leading-tight touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const tileState = (active: boolean) => (active ? "border-primary bg-primary/10 font-semibold text-primary" : "bg-card text-foreground");

export function MoreSheet({
  open,
  onOpenChange,
  role,
  pathname,
  counts,
  name,
  onLogout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: UserRole;
  pathname: string;
  counts: NavBadgeCounts;
  name: string;
  onLogout: () => void;
}) {
  const { t, locale, setLocale } = useT();
  const account = accountItems.filter((item) => item.roles.includes(role));
  // The longest match only: /notifications/settings must not also light Notifications.
  const paths = [...moreGroupsFor(role).flatMap((g) => g.items), ...account].map((item) => item.to);
  const current = paths.filter((to) => isUnder(pathname, to)).sort((a, b) => b.length - a.length)[0];

  const tile = (to: string, label: string, icon: React.ReactNode) => (
    <li key={to} className="min-w-0">
      <Link
        to={to}
        onClick={() => onOpenChange(false)}
        aria-current={current === to ? "page" : undefined}
        className={cn(TILE, tileState(current === to))}
      >
        <span className="shrink-0">{icon}</span>
        <span className="min-w-0 flex-1 break-words">{label}</span>
        <NavBadge to={to} counts={counts} />
      </Link>
    </li>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] p-4 md:hidden">
        <SheetTitle>{t("nav.tabs.more")}</SheetTitle>
        <SheetDescription className="truncate">
          {name} · {t(`common.role.${role}`)}
        </SheetDescription>
        <div className="mt-3 space-y-3">
          {moreGroupsFor(role).map((group) => (
            <section key={group.id} aria-labelledby={`more-${group.id}`}>
              {group.id !== "home" && (
                <h3 id={`more-${group.id}`} className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t(`nav.groups.${group.id}`)}
                </h3>
              )}
              <ul className={cn("grid gap-2", group.items.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
                {group.items.map((item) => tile(item.to, t(item.labelKey), item.icon))}
              </ul>
            </section>
          ))}
          <section aria-labelledby="more-account">
            <h3 id="more-account" className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("nav.groups.account")}
            </h3>
            <ul className="grid grid-cols-2 gap-2">
              {account.map((item) =>
                tile(
                  item.to,
                  t(item.labelKey),
                  item.to === "/profile" ? <User className="h-4 w-4" /> : <Bell className="h-4 w-4" />,
                ),
              )}
            </ul>
            <div className="mt-2 flex items-center gap-2">
              <div role="group" aria-label={t("dashboard.account.language")} className="flex flex-1 gap-2">
                {SUPPORTED_LOCALES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={locale === code}
                    onClick={() => setLocale(code)}
                    className={cn(TILE, "flex-1 justify-center", tileState(locale === code))}
                  >
                    {t(LANGUAGE_KEY[code])}
                  </button>
                ))}
              </div>
              <ThemeToggle />
            </div>
            <Button variant="outline" className="mt-2 h-12 w-full gap-2" onClick={onLogout}>
              <LogOut className="h-4 w-4" /> {t("dashboard.actions.logout")}
            </Button>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
