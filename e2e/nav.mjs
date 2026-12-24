// Open every menu destination the way a user does: bottom tabs, the More sheet,
// sibling strips and header on a phone; the grouped sidebar and account menu on
// a desktop.
import { t, relief } from "./harness.mjs";

const pathOf = (page) => new URL(page.url()).pathname;
const bottom = (page) => page.locator('[data-testid="bottom-nav"]');
const sheet = (page) => page.getByRole("dialog").last();

async function openMore(p) {
  if (!(await sheet(p.page).isVisible().catch(() => false))) await bottom(p.page).getByRole("button", { name: t("nav.tabs.more"), exact: true }).click();
  await sheet(p.page).waitFor();
  await p.page.waitForTimeout(350);
  return sheet(p.page);
}

const readLinks = (loc) =>
  loc.locator("a[href^='/']").evaluateAll((as) => as.map((a) => ({ href: a.getAttribute("href"), label: a.innerText.trim().replace(/\s+/g, " ") })));

// Buttons and links of the page that the fixed bottom bar sits on top of once
// the page is scrolled to its end.
export async function coveredByBar(page) {
  return page.evaluate(() => {
    const bar = document.querySelector('[data-testid="bottom-nav"]');
    if (!bar || !bar.getClientRects().length) return [];
    for (const el of [document.scrollingElement, document.querySelector("main")]) el?.scrollTo(0, el.scrollHeight);
    const top = bar.getBoundingClientRect().top;
    return [...document.querySelectorAll("main a[href], main button, main input, main textarea")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.top + r.height / 2 > top && r.top < window.innerHeight;
      })
      .map((el) => (el.innerText || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40))
      .slice(0, 5);
  });
}

async function record(p, records, info, mark, settle) {
  const seen = await p.inspect();
  const net = p.since(mark);
  const shot = await p.shot(`nav-${p.label}-${p.viewport}-${info.item}`);
  records.push({ who: p.label, viewport: p.viewport, ...info, settle, ...seen, ...net, shot });
}

export async function navPass(p, records, meta) {
  const { page } = p;
  const mobile = p.viewport === "mobile";
  relief(60);
  await p.goto("/dashboard");
  await p.dismissFirstRun();

  let items = [];
  const menu = { who: p.label, viewport: p.viewport };
  if (mobile) {
    const tabs = (await readLinks(bottom(page))).map((x) => ({ ...x, via: "tab" }));
    const more = await openMore(p);
    const tiles = (await readLinks(more)).map((x) => ({ ...x, via: "more" }));
    menu.groups = await more.locator("h3").allInnerTexts();
    menu.moreScrolls = await more.evaluate((n) => ({ scrolls: n.scrollHeight > n.clientHeight + 1, height: n.clientHeight, full: n.scrollHeight }));
    menu.moreShot = await p.shot(`more-${p.label}`, false);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    menu.barShot = await p.shot(`bar-${p.label}`, false);
    menu.hasLog = await bottom(page).getByRole("button", { name: t("nav.tabs.logAria") }).isVisible().catch(() => false);
    menu.header = await readLinks(page.locator("main > div").first()).catch(() => []);
    items = [...tabs, ...tiles];
  } else {
    const aside = page.locator("aside").first();
    items = (await readLinks(aside.locator("nav"))).map((x) => ({ ...x, via: "sidebar" }));
    menu.groups = await aside.locator('nav [role="group"] p').allInnerTexts();
    menu.shot = await p.shot(`menu-${p.label}-desktop`, false);
  }
  menu.items = items;
  menu.strips = [];
  meta.push(menu);

  const links = new Set();
  for (const [i, item] of items.entries()) {
    const info = { kind: "nav", item: `${String(i).padStart(2, "0")}${item.href}`, label: item.label, href: item.href, via: item.via };
    try {
      relief();
      p.newIp();
      const mark = p.mark();
      let scope;
      if (item.via === "tab") scope = bottom(page);
      else if (item.via === "more") scope = await openMore(p);
      else scope = page.locator("aside nav").first();
      await scope.locator(`a[href="${item.href}"]`).first().click();
      const settle = await p.settle();
      const after = pathOf(page);
      const extra = {};
      if (mobile) {
        extra.sheetStillOpen = await page.getByRole("dialog").isVisible().catch(() => false);
        extra.current = await bottom(page).locator('[aria-current="page"]').allInnerTexts();
        extra.covered = await coveredByBar(page);
        await page.evaluate(() => window.scrollTo(0, 0));
      } else {
        extra.current = await page.locator('aside nav a[aria-current="page"], aside nav a.active').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
        extra.sidebarTopAfterScroll = await page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
          const top = Math.round(document.querySelector("aside").getBoundingClientRect().top);
          const scrolled = Math.round(window.scrollY);
          window.scrollTo(0, 0);
          return { top, scrolled };
        });
      }
      const arrived = after === item.href || (item.href === "/dashboard" && after.startsWith("/dashboard"));
      await record(p, records, { ...info, arrived, ...extra }, mark, settle);
      records.at(-1).internalLinks.forEach((l) => links.add(l));

      // Sibling strip across the top (phone only).
      if (mobile) {
        const strip = page.locator(`nav[aria-label="${t("nav.tabs.sectionAria")}"]`);
        if (await strip.isVisible().catch(() => false)) {
          const siblings = await readLinks(strip);
          menu.strips.push({ on: item.href, siblings: siblings.map((s) => s.href) });
          for (const s of siblings) {
            relief();
            const m2 = p.mark();
            try {
              const link = strip.locator(`a[href="${s.href}"]`);
              await link.scrollIntoViewIfNeeded();
              await link.click();
              const s2 = await p.settle();
              const current = await strip.locator('a[aria-current="page"]').getAttribute("href").catch(() => null);
              await record(p, records, { kind: "strip", item: `${info.item}-strip${s.href}`, label: `${item.label} strip > ${s.label}`, href: s.href, arrived: pathOf(page) === s.href, stripCurrent: current }, m2, s2);
              records.at(-1).internalLinks.forEach((l) => links.add(l));
            } catch (err) {
              records.push({ who: p.label, viewport: p.viewport, kind: "strip", item: `${info.item}-strip${s.href}`, label: s.label, href: s.href, broken: String(err).split("\n").slice(0, 4).join(" ") });
            }
          }
          await p.goto(item.href);
        }
      }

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
        if (net.failed.length || net.console.length || seen.errorText.length || seen.overflowX > 2 || s2.state !== "idle")
          await record(p, records, { kind: "tab", item: `${info.item}-tab${k}`, label: `${item.label} > ${name}`, href: item.href }, m2, s2);
      }
    } catch (err) {
      records.push({ who: p.label, viewport: p.viewport, ...info, broken: String(err).split("\n").slice(0, 4).join(" "), shot: await p.shot(`nav-${p.label}-${p.viewport}-fail-${i}`) });
      await page.keyboard.press("Escape").catch(() => {});
    }
  }
  menu.inPageLinks = [...links];

  // Links inside the pages (cards, buttons): do they lead anywhere useful?
  const navHrefs = new Set(items.map((i) => i.href));
  const byShape = new Map([...links].filter((l) => !navHrefs.has(l)).map((l) => [l.replace(/\/[a-z0-9-]{10,}/gi, "/:id").replace(/\?.*/, ""), l]));
  for (const [j, href] of [...byShape.values()].slice(0, 20).entries()) {
    relief();
    const mark = p.mark();
    try {
      await p.goto(href);
      await record(p, records, { kind: "link", item: `link${j}${href}`, label: `in-page link ${href}`, href }, mark, { state: "idle" });
    } catch (err) {
      records.push({ who: p.label, viewport: p.viewport, kind: "link", item: href, href, broken: String(err).split("\n")[0] });
    }
  }

  // Account entries, language, theme, search, notifications bell, logout.
  const menuStep = async (name, fn) => {
    relief();
    const mark = p.mark();
    try {
      await p.goto("/dashboard");
      const extra = await fn();
      const settle = await p.settle();
      await record(p, records, { kind: "usermenu", item: `user-${name}`, label: name, ...extra }, mark, settle);
    } catch (err) {
      records.push({ who: p.label, viewport: p.viewport, kind: "usermenu", item: `user-${name}`, label: name, broken: String(err).split("\n").slice(0, 4).join(" "), shot: await p.shot(`user-${p.label}-${p.viewport}-${name}-fail`) });
    }
  };
  const account = async () => {
    if (mobile) return openMore(p);
    await page.locator("aside").getByRole("button", { name: t("dashboard.account.menuAria") }).click();
    const m = page.getByRole("menu").first();
    await m.waitFor();
    return m;
  };
  const sample = async () => (await page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 300);

  await menuStep("language", async () => {
    const box = await account();
    if (mobile) await box.getByRole("button", { name: t("language.spanish"), exact: true }).click();
    else {
      await page.getByRole("menuitem", { name: t("dashboard.account.language") }).click();
      await page.getByRole("menuitemradio", { name: /Espa|Spanish/i }).click();
    }
    await p.settle();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    const spanishSample = await sample();
    const labels = mobile ? await bottom(page).locator("a, button").evaluateAll((els) => els.map((e) => { const s = e.querySelector("span.truncate"); return { text: e.innerText.trim(), truncated: !!s && s.scrollWidth > s.clientWidth + 1 }; })) : null;
    await p.shot(`user-${p.label}-${p.viewport}-spanish`, false);
    await page.evaluate(() => localStorage.removeItem("tennisai_locale"));
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /locale|lang/i.test(k)).forEach((k) => localStorage.removeItem(k)));
    return { spanishSample, spanishLabels: labels };
  });
  await menuStep("theme", async () => {
    const before = await page.evaluate(() => document.documentElement.className);
    if (mobile) await (await openMore(p)).getByRole("button", { name: t("common.theme.toggle") }).click();
    else await page.locator("aside").getByRole("button", { name: t("common.theme.toggle") }).click();
    await page.waitForTimeout(300);
    if (await page.getByRole("menu").isVisible().catch(() => false)) await page.getByRole("menuitem").last().click();
    await page.waitForTimeout(300);
    return { themeBefore: before, themeAfter: await page.evaluate(() => document.documentElement.className) };
  });
  await menuStep("search", async () => {
    if (mobile) await page.getByRole("button", { name: t("search.trigger") }).first().click();
    else await page.keyboard.press("Control+k");
    await page.getByRole("dialog").last().waitFor();
    await page.keyboard.type("cal");
    await page.waitForTimeout(500);
    const results = await page.getByRole("option").allInnerTexts();
    await page.keyboard.press("Enter");
    await p.settle();
    return { results: results.slice(0, 8), arrived: true };
  });
  if (mobile) {
    await menuStep("bell", async () => {
      await page.getByRole("link", { name: t("dashboard.nav.notifications"), exact: true }).first().click();
      await p.settle();
      return { arrived: pathOf(page) === "/notifications" };
    });
  } else {
    await menuStep("collapse-sidebar", async () => {
      await page.getByRole("button", { name: t("dashboard.nav.collapse") }).click();
      await page.waitForTimeout(400);
      const collapsed = await page.locator("aside nav a[href]").count();
      await p.shot(`user-${p.label}-collapsed`, false);
      await page.getByRole("button", { name: t("dashboard.nav.expand") }).click();
      return { collapsedLinks: collapsed };
    });
  }
  await menuStep("logout", async () => {
    const box = await account();
    const scope = mobile ? box : page;
    await scope.getByRole(mobile ? "button" : "menuitem", { name: t("dashboard.actions.logout") }).click();
    await page.waitForURL(/login/);
    return {};
  });
}
