// Phone only: the pages that belong together (training, matches, players) link
// to each other across the top, so one bottom tab reaches all of them.

import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { isUnder, sectionFor } from "@/components/search/navRegistry";
import { NavBadge, type NavBadgeCounts } from "@/components/navigation/badges";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

export function SectionNav({ role, pathname, counts }: { role: UserRole; pathname: string; counts: NavBadgeCounts }) {
  const { t } = useT();
  const items = sectionFor(role, pathname);
  const current = useRef<HTMLAnchorElement>(null);
  // A long strip (four training pages, in Spanish) scrolls sideways; keep the
  // page you are on inside it. jsdom has no scrollIntoView, hence the `?.`.
  useEffect(() => {
    current.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [pathname]);
  if (items.length === 0) return null;
  return (
    <nav aria-label={t("nav.tabs.sectionAria")} className="-mx-4 -mt-4 mb-4 flex gap-2 overflow-x-auto border-b border-border px-4 py-2 md:hidden">
      {items.map((item) => {
        const active = isUnder(pathname, item.to);
        return (
          <Link
            key={item.to}
            ref={active ? current : undefined}
            to={item.to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-medium touch-manipulation",
              active ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border text-muted-foreground",
            )}
          >
            {t(item.labelKey)}
            <NavBadge to={item.to} counts={counts} />
          </Link>
        );
      })}
    </nav>
  );
}
