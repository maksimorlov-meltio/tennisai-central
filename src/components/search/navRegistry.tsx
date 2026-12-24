// ============================================================
// TennisAI — Dashboard destination registry
// ============================================================
//
// The single source of truth for "which routes exist, and which roles may
// open them". It was inlined in DashboardLayout.tsx and rendered only as the
// sidebar; the command palette needs exactly the same list, and a second copy
// of it would be a role-leak waiting to happen (a coach-only route added to
// the sidebar and forgotten here would be offered to players by search).
//
// So it lives here and BOTH consumers read it:
//   • src/layouts/DashboardLayout.tsx — the sidebar / mobile drawer
//   • src/components/search/searchIndex.ts — the command palette
//
// The `roles` on each entry are kept in step with the `allowedRoles` on the
// matching <RouteGuard> in App.tsx. Where they differ today this list is the
// stricter of the two (e.g. /connections has no guard but is not offered to
// admins), which is the safe direction: search can under-offer, never
// over-offer.

import {
  LayoutDashboard,
  Calendar,
  Trophy,
  Users,
  UserPlus,
  Wallet,
  Package,
  Bell,
  Shield,
  Dumbbell,
  Sparkles,
  User,
  Link2,
  AlertTriangle,
  Building2,
  BarChart3,
  ClipboardList,
  ListChecks,
} from "lucide-react";
import type { UserRole } from "@/types";

export interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ReactNode;
  roles: UserRole[];
  readOnly?: boolean;
}

// ─── Role-specific navigation per spec ───

export const navItems: NavItem[] = [
  // All roles
  { to: "/dashboard", labelKey: "dashboard.nav.dashboard", icon: <LayoutDashboard className="h-4 w-4" />, roles: ["player", "coach", "observer", "admin"] },
  // No /profile entry: the account menu at the bottom of the sidebar owns it,
  // where the avatar already implies "this is you".

  { to: "/child", labelKey: "parent.nav", icon: <User className="h-4 w-4" />, roles: ["observer"] },

  // Player nav
  { to: "/calendar", labelKey: "dashboard.nav.calendar", icon: <Calendar className="h-4 w-4" />, roles: ["player", "coach", "observer"] },
  { to: "/tournaments", labelKey: "dashboard.nav.tournaments", icon: <Trophy className="h-4 w-4" />, roles: ["player", "coach", "observer", "admin"] },
  { to: "/matches", labelKey: "dashboard.nav.matches", icon: <ClipboardList className="h-4 w-4" />, roles: ["player"] },
  { to: "/stats", labelKey: "dashboard.nav.stats", icon: <BarChart3 className="h-4 w-4" />, roles: ["player"] },
  { to: "/equipment", labelKey: "dashboard.nav.equipment", icon: <Package className="h-4 w-4" />, roles: ["player"] },
  { to: "/finance", labelKey: "dashboard.nav.finance", icon: <Wallet className="h-4 w-4" />, roles: ["player", "observer", "coach"] },

  // Coach nav
  { to: "/players", labelKey: "dashboard.nav.players", icon: <Users className="h-4 w-4" />, roles: ["coach"] },
  { to: "/teams", labelKey: "dashboard.nav.teams", icon: <Shield className="h-4 w-4" />, roles: ["coach"] },
  { to: "/trainings", labelKey: "dashboard.nav.trainings", icon: <Dumbbell className="h-4 w-4" />, roles: ["coach", "player"] },
  { to: "/training-plans", labelKey: "dashboard.nav.trainingPlans", icon: <ListChecks className="h-4 w-4" />, roles: ["coach", "player"] },
  { to: "/session-builder", labelKey: "dashboard.nav.sessionBuilder", icon: <Sparkles className="h-4 w-4" />, roles: ["coach"] },
  // The player side of training requests exists too — without the role here it
  // was reachable only by typing the URL.
  { to: "/training-requests", labelKey: "dashboard.nav.trainingRequests", icon: <UserPlus className="h-4 w-4" />, roles: ["coach", "player"] },

  { to: "/academy", labelKey: "dashboard.nav.academy", icon: <Building2 className="h-4 w-4" />, roles: ["player", "coach", "admin"] },

  // Shared — a coach lives in Connections (that's how players get attached).
  { to: "/connections", labelKey: "dashboard.nav.connections", icon: <Link2 className="h-4 w-4" />, roles: ["player", "coach", "observer", "admin"] },
  { to: "/notifications", labelKey: "dashboard.nav.notifications", icon: <Bell className="h-4 w-4" />, roles: ["player", "coach", "observer", "admin"] },

  // Admin nav
  { to: "/admin/alerts", labelKey: "dashboard.nav.adminAlerts", icon: <AlertTriangle className="h-4 w-4" />, roles: ["admin"] },

  // No Settings entry: the page is a stub for every role. The settings that do
  // exist live where they are used — account details in Profile, alert
  // preferences in Notifications, theme in the switch below.
];

/**
 * Destinations that are deliberately absent from the sidebar because the
 * account menu at its foot owns them — but which a user searching for
 * "profile" or "notification settings" plainly expects to find.
 *
 * The role rules mirror that menu exactly: it hides Profile for admins (they
 * have no athlete profile to keep), and shows notification settings to
 * everyone. Neither route carries an `allowedRoles` guard in App.tsx, so this
 * list can only ever be *stricter* than what the router would allow.
 */
export const accountItems: NavItem[] = [
  { to: "/profile", labelKey: "dashboard.nav.profile", icon: <User className="h-4 w-4" />, roles: ["player", "coach", "observer"] },
  { to: "/notifications/settings", labelKey: "dashboard.account.notificationSettings", icon: <Bell className="h-4 w-4" />, roles: ["player", "coach", "observer", "admin"] },
];

/** Every destination the palette may offer, before the role filter. */
export const searchableDestinations: NavItem[] = [...navItems, ...accountItems];

/**
 * Does `role` have a way into `to`?
 *
 * The palette uses this for more than the destination list: whether to search
 * connected players at all is "can this role open /players", asked of the same
 * array the sidebar renders, rather than a second `role === "coach"` written
 * out somewhere it can drift.
 */
export function roleCanAccess(role: UserRole, to: string): boolean {
  return searchableDestinations.some((item) => item.to === to && item.roles.includes(role));
}

// ─── How those destinations are arranged ───
//
// Nothing below adds a destination. It says where each entry of `navItems`
// sits: under which heading (desktop sidebar and the phone's "More" sheet),
// which four or fewer are on the phone's bottom bar, and which pages are
// close enough relatives to link to each other at the top of the page.

export interface NavGroup {
  id: "home" | "matches" | "training" | "season" | "people" | "players" | "child" | "academy" | "system";
  items: NavItem[];
}

type GroupSpec = [NavGroup["id"], string[]];

const GROUPS: Record<UserRole, GroupSpec[]> = {
  player: [
    ["home", ["/dashboard", "/notifications"]],
    ["matches", ["/matches", "/stats", "/tournaments"]],
    ["training", ["/trainings", "/training-plans", "/training-requests"]],
    ["season", ["/calendar", "/equipment", "/finance"]],
    ["people", ["/connections", "/academy"]],
  ],
  coach: [
    ["home", ["/dashboard", "/notifications"]],
    ["players", ["/players", "/teams", "/connections", "/academy"]],
    ["training", ["/trainings", "/session-builder", "/training-plans", "/training-requests"]],
    ["season", ["/calendar", "/tournaments", "/finance"]],
  ],
  observer: [
    ["home", ["/dashboard", "/notifications"]],
    ["child", ["/child", "/connections"]],
    ["season", ["/calendar", "/tournaments", "/finance"]],
  ],
  admin: [
    ["home", ["/dashboard", "/notifications"]],
    ["academy", ["/academy", "/connections"]],
    ["season", ["/tournaments"]],
    ["system", ["/admin/alerts"]],
  ],
};

export interface NavTab {
  to: string;
  /** Shorter than the sidebar's label: it has a fifth of a phone to fit in. */
  labelKey: string;
  icon: React.ReactNode;
}

/**
 * The phone's bottom bar, left to right. "More" is added by the bar itself, and
 * the quick-actions button sits in the middle for the roles that have one.
 */
const TABS: Record<UserRole, [to: string, labelKey: string][]> = {
  player: [["/dashboard", "home"], ["/trainings", "training"], ["/matches", "matches"], ["/equipment", "gear"]],
  coach: [["/dashboard", "home"], ["/players", "players"], ["/trainings", "training"], ["/calendar", "calendar"]],
  observer: [["/dashboard", "home"], ["/child", "child"], ["/calendar", "calendar"], ["/tournaments", "tournaments"]],
  admin: [["/dashboard", "home"], ["/academy", "academy"], ["/connections", "connections"], ["/tournaments", "tournaments"]],
};

/** Related pages that link to each other across the top on a phone. */
const SECTIONS: string[][] = [
  ["/trainings", "/session-builder", "/training-plans", "/training-requests"],
  ["/matches", "/stats", "/tournaments"],
  ["/players", "/teams"],
];

/** Is `pathname` the page `to`, or one beneath it? */
export function isUnder(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function itemFor(role: UserRole, to: string): NavItem | undefined {
  return navItems.find((item) => item.to === to && item.roles.includes(role));
}

export function navGroupsFor(role: UserRole): NavGroup[] {
  return GROUPS[role].map(([id, paths]) => ({
    id,
    items: paths.flatMap((to) => itemFor(role, to) ?? []),
  }));
}

export function tabsFor(role: UserRole): NavTab[] {
  return TABS[role].flatMap(([to, label]) => {
    const item = itemFor(role, to);
    return item ? [{ to, labelKey: `nav.tabs.${label}`, icon: item.icon }] : [];
  });
}

/** The groups without what is already on the bottom bar: the "More" sheet. */
export function moreGroupsFor(role: UserRole): NavGroup[] {
  const onBar = new Set(tabsFor(role).map((tab) => tab.to));
  return navGroupsFor(role)
    .map((group) => ({ ...group, items: group.items.filter((item) => !onBar.has(item.to)) }))
    .filter((group) => group.items.length > 0);
}

/** The related pages of `pathname`, or none when it has no relatives this role can open. */
export function sectionFor(role: UserRole, pathname: string): NavItem[] {
  const section = SECTIONS.find((paths) => paths.some((to) => isUnder(pathname, to)));
  const items = (section ?? []).flatMap((to) => itemFor(role, to) ?? []);
  return items.length > 1 && items.some((item) => isUnder(pathname, item.to)) ? items : [];
}

/** The bottom-bar tab that stands for `pathname`; null means "More" does. */
export function activeTabFor(role: UserRole, pathname: string): string | null {
  const tabs = tabsFor(role);
  const direct = tabs.find((tab) => isUnder(pathname, tab.to));
  if (direct) return direct.to;
  const relatives = new Set(sectionFor(role, pathname).map((item) => item.to));
  return tabs.find((tab) => relatives.has(tab.to))?.to ?? null;
}
