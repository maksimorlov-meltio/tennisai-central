// What one real person (one IP) experiences, with NO X-Forwarded-For trick, and
// what signup says under the production defaults.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { call, save, DEMO, PASSWORD, NEW_PASSWORD, WEB, OUT, isoDay } from "./lib.mjs";

const out = {};

// 1. Ordinary browsing until the general limiter says no.
const browser = await chromium.launch();
async function freshLogin() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.goto(`${WEB}/login`);
  await page.fill("#email", DEMO.player);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const skip = page.getByRole("button", { name: "Skip for now" });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  return { ctx, page };
}
try {
  const { ctx, page } = await freshLogin();
  let apiCalls = 0;
  let firstLimited = null;
  let pageViews = 0;
  page.on("response", (r) => {
    if (!r.url().includes("/api/")) return;
    apiCalls += 1;
    if (r.status() === 429 && !firstLimited) firstLimited = { url: r.url(), afterApiCalls: apiCalls, afterPageViews: pageViews };
  });
  const hrefs = await page.locator("aside nav a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (let i = 0; i < 120 && !firstLimited; i++) {
    await page.locator(`aside nav a[href="${hrefs[i % hrefs.length]}"]`).click({ timeout: 5000 });
    pageViews += 1;
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(1500);
  if (firstLimited) await page.screenshot({ path: `${OUT}shots/limit-browsing-429.jpg`, type: "jpeg", quality: 60, fullPage: true });
  out.browsing = { pageViews, apiCalls, firstLimited, visibleTextAfter: firstLimited ? (await page.locator("main").innerText()).slice(0, 600) : null };
  await ctx.close();
} catch (err) {
  out.browsing = { error: String(err).slice(0, 500) };
}

// 2. Reloading the page: /api/auth/me sits under the 30-per-15-minutes limiter.
//    Restart the API first so the counters are empty (the workflow does that).
try {
  if (process.env.E2E_RESTART_API) {
    await new Promise((res) => spawn("bash", ["-c", process.env.E2E_RESTART_API], { stdio: "inherit" }).on("exit", res));
  }
  const { ctx, page } = await freshLogin();
  let reloads = 0;
  let loggedOutAfter = null;
  for (let i = 1; i <= 40; i++) {
    await page.reload({ waitUntil: "networkidle" }).catch(() => {});
    reloads = i;
    await page.waitForTimeout(200);
    if (/\/login/.test(page.url())) {
      loggedOutAfter = i;
      break;
    }
  }
  if (loggedOutAfter) await page.screenshot({ path: `${OUT}shots/limit-reload-logged-out.jpg`, type: "jpeg", quality: 60, fullPage: true });
  out.reload = { reloads, loggedOutAfter, url: page.url() };
  // What the login form then says.
  if (loggedOutAfter) {
    await page.fill("#email", DEMO.player);
    await page.fill("#password", PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(2000);
    out.reload.loginAgain = (await page.locator("body").innerText()).slice(0, 500);
    await page.screenshot({ path: `${OUT}shots/limit-login-refused.jpg`, type: "jpeg", quality: 60, fullPage: true });
  }
  await ctx.close();
} catch (err) {
  out.reload = { error: String(err).slice(0, 500) };
}
await browser.close();

// 3. Production defaults on a second API: NODE_ENV=production, verification on, no mail.
const prodBase = process.env.E2E_PROD_API;
if (prodBase) {
  const signup = (body) => call("POST", "/api/auth/signup", { base: prodBase, body });
  const base = { password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, firstName: "Syn", lastName: "Probe", termsAccepted: true };
  const health = await call("GET", "/api/health", { base: prodBase });
  const adult = await signup({ ...base, email: "probe-adult@e2e.test", role: "player", dateOfBirth: isoDay(-365 * 25) });
  out.productionDefaults = { health: health.json, adultSignup: { status: adult.status, body: adult.text.slice(0, 400) } };
}
save("limits.json", out);
console.log(JSON.stringify(out, null, 2));
