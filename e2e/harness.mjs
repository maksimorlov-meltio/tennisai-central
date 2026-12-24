// Browser plumbing: a "person" is a browser context with its own IP, console and
// network recorders, and screenshot helpers.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { WEB, OUT, PASSWORD, nextIp } from "./lib.mjs";

const en = JSON.parse(readFileSync(new URL("../src/locales/en.json", import.meta.url), "utf8"));
export const t = (key, vars = {}) => {
  let v = key.split(".").reduce((o, k) => o?.[k], en);
  if (typeof v !== "string") throw new Error(`no such string: ${key}`);
  for (const [k, x] of Object.entries(vars)) v = v.replaceAll(`{${k}}`, x);
  return v;
};
export const VIEWPORTS = { mobile: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };

let browser;
export const start = async () => (browser = await chromium.launch());
export const stop = async () => browser.close();

export async function person(label, viewport) {
  const mobile = viewport === "mobile";
  const context = await browser.newContext({ viewport: VIEWPORTS[viewport], hasTouch: mobile, isMobile: mobile, serviceWorkers: "block", locale: "en-GB" });
  let ip = nextIp();
  await context.route("**/api/**", (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }).catch(() => {}));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const log = { console: [], failed: [], expected: [], api: [] };
  const inflight = new Map();
  page.on("console", (m) => {
    if (m.type() === "error" || (m.type() === "warning" && /Warning:/.test(m.text()))) log.console.push(m.text().slice(0, 400));
  });
  page.on("pageerror", (e) => log.console.push(`UNCAUGHT ${String(e).slice(0, 400)}`));
  page.on("request", (r) => r.url().includes("/api/") && inflight.set(r, Date.now()));
  page.on("requestfinished", (r) => inflight.delete(r));
  page.on("requestfailed", (r) => {
    inflight.delete(r);
    const why = r.failure()?.errorText ?? "";
    if (r.url().includes("/api/") && !/ERR_ABORTED/.test(why)) log.failed.push({ url: r.url().replace(WEB, ""), method: r.method(), error: why });
  });
  page.on("response", async (r) => {
    const url = r.url().replace(WEB, "");
    if (url.startsWith("/api/")) log.api.push(url);
    if (r.status() < 400) return;
    const entry = { status: r.status(), method: r.request().method(), url };
    entry.body = await r.text().then((b) => b.slice(0, 300)).catch(() => "");
    ([401, 403, 404].includes(r.status()) ? log.expected : log.failed).push(entry);
  });

  const p = {
    label,
    viewport,
    page,
    context,
    log,
    newIp: () => (ip = nextIp()),
    mark: () => ({ c: log.console.length, f: log.failed.length, e: log.expected.length, a: log.api.length }),
    since: (m) => ({ console: log.console.slice(m.c), failed: log.failed.slice(m.f), denied: log.expected.slice(m.e), apiCalls: log.api.length - m.a }),
    // "Settled" = no /api request in flight for 700ms. Capped, and says which.
    async settle(cap = 12000) {
      const t0 = Date.now();
      let quietSince = Date.now();
      await page.waitForTimeout(250);
      while (Date.now() - t0 < cap) {
        if (inflight.size) quietSince = Date.now();
        else if (Date.now() - quietSince > 700) return { state: "idle", ms: Date.now() - t0 };
        await page.waitForTimeout(100);
      }
      return { state: "capped", ms: cap, pending: [...inflight.keys()].map((r) => r.url().replace(WEB, "")) };
    },
    async shot(name, full = true) {
      const file = `shots/${name.replace(/[^a-z0-9_-]+/gi, "-").replace(/-+/g, "-").toLowerCase()}.jpg`;
      await page.screenshot({ path: OUT + file, type: "jpeg", quality: 55, fullPage: full }).catch(() => {});
      return file;
    },
    async goto(path) {
      p.newIp();
      await page.goto(WEB + path);
      await p.settle();
    },
    async dismissFirstRun() {
      const skip = page.getByRole("button", { name: t("onboarding.skip") });
      if (await skip.isVisible().catch(() => false)) {
        await skip.click();
        await p.settle();
        if (await skip.isVisible().catch(() => false)) return "onboarding dialog did NOT close after Skip";
        return "onboarding dialog skipped";
      }
      return "no first-run dialog";
    },
    async login(email, password = PASSWORD) {
      await p.goto("/login");
      await page.fill("#email", email);
      await page.fill("#password", password);
      await page.getByRole("button", { name: t("auth.signIn"), exact: true }).click();
      await page.waitForURL(/dashboard/, { timeout: 20000 });
      await p.settle();
      return p.dismissFirstRun();
    },
    // What is on screen: headings, error/empty/loading markers, dead ends.
    async inspect() {
      return page.evaluate((s) => {
        const main = document.querySelector("main") ?? document.body;
        const vis = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
        const texts = (sel) => [...main.querySelectorAll(sel)].filter(vis).map((e) => e.innerText.trim().replace(/\s+/g, " ")).filter(Boolean);
        const text = main.innerText.replace(/\s+/g, " ").trim();
        const doc = document.documentElement;
        return {
          path: location.pathname + location.search,
          headings: texts("h1,h2,h3").slice(0, 12),
          alerts: [...document.querySelectorAll('[role="alert"]')].filter(vis).map((e) => e.innerText.trim().replace(/\s+/g, " ")).slice(0, 5),
          errorText: (text.match(/(Something went wrong|Couldn't load[^.]*\.|Could not load[^.]*\.|Access denied|Page not found|404)/gi) ?? []).slice(0, 5),
          spinners: [...main.querySelectorAll('.animate-spin,[aria-busy="true"],.animate-pulse')].filter(vis).length,
          textLength: text.length,
          text: text.slice(0, s),
          overflowX: Math.max(0, doc.scrollWidth - doc.clientWidth),
          internalLinks: [...new Set([...main.querySelectorAll('a[href^="/"]')].filter(vis).map((a) => a.getAttribute("href")))],
        };
      }, 700);
    },
    async close() {
      await context.close();
    },
  };
  return p;
}
