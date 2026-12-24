// Open every navigation item and every account-menu item, the way a user does.
import { t } from "./harness.mjs";

const mainText = (p) => p.page.locator("main").innerText().catch(() => "");

async function openDrawer(p) {
  if (p.viewport !== "mobile") return p.page.locator("aside").first();
  const drawer = p.page.locator('[role="dialog"][aria-modal="true"] aside');
  if (!(await drawer.isVisible().catch(() => false))) await p.page.getByRole("button", { name: t("dashboard.nav.menu"), exact: true }).click();
  await drawer.waitFor();
  return drawer;
}

async function record(p, records, info, mark, settle) {
  const seen = await p.inspect();
  const net = p.since(mark);
  const shot = await p.shot(`nav-${p.label}-${p.viewport}-${info.item}`);
  records.push({ who: p.label, viewport: p.viewport, ...info, settle, ...seen, ...net, shot });
}

export async function navPass(p, records, meta) {
  const { page } = p;
  await p.goto("/dashboard");
  let sidebar = await openDrawer(p);
  const items = await sidebar.locator("nav a").evaluateAll((as) => as.map((a) => ({ href: a.getAttribute("href"), label: a.innerText.trim().replace(/\s+/g, " ") })));
  // Which items are below the fold of the menu?
  const fold = await sidebar.locator("nav").evaluate((n) => {
    const box = n.getBoundingClientRect();
    return { scrolls: n.scrollHeight > n.clientHeight + 1, visibleHeight: Math.round(n.clientHeight), fullHeight: n.scrollHeight, hidden: [...n.querySelectorAll("a")].filter((a) => a.getBoundingClientRect().bottom > box.bottom + 1).map((a) => a.innerText.trim()) };
  });
  meta.push({ who: p.label, viewport: p.viewport, items, fold, menuShot: await p.shot(`menu-${p.label}-${p.viewport}`, false) });
  if (p.viewport === "mobile") await page.keyboard.press("Escape");

  const links = new Set();
  for (const [i, item] of items.entries()) {
    const info = { kind: "nav", item: `${String(i).padStart(2, "0")}${item.href}`, label: item.label, href: item.href };
    try {
      p.newIp();
      const mark = p.mark();
      const before = new URL(page.url()).pathname;
      sidebar = await openDrawer(p);
      await sidebar.locator(`nav a[href="${item.href}"]`).click();
      const settle = await p.settle();
      const after = new URL(page.url()).pathname;
      const drawerStillOpen = p.viewport === "mobile" && (await page.locator('[role="dialog"][aria-modal="true"] aside').isVisible().catch(() => false));
      await record(p, records, { ...info, routeChanged: before !== after, drawerStillOpen }, mark, settle);
      records.at(-1).internalLinks.forEach((l) => links.add(l));
      // In-page tabs are menus too.
      const tabs = page.locator('main [role="tab"]');
      for (let k = 0; k < (await tabs.count()); k++) {
        const m2 = p.mark();
        const name = (await tabs.nth(k).innerText().catch(() => `tab${k}`)).trim().replace(/\s+/g, " ");
        await tabs.nth(k).click({ timeout: 3000 }).catch(() => {});
        const s2 = await p.settle();
        const net = p.since(m2);
        const seen = await p.inspect();
        seen.internalLinks.forEach((l) => links.add(l));
        if (net.failed.length || net.console.length || seen.errorText.length || s2.state !== "idle")
          await record(p, records, { kind: "tab", item: `${info.item}-tab${k}`, label: `${item.label} > ${name}`, href: item.href }, m2, s2);
      }
    } catch (err) {
      records.push({ who: p.label, viewport: p.viewport, ...info, broken: String(err).split("\n").slice(0, 4).join(" "), shot: await p.shot(`nav-${p.label}-${p.viewport}-fail-${i}`) });
    }
  }

  // Links inside the pages (cards, buttons): do they lead anywhere useful?
  const navHrefs = new Set(items.map((i) => i.href));
  const extra = [...links].filter((l) => !navHrefs.has(l));
  const byShape = new Map(extra.map((l) => [l.replace(/\/[a-z0-9-]{10,}/gi, "/:id").replace(/\?.*/, ""), l]));
  for (const [j, href] of [...byShape.values()].slice(0, 20).entries()) {
    const mark = p.mark();
    try {
      await p.goto(href);
      await record(p, records, { kind: "link", item: `link${j}${href}`, label: `in-page link ${href}`, href }, mark, { state: "idle" });
    } catch (err) {
      records.push({ who: p.label, viewport: p.viewport, kind: "link", item: href, href, broken: String(err).split("\n")[0] });
    }
  }

  // Account menu, theme switch, search, logout.
  const menuStep = async (name, fn) => {
    const mark = p.mark();
    try {
      await p.goto("/dashboard");
      const side = await openDrawer(p);
      const extraInfo = await fn(side);
      const settle = await p.settle();
      await record(p, records, { kind: "usermenu", item: `user-${name}`, label: name, ...extraInfo }, mark, settle);
    } catch (err) {
      records.push({ who: p.label, viewport: p.viewport, kind: "usermenu", item: `user-${name}`, label: name, broken: String(err).split("\n").slice(0, 4).join(" "), shot: await p.shot(`user-${p.label}-${p.viewport}-${name}-fail`) });
    }
  };
  const openAccount = async (side) => {
    await side.getByRole("button", { name: t("dashboard.account.menuAria") }).click();
    await page.getByRole("menu").first().waitFor();
    return page.getByRole("menuitem").allInnerTexts();
  };
  let entries = [];
  await menuStep("open", async (side) => {
    entries = await openAccount(side);
    return { entries, menuShot: await p.shot(`usermenu-${p.label}-${p.viewport}`, false) };
  });
  for (const label of [t("dashboard.nav.profile"), t("dashboard.account.notificationSettings")]) {
    if (!entries.some((e) => e.trim() === label)) continue;
    await menuStep(label, async (side) => {
      await openAccount(side);
      const before = new URL(page.url()).pathname;
      await page.getByRole("menuitem", { name: label }).click();
      await p.settle();
      return { routeChanged: before !== new URL(page.url()).pathname };
    });
  }
  await menuStep("language", async (side) => {
    await openAccount(side);
    const sub = page.getByRole("menuitem", { name: t("dashboard.account.language") });
    if (p.viewport === "mobile") await sub.tap();
    else await sub.click();
    await page.getByRole("menuitemradio", { name: /Espa|Spanish/i }).click();
    await p.settle();
    const sample = (await mainText(p)).replace(/\s+/g, " ").slice(0, 250);
    await p.shot(`user-${p.label}-${p.viewport}-spanish`);
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /locale|lang/i.test(k)).forEach((k) => localStorage.removeItem(k)));
    return { spanishSample: sample };
  });
  await menuStep("theme", async (side) => {
    const before = await page.evaluate(() => document.documentElement.className);
    const btn = side.locator("button").last();
    await btn.click();
    if (await page.getByRole("menu").isVisible().catch(() => false)) await page.getByRole("menuitem").last().click();
    return { themeBefore: before, themeAfter: await page.evaluate(() => document.documentElement.className) };
  });
  await menuStep("search", async () => {
    if (p.viewport === "mobile") await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").last().waitFor();
    await page.keyboard.type("cal");
    await page.waitForTimeout(500);
    const results = await page.getByRole("option").allInnerTexts();
    await page.keyboard.press("Enter");
    await p.settle();
    return { results: results.slice(0, 8) };
  });
  await menuStep("logout", async (side) => {
    await openAccount(side);
    await page.getByRole("menuitem", { name: t("dashboard.actions.logout") }).click();
    await page.waitForURL(/login/);
    return {};
  });
}
