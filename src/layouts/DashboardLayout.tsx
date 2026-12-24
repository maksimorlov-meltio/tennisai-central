import { Outlet, Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/auth/AuthContext";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
  DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { OnboardingDialog } from "@/components/onboarding/OnboardingDialog";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { RoleBadge, ReadOnlyBadge } from "@/components/ui/shared";
import {
  Bell,
  LogOut,
  User,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeftOpen,
  Globe,
} from "lucide-react";
import { cn } from "@/lib/utils";
// One registry says which destinations a role has and how they are arranged;
// the sidebar, the phone's bottom bar, "More" and the command palette read it.
import { isUnder, navGroupsFor } from "@/components/search/navRegistry";
import { BottomNav } from "@/components/navigation/BottomNav";
import { MoreSheet } from "@/components/navigation/MoreSheet";
import { SectionNav } from "@/components/navigation/SectionNav";
import { NavBadge, type NavBadgeCounts } from "@/components/navigation/badges";
import { needsReview } from "@/lib/training/trainingView";
import { CommandPalette } from "@/components/search/CommandPalette";
import { SearchTrigger, SearchTriggerIcon } from "@/components/search/SearchTrigger";

/** Remembers the collapsed nav across reloads. */
const NAV_COLLAPSED_KEY = "tennisai:navCollapsed";

/** Display-name key per supported locale, for the account-menu language switcher. */
const LOCALE_LABEL_KEY: Record<Locale, string> = {
  en: "language.english",
  es: "language.spanish",
};
import { Button } from "@/components/ui/button";
import { useState, useMemo, useEffect, useRef } from "react";
import { useNotifications, useTrainings } from "@/hooks/api/queries";
import { useT, SUPPORTED_LOCALES, type Locale } from "@/lib/i18n";

export function DashboardLayout() {
  const { t, locale, setLocale } = useT();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Collapsing the nav hands the whole width to the current page. Remembered
  // across reloads so a user who works collapsed isn't re-expanded every visit.
  const [navCollapsed, setNavCollapsed] = useState(
    () => typeof localStorage !== "undefined" && localStorage.getItem(NAV_COLLAPSED_KEY) === "true",
  );
  const applyNavCollapsed = (next: boolean) => {
    setNavCollapsed(next);
    try { localStorage.setItem(NAV_COLLAPSED_KEY, String(next)); } catch { /* private mode — collapse still works, just isn't remembered */ }
  };

  // The nav opens and closes only when asked. It used to hide itself as soon as
  // a destination was chosen, to hand the page the full width — but that turned
  // a deliberate setting into one you had to keep restoring, so navigating now
  // leaves the sidebar exactly as it was found.
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusToMenu = useRef(false);
  const toggleNav = () => {
    // Collapsing unmounts the sidebar, and the button doing it lives inside.
    // Without this a keyboard user is dumped on <body> with no way back, so
    // focus follows the control over to its expanded counterpart.
    if (!navCollapsed) returnFocusToMenu.current = true;
    applyNavCollapsed(!navCollapsed);
  };
  useEffect(() => {
    if (navCollapsed && returnFocusToMenu.current) {
      returnFocusToMenu.current = false;
      expandButtonRef.current?.focus();
    }
  }, [navCollapsed]);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  // The phone's "More" sheet. A real dialog, so Escape, focus and scroll lock
  // come with it. Any navigation closes it, however it was started.
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => setMoreOpen(false), [location.pathname]);

  const [searchOpen, setSearchOpen] = useState(false);
  const handleSearchOpenChange = (next: boolean) => {
    setSearchOpen(next);
    if (next) setMoreOpen(false);
  };
  const openSearch = () => handleSearchOpenChange(true);

  // Auto-open the first-run onboarding questionnaire for accounts that haven't done it.
  useEffect(() => {
    if (user && !user.onboardingCompletedAt) setOnboardingOpen(true);
  }, [user]);
  const role = user?.role ?? "player";
  const isObserver = role === "observer";

  const { data: trainings = [] } = useTrainings();
  const unreviewedCount = useMemo(() => {
    if (role !== "coach") return 0;
    const now = new Date();
    return trainings.filter((t) => needsReview(t, now)).length;
  }, [trainings, role]);

  // Same badge treatment as unreviewed trainings, so an unread alert is
  // visible from anywhere in the app.
  const { data: notifications = [] } = useNotifications(user?.id ?? "");
  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const counts: NavBadgeCounts = { "/trainings": unreviewedCount, "/notifications": unreadNotificationCount };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const renderSidebar = () => (
    <>
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border pl-6 pr-2">
        <span className="text-lg font-bold tracking-tight text-foreground">TennisAI</span>
        <RoleBadge role={role} />
        {isObserver && <ReadOnlyBadge />}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleNav}
          title={t("dashboard.nav.collapse")}
          aria-label={t("dashboard.nav.collapse")}
          className="ml-auto h-7 w-7 text-muted-foreground hover:text-foreground coarse:min-h-11 coarse:min-w-11"
        >
          <PanelLeftClose className="h-4 w-4" />
        </Button>
      </div>
      {/* The discoverable half of the palette. Above the nav rather than in it,
          because it reaches everything below and more — and shrink-0 so it
          can't be squeezed out when the nav underneath starts scrolling. */}
      <div className="shrink-0 px-4 pt-4">
        <SearchTrigger onClick={openSearch} />
      </div>
      {/* Scrolls rather than clipping: the sidebar is one screen high, and on a
          short window the list would otherwise be cut off with no way to reach
          the end of it. min-h-0 lets a flex child actually shrink to allow it. */}
      <nav aria-label={t("dashboard.nav.menu")} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        {navGroupsFor(role).map((group) => (
          <div key={group.id} role="group" aria-labelledby={group.id === "home" ? undefined : `nav-${group.id}`} className="flex flex-col gap-0.5">
            {group.id !== "home" && (
              <p id={`nav-${group.id}`} className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t(`nav.groups.${group.id}`)}
              </p>
            )}
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                // NOT `end` for /dashboard: that path immediately redirects to a
                // role dashboard (/dashboard/coach etc.), so an exact match meant
                // NO nav item was ever highlighted on the page users land on.
                end={false}
                className={({ isActive }) =>
                  cn(
                    // Each link's OWN background, cross-fading in place, not a
                    // shared element sliding down past every row between them.
                    "relative flex items-center gap-3 rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-120 touch-manipulation coarse:min-h-11",
                    isActive
                      ? "bg-primary/10 font-semibold text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )
                }
              >
                {/* The icon reacts once, on becoming active, then settles: the
                    class is only present while the route matches. */}
                <span className={cn("inline-flex shrink-0", isUnder(location.pathname, item.to) && "icon-activate")}>
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1">{t(item.labelKey)}</span>
                <NavBadge to={item.to} counts={counts} />
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Account menu — the avatar row IS the button. Profile used to be a nav
          item; it now lives behind this, next to the identity it belongs to. */}
      <div className="mt-auto shrink-0 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2 text-left transition-colors touch-manipulation hover:bg-accent data-[state=open]:bg-accent coarse:min-h-11"
                aria-label={t("dashboard.account.menuAria")}
              >
                <PlayerAvatar
                  userId={user?.id}
                  firstName={user?.firstName}
                  lastName={user?.lastName}
                  version={user?.photoUpdatedAt ?? null}
                  hasPhoto={Boolean(user?.photoId)}
                  className="h-8 w-8 shrink-0"
                  fallbackClassName="bg-primary text-xs text-primary-foreground"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{user?.firstName} {user?.lastName}</span>
                  <span className="block truncate text-xs capitalize text-muted-foreground">{t(`dashboard.role.${role}`)}</span>
                </span>
                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-[13rem]">
              <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
                {user?.email}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {role !== "admin" && (
                <DropdownMenuItem onSelect={() => navigate("/profile")} className="gap-2">
                  <User className="h-4 w-4" /> {t("dashboard.nav.profile")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => navigate("/notifications/settings")} className="gap-2">
                <Bell className="h-4 w-4" /> {t("dashboard.account.notificationSettings")}
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2">
                  <Globe className="h-4 w-4" /> {t("dashboard.account.language")}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup value={locale} onValueChange={(next) => setLocale(next as Locale)}>
                    {SUPPORTED_LOCALES.map((code) => (
                      <DropdownMenuRadioItem key={code} value={code}>
                        {t(LOCALE_LABEL_KEY[code])}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleLogout} className="gap-2">
                <LogOut className="h-4 w-4" /> {t("dashboard.actions.logout")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ThemeToggle />
        </div>
      </div>
    </>
  );

  return (
    // NO COURT BEHIND THE APP, deliberately. A coach reads a session plan or a
    // roster on these pages for an hour at a time. The court belongs to the
    // signed-out pages, and a test holds it there
    // (src/components/courts/__tests__/courtBackdropMounts.test.ts).
    <div className="relative flex min-h-screen bg-background">
      {/* First-run, role-based onboarding questionnaire (empty new accounts). */}
      {user && <OnboardingDialog user={user} open={onboardingOpen} onOpenChange={setOnboardingOpen} />}

      {/* Global search. Mounted here so Ctrl/⌘+K works on every dashboard page;
          its data hooks live inside the dialog and only run once it's open. */}
      <CommandPalette open={searchOpen} onOpenChange={handleSearchOpenChange} />

      {/* Desktop sidebar. Sticky, so it stays put while a long page scrolls.
          Collapsed → not rendered at all, so the page gets the full width. */}
      {!navCollapsed && (
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col self-start overflow-hidden border-r border-border bg-card md:flex">
          {renderSidebar()}
        </aside>
      )}

      {/* Main content.
          `overflow-y-auto` is md-and-up only. On a phone this element is the
          ancestor of the header below, and an `overflow: auto` ancestor
          silently disables `position: sticky` on everything inside it. */}
      <main className="min-w-0 flex-1 md:overflow-y-auto">
        {/* The phone header: search and alerts. Navigation is at the bottom. */}
        <div className="sticky top-0 z-40 flex min-h-14 items-center justify-between gap-2 border-b border-border bg-background/95 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-lg font-bold text-foreground">TennisAI</span>
            <RoleBadge role={role} />
          </div>
          <div className="flex items-center">
            <SearchTriggerIcon onClick={openSearch} />
            <Button variant="ghost" size="icon" asChild className="relative">
              <Link to="/notifications" aria-label={t("dashboard.nav.notifications")}>
                <Bell className="h-5 w-5" />
                <NavBadge to="/notifications" counts={counts} className="absolute right-0 top-0.5" />
              </Link>
            </Button>
          </div>
        </div>
        {/* 24px of gutter either side costs a phone 13% of its width. 16px
            below sm, the original 24 from sm up. The bottom pad clears the
            home indicator on a notched device. */}
        {/* The extra bottom pad on a phone is the height of the bottom bar, so
            the last row of any page can be scrolled clear of it. */}
        <div className="p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6 sm:pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6">
          <SectionNav role={role} pathname={location.pathname} counts={counts} />
          {/* The only way back once the nav is hidden. Inline (not floating) so
              it can never sit on top of page content, and focus lands here the
              moment the sidebar it replaces unmounts. */}
          {navCollapsed && (
            // Search rides alongside it: collapsing the sidebar takes the
            // search row with it, and the header's icon is phone-only, so
            // without this the only way to search is to un-collapse the nav
            // the user deliberately collapsed.
            <div className="mb-4 hidden items-center gap-2 md:flex">
              <Button
                ref={expandButtonRef}
                variant="outline"
                size="sm"
                onClick={toggleNav}
                className="gap-2"
                aria-label={t("dashboard.nav.expand")}
              >
                <PanelLeftOpen className="h-4 w-4" />
                {t("dashboard.nav.menu")}
              </Button>
              <SearchTriggerIcon onClick={openSearch} />
            </div>
          )}
          {/* Keyed on the path so React remounts this wrapper per route and the
              fade replays. Opacity only — no movement, so it can't fight the
              browser's scroll restoration or nudge content under the cursor. */}
          <div key={location.pathname} className="animate-fade-in-soft">
            <Outlet />
          </div>
        </div>
      </main>

      <BottomNav role={role} pathname={location.pathname} counts={counts} moreOpen={moreOpen} onMore={() => setMoreOpen(true)} />
      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        role={role}
        pathname={location.pathname}
        counts={counts}
        name={`${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim()}
        onLogout={handleLogout}
      />
    </div>
  );
}
