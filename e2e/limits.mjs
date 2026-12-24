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

// 2b. Hammering one address: the endpoints that take a credential or send mail
// must still say 429; successful sign-ins and session checks must not.
{
  const hammer = async (path, body, n, ip) => {
    const statuses = [];
    for (let i = 0; i < n; i++) statuses.push((await call("POST", path, { body, ip })).status);
    const first = statuses.indexOf(429);
    return { attempts: n, first429AtAttempt: first < 0 ? null : first + 1, statuses: [...new Set(statuses)] };
  };
  if (process.env.E2E_RESTART_API) await new Promise((res) => spawn("bash", ["-c", process.env.E2E_RESTART_API], { stdio: "inherit" }).on("exit", res));
  const good = { email: DEMO.player, password: PASSWORD };
  const h = {};
  h.goodLogins40 = await hammer("/api/auth/login", good, 40, "10.250.0.1");
  h.badLogins = await hammer("/api/auth/login", { email: DEMO.player, password: "wrong-password" }, 35, "10.250.0.2");
  h.goodLoginSameAddressAfter = (await call("POST", "/api/auth/login", { body: good, ip: "10.250.0.2" })).status;
  h.goodLoginOtherAddressAfter = (await call("POST", "/api/auth/login", { body: good, ip: "10.250.0.3" })).status;
  h.signup = await hammer("/api/auth/signup", {}, 35, "10.250.0.4");
  h.forgot = await hammer("/api/auth/forgot-password", { email: DEMO.player }, 14, "10.250.0.5");
  h.resendSharesTheMailBucket = (await call("POST", "/api/auth/resend-verification", { body: { email: DEMO.player }, ip: "10.250.0.5" })).status;
  h.resetPassword = await hammer("/api/auth/reset-password", {}, 35, "10.250.0.6");
  // Doubled slashes and other spellings must give no extra guesses once
  // 10.250.0.2 is used up: neither 200 (right password) nor 401 (a guess).
  h.spellings = {};
  for (const path of ["/api/auth//login", "/api//auth/login", "//api/auth/login", "/api/auth/LOGIN", "/api/auth/login/", "/api/auth/%6Cogin", "/api/auth/./login"]) {
    h.spellings[path] = {
      right: (await call("POST", path, { body: good, ip: "10.250.0.2" })).status,
      wrong: (await call("POST", path, { body: { ...good, password: "wrong-password" }, ip: "10.250.0.2" })).status,
    };
  }
  h.doubledSlashHammer = await hammer("/api/auth//login", { ...good, password: "wrong-password" }, 35, "10.250.0.7");
  h.doubledSlashThroughWebProxy = (await call("POST", "/api/auth//login", { base: WEB, body: good, ip: "10.250.0.2" })).status;
  // IPv6: many addresses in one /64 are one client; the next /64 is another.
  const v6 = [];
  for (let i = 1; i <= 35; i++) v6.push((await call("POST", "/api/auth/login", { body: { ...good, password: "wrong-password" }, ip: `2001:db8:1:1::${i.toString(16)}` })).status);
  h.ipv6SameSlash64 = { first429AtAttempt: v6.indexOf(429) + 1 || null };
  h.ipv6NextSlash64 = (await call("POST", "/api/auth/login", { body: { ...good, password: "wrong-password" }, ip: "2001:db8:1:2::1" })).status;
  // Profile changes: 60 per address across users, 20 per user.
  const tokens = [];
  for (const email of Object.values(DEMO)) tokens.push((await call("POST", "/api/auth/login", { body: { email, password: PASSWORD } })).json.data.tokens.accessToken);
  const patched = [];
  for (let i = 0; i < 70; i++) patched.push((await call("PATCH", "/api/me/profile", { token: tokens[i % 4], body: {}, ip: "10.250.0.8" })).status);
  h.profilePerAddress = { first429AtAttempt: patched.indexOf(429) + 1 || null, statuses: [...new Set(patched)] };
  // One signed-in person spending the general allowance.
  const r = await call("POST", "/api/auth/login", { body: { email: DEMO.coach, password: PASSWORD } });
  const token = r.json.data.tokens.accessToken;
  const statuses = [];
  for (let i = 0; i < 310; i++) statuses.push((await call("GET", "/api/notifications", { token })).status);
  h.general = { first429AtRequest: statuses.indexOf(429) + 1 || null };
  h.sessionCheckAfterGeneralExhausted = (await call("GET", "/api/auth/me", { token })).status;
  h.otherPersonSameMoment = (await call("GET", "/api/notifications", { token: (await call("POST", "/api/auth/login", { body: good })).json.data.tokens.accessToken })).status;
  out.hammer = h;

  // What that exhausted person sees: still signed in, and told something.
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.goto(`${WEB}/login`);
  await page.evaluate((tk) => localStorage.setItem("tennisai_token", tk), token);
  await page.goto(`${WEB}/dashboard`);
  await page.waitForTimeout(12000);
  await page.screenshot({ path: `${OUT}shots/limit-general-exhausted.jpg`, type: "jpeg", quality: 60, fullPage: true });
  out.exhaustedInBrowser = { url: page.url(), text: (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 700) };
  await b.close();
}

// 3. Production defaults on a second API: NODE_ENV=production, verification on, no mail.
const prodBase = process.env.E2E_PROD_API;
if (prodBase) {
  const signup = (body) => call("POST", "/api/auth/signup", { base: prodBase, body });
  const base = { password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, firstName: "Syn", lastName: "Probe", termsAccepted: true };
  const health = await call("GET", "/api/health", { base: prodBase });
  const adult = await signup({ ...base, email: "probe-adult@e2e.test", role: "player", dateOfBirth: isoDay(-365 * 25) });
  const child = await signup({ ...base, email: "probe-child@e2e.test", role: "player", dateOfBirth: isoDay(-365 * 13 - 30), guardianName: "G", guardianEmail: "g@e2e.test" });
  const policy = await call("GET", "/api/auth/signup-policy", { base: prodBase });
  out.productionDefaults = { health: health.json, signupPolicy: policy.json?.data, adultSignup: { status: adult.status, body: adult.text.slice(0, 400) }, childSignup: { status: child.status, body: child.text.slice(0, 400) } };
}
save("limits.json", out);
console.log(JSON.stringify(out, null, 2));
