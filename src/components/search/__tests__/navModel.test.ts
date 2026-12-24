// How each role's destinations are arranged, and that none of them got lost.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  accountItems, activeTabFor, isUnder, moreGroupsFor, navGroupsFor, navItems, sectionFor, tabsFor,
} from "@/components/search/navRegistry";
import { quickActionsFor } from "@/components/mobile/quickActionsModel";
import en from "@/locales/en.json";
import type { UserRole } from "@/types";

const ROLES: UserRole[] = ["player", "coach", "observer", "admin"];
const mine = (role: UserRole) => navItems.filter((i) => i.roles.includes(role)).map((i) => i.to).sort();
const paths = (groups: { items: { to: string }[] }[]) => groups.flatMap((g) => g.items.map((i) => i.to));

describe("the navigation model", () => {
  it("has the agreed bottom bar for each role", () => {
    const bar = (role: UserRole) => tabsFor(role).map((t) => t.to);
    expect(bar("player")).toEqual(["/dashboard", "/trainings", "/matches", "/equipment"]);
    expect(bar("coach")).toEqual(["/dashboard", "/players", "/trainings", "/calendar"]);
    expect(bar("observer")).toEqual(["/dashboard", "/child", "/calendar", "/tournaments"]);
    expect(bar("admin")).toEqual(["/dashboard", "/academy", "/connections", "/tournaments"]);
  });

  it.each(ROLES)("%s: the sidebar groups hold every destination exactly once", (role) => {
    expect(paths(navGroupsFor(role)).sort()).toEqual(mine(role));
  });

  it.each(ROLES)("%s: the bar plus More hold every destination, in at most five slots and More", (role) => {
    const bar = tabsFor(role).map((t) => t.to);
    expect([...bar, ...paths(moreGroupsFor(role))].sort()).toEqual(mine(role));
    // Four destinations, plus the quick-actions button where there is one, plus More.
    expect(bar.length + 1).toBeLessThanOrEqual(5);
    expect(bar.length + 1 + (quickActionsFor(role).length ? 1 : 0)).toBeLessThanOrEqual(6);
  });

  it.each(ROLES)("%s: every label exists", (role) => {
    for (const tab of tabsFor(role)) {
      expect((en.nav.tabs as Record<string, string>)[tab.labelKey.replace("nav.tabs.", "")]).toBeTruthy();
    }
    for (const group of navGroupsFor(role)) {
      if (group.id !== "home") expect((en.nav.groups as Record<string, string>)[group.id]).toBeTruthy();
    }
  });

  it("links related pages to each other, only where the role can open them", () => {
    const section = (role: UserRole, path: string) => sectionFor(role, path).map((i) => i.to);
    expect(section("player", "/training-plans")).toEqual(["/trainings", "/training-plans", "/training-requests"]);
    expect(section("coach", "/trainings")).toEqual(["/trainings", "/session-builder", "/training-plans", "/training-requests"]);
    expect(section("player", "/stats")).toEqual(["/matches", "/stats", "/tournaments"]);
    expect(section("coach", "/tournaments")).toEqual([]);
    expect(section("coach", "/teams/t1")).toEqual(["/players", "/teams"]);
    expect(section("player", "/finance")).toEqual([]);
  });

  it("lights the tab a page belongs to, and More for the rest", () => {
    expect(activeTabFor("player", "/dashboard/player")).toBe("/dashboard");
    expect(activeTabFor("player", "/training-requests")).toBe("/trainings");
    expect(activeTabFor("player", "/tournaments/abc")).toBe("/matches");
    expect(activeTabFor("coach", "/players/p1")).toBe("/players");
    expect(activeTabFor("coach", "/teams")).toBe("/players");
    expect(activeTabFor("observer", "/tournaments")).toBe("/tournaments");
    expect(activeTabFor("player", "/finance")).toBeNull();
    expect(activeTabFor("player", "/connections")).toBeNull();
  });

  it("leaves no route in App.tsx without a way to reach it", () => {
    const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const protectedPart = app.slice(app.indexOf("Protected dashboard routes"), app.indexOf("Catch-all"));
    const reachable = [...navItems, ...accountItems].map((i) => i.to);
    const orphans = [...protectedPart.matchAll(/<Route path="([^"]+)" element=\{(<Navigate)?/g)]
      .filter(([, path, redirect]) => !redirect && !reachable.some((to) => isUnder(path, to)))
      .map(([, path]) => path);
    expect(orphans).toEqual([]);
  });
});
