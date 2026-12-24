// Every route in App.tsx, for every role, at both sizes: allowed pages render,
// others are refused, nothing crashes or overflows. Phones are also measured at
// 320px and in Spanish.
import { t, person, relief } from "./harness.mjs";
import { call, login, DEMO, PASSWORD } from "./lib.mjs";
import { coveredByBar } from "./nav.mjs";

const ALL = ["player", "coach", "parent", "admin"];
export const ROUTES = [
  ["/dashboard", ALL], ["/dashboard/player", ["player"]], ["/dashboard/coach", ["coach"]], ["/dashboard/observer", ["parent"]], ["/dashboard/admin", ["admin"]],
  ["/profile", ALL], ["/calendar", ["player", "coach", "parent"]], ["/tournaments", ALL], ["/tournaments/:tid", ALL], ["/connections", ALL],
  ["/notifications", ALL], ["/notifications/settings", ALL], ["/child", ["parent"]], ["/stats", ["player"]], ["/matches", ["player"]], ["/equipment", ["player"]],
  ["/finance", ["player", "parent", "coach"]], ["/players", ["coach"]], ["/players/p1", ["coach"]], ["/teams", ["coach"]], ["/teams/:team", ["coach"]],
  ["/trainings", ["coach", "player"]], ["/session-builder", ["coach"]], ["/training-plans", ["coach", "player"]], ["/training-requests", ["player", "coach"]],
  ["/academy", ["player", "coach", "admin"]], ["/academy/members", ["coach", "admin"]], ["/academy/structure", ["coach", "admin"]], ["/academy/assignments", ["coach", "admin"]],
  ["/admin", ["player", "coach", "admin"]], ["/admin/users", ["coach", "admin"]], ["/admin/relationships", ["coach", "admin"]], ["/admin/alerts", ["admin"]],
  ["/no-such-page", ALL],
];

export async function routePass(records) {
  const coach = await login(DEMO.coach);
  const team = await call("POST", "/api/teams", { token: coach.token, body: { name: "Route squad" } });
  const list = await call("GET", "/api/tournaments", { token: coach.token });
  const tid = (Array.isArray(list.json?.data) ? list.json.data : list.json?.data?.items)?.[0]?.id;
  const ids = { ":tid": tid, ":team": team.json?.data?.id };

  for (const viewport of ["mobile", "desktop"]) {
    for (const role of ALL) {
      relief(1);
      const p = await person(role, viewport);
      await p.login(DEMO[role], PASSWORD);
      for (const [route, allowed] of ROUTES) {
        const path = route.replace(/:\w+/, (k) => ids[k] ?? "missing");
        relief();
        const rec = { who: role, viewport, route, allowed: allowed.includes(role) };
        try {
          const mark = p.mark();
          await p.goto(path);
          const seen = await p.inspect();
          Object.assign(rec, seen, p.since(mark));
          rec.denied_screen = /Access denied|don't have access|do not have access|not have permission/i.test(await p.page.locator("body").innerText());
          rec.shot = await p.shot(`route-${role}-${viewport}${route}`);
          if (viewport === "mobile") {
            rec.covered = await coveredByBar(p.page);
            await p.page.setViewportSize({ width: 320, height: 640 });
            await p.page.waitForTimeout(400);
            rec.overflow320 = (await p.inspect()).overflowX;
            if (rec.overflow320 > 2) rec.shot320 = await p.shot(`route320-${role}${route}`, false);
            await p.page.setViewportSize({ width: 390, height: 844 });
          }
        } catch (err) {
          rec.broken = String(err.message ?? err).split("\n").slice(0, 3).join(" ");
        }
        records.push(rec);
      }
      if (viewport === "mobile") {
        await p.page.evaluate(() => localStorage.setItem("tennisai_locale", "es"));
        for (const [route, allowed] of ROUTES.filter(([, a]) => a.includes(role))) {
          relief();
          const path = route.replace(/:\w+/, (k) => ids[k] ?? "missing");
          await p.goto(path);
          const seen = await p.inspect();
          if (seen.overflowX > 2 || seen.rawKeys.length || allowed.length === 0)
            records.push({ who: role, viewport: "mobile-es", route, allowed: true, overflowX: seen.overflowX, rawKeys: seen.rawKeys, text: seen.text.slice(0, 200), shot: await p.shot(`route-es-${role}${route}`, false) });
          if (route === "/dashboard") await p.shot(`es-dashboard-${role}`);
        }
      }
      await p.close();
    }
  }
  void t;
}
