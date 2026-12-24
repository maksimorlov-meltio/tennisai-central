// Round 2: the specific claims. Each section builds its own synthetic accounts,
// drives the real UI against the real database and records pass/fail checks
// with the evidence that was on screen.
import { execFileSync } from "node:child_process";
import { t, person, relief } from "./harness.mjs";
import { call, login, NEW_PASSWORD, DEMO, PASSWORD, isoDay, WEB } from "./lib.mjs";

const stamp = `s${Date.now().toString(36)}`;
let out;
let section = "";
const check = (id, name, pass, detail) => {
  out.push({ section, id, name, pass: !!pass, detail });
  console.log(pass ? "PASS" : "FAIL", id, name, pass ? "" : JSON.stringify(detail).slice(0, 400));
};

async function account(key, role, extra = {}) {
  const email = `${key}-${stamp}@e2e.test`;
  const r = await call("POST", "/api/auth/signup", { body: { email, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, firstName: key[0].toUpperCase() + key.slice(1), lastName: "Synthetic", role, dateOfBirth: "1990-01-01", termsAccepted: true, ...extra } });
  if (r.status !== 201) throw new Error(`signup ${key}: ${r.status} ${r.text}`);
  const s = await login(email, NEW_PASSWORD);
  return { email, ...s, name: `${s.user.firstName} ${s.user.lastName}` };
}
const api = async (who, method, path, body) => {
  const r = await call(method, path, { token: who.token, body });
  if (r.status >= 300) throw new Error(`${method} ${path}: ${r.status} ${r.text.slice(0, 200)}`);
  return r.json?.data;
};
const connect = async (from, to) => {
  const req = await api(from, "POST", "/api/connections", { toUserId: to.user.id, toPublicId: to.user.publicId });
  await api(to, "PATCH", `/api/connections/${req.id}`, { status: "active" });
};
const sql = (statement) => execFileSync("psql", [process.env.DATABASE_URL.split("?")[0], "-v", "ON_ERROR_STOP=1", "-tAc", statement], { encoding: "utf8" });

const signIn = async (who, label, viewport, opts) => {
  relief();
  const p = await person(label, viewport, opts);
  await p.login(who.email, who.password ?? NEW_PASSWORD);
  return p;
};
const main = async (p) => (await p.page.locator("main").innerText()).replace(/\s+/g, " ");
const body = async (p) => (await p.page.locator("body").innerText()).replace(/\s+/g, " ");
const around = (text, needle, n = 300) => {
  const i = text.indexOf(needle);
  return i < 0 ? text.slice(0, n) : text.slice(Math.max(0, i - 40), i + n);
};
const clean = (p, mark) => {
  const s = p.since(mark);
  return { console: s.console, failed: s.failed };
};

// Player-opponent games per set. Results are never sent: they must come from the score.
const MATCHES = [
  [[6, 3], [6, 4]],
  [[7, 6], [3, 6], [6, 4]],
  [[4, 6], [6, 7]],
  [[6, 4], [4, 6], [10, 8]],
  [[2, 6], [3, 6]],
  [[6, 7], [4, 6]],
  [[3, 6], [6, 3], [5, 7]],
  [[3, 2]],
];
// Worked out by hand from the list above.
const EXPECT = {
  1: { results: 1, wins: 1, sets: [2, 2], games: [12, 19], tb: [0, 0], dec: [0, 0] },
  3: { results: 3, wins: 2, sets: [4, 7], games: [38, 74], tb: [1, 2], dec: [1, 1] },
  8: { results: 7, wins: 3, sets: [7, 17], games: [80, 169], tb: [2, 4], dec: [2, 3] },
};
const addMatch = (who, i) =>
  api(who, "POST", "/api/matches", { date: isoDay(i - 9), surface: ["hard", "clay"][i % 2], indoorOutdoor: "outdoor", format: "best_of_3", scoreSets: MATCHES[i].map(([player, opponent]) => ({ player, opponent })) });

async function stats() {
  for (const n of [1, 3, 8]) {
    const who = await account(`stats${n}`, "player");
    const made = [];
    for (let i = 0; i < n; i++) made.push(await addMatch(who, i));
    const s = await api(who, "GET", `/api/matches/stats?playerId=${who.user.id}`);
    const got = { results: s.resultsRecorded, wins: s.wins, sets: [s.record.sets.won, s.record.sets.total], games: [s.record.games.won, s.record.games.total], tb: [s.record.tieBreaks.won, s.record.tieBreaks.total], dec: [s.record.decidingSets.won, s.record.decidingSets.total] };
    check("C3", `stats API record for ${n} matches matches hand count`, JSON.stringify(got) === JSON.stringify(EXPECT[n]), { got, expected: EXPECT[n] });
    for (const viewport of ["mobile", "desktop"]) {
      const p = await signIn(who, `stats${n}`, viewport);
      const mark = p.mark();
      await p.goto("/stats");
      const seen = await p.inspect();
      const text = await main(p);
      const e = EXPECT[n];
      const wanted = [`${e.wins} of ${e.results}`, `${e.sets[0]} of ${e.sets[1]}`, `${e.games[0]} of ${e.games[1]}`];
      check("C3", `stats page ${n} matches ${viewport}: counts on screen`, wanted.every((w) => text.includes(w)), { wanted, text: text.slice(0, 900) });
      check("R", `stats page ${n} matches ${viewport}: no overflow, console errors, raw keys or NaN`, seen.overflowX <= 2 && !clean(p, mark).console.length && !seen.rawKeys.length && !/NaN|undefined|Infinity/.test(text), { overflowX: seen.overflowX, raw: seen.rawKeys, ...clean(p, mark) });
      out.push({ section, id: "info", name: `stats ${n} ${viewport}`, pass: true, detail: { notEnough: (text.match(/Not enough[^.]*/g) ?? []).length, text: text.slice(0, 2000), shot: await p.shot(`stats-${n}-matches-${viewport}`) } });
      await p.close();
    }
  }
}

async function focus() {
  const coach = await account("fcoach", "coach");
  const player = await account("fplayer", "player");
  const parent = await account("fparent", "observer");
  const other = await account("fother", "coach");
  const thin = await account("fthin", "player");
  await connect(coach, player);
  await connect(coach, thin);
  await connect(parent, player);
  const made = [];
  for (let i = 0; i < 8; i++) made.push(await addMatch(player, i));
  // Losses are matches 3, 5, 6 and 7; tag three of the four.
  for (const i of [4, 5, 6]) await api(player, "POST", `/api/matches/${made[i].id}/issues`, { tag: "serve" });
  const f = await api(player, "GET", `/api/players/${player.user.id}/focus`);
  const item = f.items.find((x) => x.code === "repeated_issue");
  check("NEW", "focus route: repeated serve issue 3 of 4 losses, from the real database", item?.tag === "serve" && item.counts.tagged === 3 && item.counts.of === 4, f);
  check("NEW", "focus totals match the hand count (8 matches, 3 won, 4 lost)", f.totals.matches === 8 && f.totals.wins === 3 && f.totals.losses === 4, f.totals);
  const b = await api(coach, "GET", `/api/players/${player.user.id}/briefing`);
  check("NEW", "coach briefing: same finding, writeup null without a provider key", b.focus.items.some((x) => x.code === "repeated_issue") && b.writeup === null, b);
  const facts = await api(coach, "GET", `/api/players/${player.user.id}/match-facts`);
  check("NEW", "match-facts figures equal the stats endpoint; no names or free text", facts.record.sets.total === 17 && facts.matchesPlayed === 8 && !JSON.stringify(facts).includes("Synthetic"), { record: facts.record, matches: facts.matchesPlayed });
  const thinBrief = await api(coach, "GET", `/api/players/${thin.user.id}/briefing`);
  check("NEW", "briefing for a player with nothing logged says too little data", thinBrief.focus.status === "too_little_data" && thinBrief.focus.items.length === 0, thinBrief.focus);
  for (const [who, label, method, path, want] of [
    [parent, "parent", "GET", "focus", 403], [parent, "parent", "GET", "briefing", 403], [parent, "parent", "GET", "match-facts", 403],
    [coach, "linked coach", "GET", "focus", 403], [other, "unlinked coach", "GET", "briefing", 403], [other, "unlinked coach", "GET", "match-facts", 403],
    [player, "player", "GET", "briefing", 403], [coach, "linked coach", "POST", "briefing/writeup", 503],
  ]) {
    const r = await call(method, `/api/players/${player.user.id}/${path}`, { token: who.token, body: method === "POST" ? {} : undefined });
    check("NEW", `${label} ${method} ${path} -> ${want}`, r.status === want, { status: r.status, message: r.json?.message });
  }
  for (const viewport of ["mobile", "desktop"]) {
    const p = await signIn(player, "focus-player", viewport);
    await p.dismissFirstRun();
    let mark = p.mark();
    await p.goto("/dashboard");
    let text = await main(p);
    let seen = await p.inspect();
    check("NEW", `player dashboard ${viewport}: What to work on card shows the finding`, text.includes("What to work on") && /keeps coming up/.test(text) && /3 of your last 4 losses/.test(text) && !seen.rawKeys.length && !clean(p, mark).console.length, { card: around(text, "What to work on", 500), ...clean(p, mark), raw: seen.rawKeys });
    await p.page.locator(`section[aria-label="${t("focus.card.title")}"]`).scrollIntoViewIfNeeded().catch(() => {});
    out.push({ section, id: "info", name: `focus card ${viewport}`, pass: true, detail: { shot: await p.shot(`focus-card-${viewport}`, false) } });
    await p.close();
    const c = await signIn(coach, "focus-coach", viewport);
    mark = c.mark();
    await c.goto(`/players/${player.user.id}`);
    text = await main(c);
    seen = await c.inspect();
    check("NEW", `coach player file ${viewport}: briefing shows finding and says AI is off`, /Briefing/.test(text) && /3 of the last 4 losses/.test(text) && text.includes(t("focus.ai.off")) && !seen.rawKeys.length && !clean(c, mark).console.length, { briefing: around(text, "Briefing", 900), ...clean(c, mark), raw: seen.rawKeys });
    check("NEW", `coach player file ${viewport}: no write-up button while off`, (await c.page.getByRole("button", { name: t("focus.ai.write") }).count()) === 0, {});
    check("R", `coach player file ${viewport}: no horizontal overflow`, seen.overflowX <= 2, { overflowX: seen.overflowX });
    out.push({ section, id: "info", name: `briefing ${viewport}`, pass: true, detail: { shot: await c.shot(`briefing-${viewport}`) } });
    await c.close();
  }
}

async function finance() {
  const fin = async (who, category, amount, currency = "EUR", date = isoDay(0)) => api(who, "POST", `/api/players/${who.user.id}/finance`, { category, amount, currency, date, description: "Synthetic" });
  const euro = await account("eur47", "player");
  await fin(euro, "stringing", 47);
  const mixed = await account("mixed", "player");
  for (const [c, a] of [["training", 800], ["travel", 640], ["equipment", 220]]) await fin(mixed, c, a, "USD");
  for (const [c, a] of [["coaching", 360], ["stringing", 28], ["tournament_fee", 95], ["accommodation", 90]]) await fin(mixed, c, a, "EUR");
  const old = await account("oldcost", "player");
  await fin(old, "travel", 120, "EUR", `${new Date().getUTCFullYear() - 1}-03-01`);
  const parent = await account("fparent2", "observer");
  await connect(parent, mixed);
  await api(mixed, "PUT", `/api/players/${mixed.user.id}/finance/access/${parent.user.id}`, { level: "view" });
  const has = (text, amount) => text.replace(/\s/g, "").includes(amount);

  for (const viewport of ["mobile", "desktop"]) {
    for (const [name, who, want, never] of [
      ["EUR47", euro, ["€47"], ["€0"]],
      ["mixed", mixed, ["€573", "$1,660"], ["€2,233", "€1,660", "€800"]],
      ["last-year-only", old, [], ["€120"]],
    ]) {
      const p = await signIn(who, `fin-${name}`, viewport);
      await p.goto("/dashboard");
      const text = await main(p);
      check("B4", `dashboard finance card ${name} ${viewport}`, want.every((w) => has(text, w)) && !never.some((w) => new RegExp(`${w.replace("$", "\\$")}(?![\\d,])`).test(text.replace(/\s/g, ""))), { card: around(text, "Finance", 500), want, never });
      await p.page.getByText(t("dashboard.common.financeTotal")).first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
      out.push({ section, id: "info", name: `finance card ${name} ${viewport}`, pass: true, detail: { shot: await p.shot(`finance-card-${name}-${viewport}`, false) } });
      await p.goto("/finance");
      out.push({ section, id: "info", name: `finance page ${name} ${viewport}`, pass: true, detail: { text: (await main(p)).slice(0, 900), shot: await p.shot(`finance-page-${name}-${viewport}`) } });
      await p.close();
    }
    const o = await signIn(parent, "fin-parent", viewport);
    await o.goto("/dashboard");
    const od = await main(o);
    check("B4", `parent dashboard shows the child's two currencies ${viewport}`, has(od, "€573") && has(od, "$1,660"), { card: around(od, "€573", 400) });
    await o.close();
  }
  // Demo account from the seed, the case that was wrong in round 1.
  const demo = await signIn({ email: DEMO.player, password: PASSWORD }, "fin-demo", "desktop");
  await demo.goto("/dashboard");
  const dt = await main(demo);
  const dk = await login(DEMO.player);
  const summary = await api(dk, "GET", `/api/players/${dk.user.id}/finance/summary`);
  check("B4", "demo player card names every currency it holds", summary.perCurrency.filter((c) => c.expenses > 0).length < 2 || /Also spent/.test(dt), { card: around(dt, "Finance", 600), perCurrency: summary.perCurrency.map((c) => [c.currency, c.expenses]), main: summary.currency });
  await demo.shot("finance-card-demo-player", false);
  await demo.close();
}

async function access() {
  for (const viewport of ["mobile", "desktop"]) {
    const player = await account(`acc${viewport}`, "player");
    const parent = await account(`accp${viewport}`, "observer");
    await connect(parent, player);
    const o = await signIn(parent, "acc-parent", viewport);
    // A refused request is retried once, so wait for the words and time them.
    const waitFor = async (re) => {
      const t0 = Date.now();
      await o.page.locator("main").getByText(re).first().waitFor({ timeout: 20000 }).catch(() => {});
      return Date.now() - t0;
    };
    const om = o.mark();
    await o.goto("/finance");
    let ms = await waitFor(/can share this/i);
    let text = await main(o);
    check("C7", `parent Finance before access ${viewport}: says what to ask, no dead-end select prompt`, /Only Acc\w* can share this/i.test(text) && !/Select a connected player/.test(text), { ms, text: text.slice(0, 500), console: o.since(om).console.length, shot: await o.shot(`parent-finance-no-access-${viewport}`) });
    await o.goto("/dashboard");
    ms = await waitFor(/can share this/i);
    text = await main(o);
    check("C7", `parent dashboard before access ${viewport}: says what to ask`, /can share this/.test(text), { ms, card: around(text, "can share this", 300), shot: await o.shot(`parent-dashboard-no-access-${viewport}`) });
    const p = await signIn(player, "acc-player", viewport);
    const mark = p.mark();
    await p.goto("/finance");
    const tab = p.page.getByRole("tab", { name: t("finance.tabs.access") });
    const visible = await tab.isVisible().catch(() => false);
    check("B5", `player with no expenses sees the Access tab ${viewport}`, visible, { text: (await main(p)).slice(0, 400) });
    if (visible) {
      await tab.click();
      await p.settle();
      await p.shot(`access-tab-no-expenses-${viewport}`);
      await p.page.getByRole("button", { name: t("finance.access.grant") }).first().click();
      await p.settle();
      const granted = await api(player, "GET", `/api/players/${player.user.id}/finance/access`);
      check("B5", `Grant pressed with no expenses creates the grant ${viewport}`, granted.grants.some((g) => g.granteeId === parent.user.id), { grants: granted.grants, ...clean(p, mark) });
      await o.goto("/finance");
      await o.page.waitForTimeout(2000);
      text = await main(o);
      check("B5", `parent can then open the ledger ${viewport}`, !/can share this/.test(text), { text: text.slice(0, 400) });
    }
    await p.close();
    await o.close();
  }
}

async function fillSignup(p, { email, age, role = "player", first = "Junior" }) {
  const page = p.page;
  await p.goto("/signup");
  await page.locator("form button", { hasText: t(`auth.signUp.roles.${role}.description`) }).click();
  await page.fill("#firstName", first);
  await page.fill("#lastName", "Synthetic");
  await page.fill("#email", email);
  await page.fill("#dateOfBirth", isoDay(-Math.ceil(365.25 * age) - 30));
  await page.fill("#password", NEW_PASSWORD);
  await page.fill("#confirmPassword", NEW_PASSWORD);
}

async function minors() {
  for (const viewport of ["mobile", "desktop"]) {
    const p = await person("anon", viewport);
    const email = `junior-${viewport}-${stamp}@e2e.test`;
    await fillSignup(p, { email, age: 13 });
    await p.settle();
    const submit = p.page.getByRole("button", { name: t("auth.signUp.submit"), exact: true });
    const text = await body(p);
    check("B3", `13-year-old signup form ${viewport}: refusal shown up front, submit disabled, no guardian fields`, /can't be opened on this server yet/.test(text) && (await submit.isDisabled()) && (await p.page.locator("#guardianEmail").count()) === 0, { text: text.slice(0, 700), shot: await p.shot(`signup-13-refused-${viewport}`) });
    const r = await call("POST", "/api/auth/signup", { body: { email, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, firstName: "Junior", lastName: "Synthetic", role: "player", dateOfBirth: isoDay(-365 * 13 - 30), guardianName: "Guardian Synthetic", guardianEmail: `g-${email}`, termsAccepted: true } });
    check("B3", `13-year-old signup API ${viewport}: 503 and says nothing was saved`, r.status === 503 && r.json?.code === "guardian_mail_unavailable", { status: r.status, body: r.json });
    check("B3", `13-year-old ${viewport}: no row in the database`, sql(`SELECT count(*) FROM users WHERE email='${email}'`).trim() === "0", {});
    await p.goto("/login");
    await p.page.fill("#email", email);
    await p.page.fill("#password", NEW_PASSWORD);
    await p.page.getByRole("button", { name: t("auth.signIn"), exact: true }).click();
    await p.settle();
    const after = await body(p);
    check("B3", `13-year-old sign-in attempt ${viewport}: no claim that mail was sent`, !/emailed them|check your inbox/i.test(after), { text: after.slice(0, 500) });

    // An adult signup, to read the success screen (C9).
    await fillSignup(p, { email: `adult-${viewport}-${stamp}@e2e.test`, age: 30, first: "Adult" });
    await p.page.click("#terms");
    await submit.click();
    await p.page.getByRole("button", { name: t("auth.goToLogin") }).waitFor();
    const done = await body(p);
    check("C9", `signup success heading ${viewport} does not say "Check your email"`, /Account created/.test(done) && !/Check your email/.test(done), { text: done.slice(0, 400), shot: await p.shot(`signup-success-${viewport}`) });

    await p.goto("/forgot-password");
    // With no mail the page says so straight away and shows no form.
    if (await p.page.locator("#email").isVisible().catch(() => false)) {
      await p.page.fill("#email", DEMO.player);
      await p.page.getByRole("button", { name: t("auth.forgot.submit") }).click();
      await p.settle();
    }
    const forgot = await body(p);
    out.push({ section, id: "C10", name: `forgot password with no mail ${viewport}`, pass: /cannot send email/.test(forgot) && /coach can't reset|coach cannot reset/i.test(forgot), detail: { text: forgot.slice(0, 600), shot: await p.shot(`forgot-no-mail-${viewport}`) } });
    await p.close();
  }
  // An account already locked for consent: what sign-in says about mail.
  const locked = await account("locked", "player");
  for (const [state, sentAt, want] of [["never-sent", "NULL", /no approval email has been sent/], ["expired", "now() - interval '45 days'", /has expired/]]) {
    sql(`UPDATE users SET "guardianConsentRequired"=true, "guardianEmail"='g@e2e.test', "guardianConsentAt"=NULL, "guardianConsentSentAt"=${sentAt} WHERE email='${locked.email}'`);
    const p = await person("locked", "mobile");
    await p.goto("/login");
    await p.page.fill("#email", locked.email);
    await p.page.fill("#password", NEW_PASSWORD);
    await p.page.getByRole("button", { name: t("auth.signIn"), exact: true }).click();
    await p.settle();
    const text = await body(p);
    check("B3", `locked child, link ${state}: sign-in message is true`, want.test(text) && !/We've emailed them a link — you can/.test(text), { text: text.slice(0, 700), shot: await p.shot(`login-locked-${state}`) });
    await p.close();
  }
}

async function trainingsAndConnections() {
  const coach = await account("tcoach", "coach");
  const coach2 = await account("tcoachb", "coach");
  const player = await account("tplayer", "player");
  await connect(coach, player);
  await connect(coach2, player);
  await api(coach, "POST", "/api/trainings", { title: "Needs review session", trainingType: "individual", playerIds: [player.user.id], startDate: new Date(Date.now() - 7200000).toISOString(), endDate: new Date(Date.now() - 3600000).toISOString() });
  for (const viewport of ["mobile", "desktop"]) {
    for (const [role, who] of [["coach", coach], ["player", player]]) {
      const p = await signIn(who, `tr-${role}`, viewport);
      await p.goto("/trainings");
      const selected = await p.page.locator('main [role="tab"][aria-selected="true"], main button[aria-pressed="true"]').allInnerTexts();
      const text = await main(p);
      check("C1", `${role} Trainings ${viewport} opens where the session is`, text.includes("Needs review session"), { selected, text: text.slice(0, 500), shot: await p.shot(`trainings-default-${role}-${viewport}`) });
      await p.goto("/connections");
      const c = await main(p);
      const copy = p.page.getByRole("button", { name: t("connections.myId.copy") });
      const shown = c.includes(who.user.publicId) && (await copy.isVisible().catch(() => false));
      await p.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: WEB });
      if (shown) await copy.click();
      const clip = await p.page.evaluate(() => navigator.clipboard.readText()).catch((e) => String(e));
      check("C4", `${role} Connections ${viewport} shows own ID and Copy copies it`, shown && clip === who.user.publicId, { clip, id: who.user.publicId, shot: await p.shot(`connections-id-${role}-${viewport}`) });
      await p.close();
    }
    const p = await signIn(player, "tr-request", viewport);
    await p.goto("/training-requests");
    await p.page.getByRole("button", { name: t("requests.request") }).first().click();
    const select = p.page.locator("#request-coach");
    const offered = await select.isVisible().catch(() => false);
    if (offered) {
      await select.click();
      await p.page.getByRole("option", { name: coach2.name }).click();
      await p.page.fill("#request-date", isoDay(viewport === "mobile" ? 5 : 6));
      await p.page.fill("#request-start", "10:00");
      await p.page.fill("#request-end", "11:00");
      await p.page.getByRole("button", { name: t("requests.form.send") }).click();
      await p.settle();
    }
    const got = await api(coach2, "GET", "/api/training-requests");
    const list = Array.isArray(got) ? got : got.items;
    check("C11", `player with two coaches can send to the second ${viewport}`, offered && list.length >= (viewport === "mobile" ? 1 : 2), { offered, received: list.length, shot: await p.shot(`request-second-coach-${viewport}`) });
    await p.close();
  }
}

async function matchForm() {
  const player = await account("mplayer", "player");
  const d = await signIn(player, "match-desktop", "desktop");
  await d.goto("/matches");
  await d.page.getByRole("button", { name: t("matches.logMatch") }).first().click();
  for (const [i, [a, b]] of [[6, 3], [6, 4]].entries()) {
    if (i && !(await d.page.locator(`#set-${i}-player`).count())) await d.page.getByRole("button", { name: /add set/i }).click();
    await d.page.fill(`#set-${i}-player`, String(a));
    await d.page.fill(`#set-${i}-opponent`, String(b));
  }
  const shown = (await d.page.locator("#match-result").innerText()).trim();
  await d.shot("match-form-result-from-score", false);
  await d.page.locator('form button[type="submit"]').click();
  await d.page.locator("#set-0-player").waitFor({ state: "detached", timeout: 6000 });
  const list = await api(player, "GET", "/api/matches");
  const m = (Array.isArray(list) ? list : list.items)[0];
  check("C2", "desktop match form fills the result from a finished score and stores it", shown === t("matches.result.win") && m.result === "win", { shown, stored: m.result, fromScore: m.resultFromScore });
  await d.close();

  const q = await signIn(player, "match-phone", "mobile");
  await q.goto("/dashboard");
  await q.page.getByRole("button", { name: t("nav.tabs.logAria") }).click();
  await q.page.getByRole("button", { name: new RegExp(`^${t("quick.menu.matchScore.title")}`) }).click();
  const sheet = q.page.getByRole("dialog");
  await sheet.locator("#quick-match-opponent").fill("Riley Stepper");
  await sheet.getByLabel(`${t("quick.player.set", { n: 1 })} — ${t("quick.player.you")}`).fill("6");
  await sheet.getByLabel(`${t("quick.player.set", { n: 1 })} — ${t("quick.player.them")}`).fill("2");
  await sheet.getByRole("button", { name: t("quick.player.submit") }).click();
  await sheet.getByText(t("quickSaved.title")).first().waitFor();
  await q.settle();
  const more = (k) => sheet.getByRole("button", { name: t("statsRecord.quick.more", { label: t(`matches.detail.${k}`) }) });
  const less = (k) => sheet.getByRole("button", { name: t("statsRecord.quick.less", { label: t(`matches.detail.${k}`) }) });
  const mark = q.mark();
  // Quick taps in a row, as a thumb would.
  for (let i = 0; i < 4; i++) await more("aces").click();
  await less("aces").click();
  await less("doubleFaults").click();
  await q.settle();
  await q.shot("quick-score-aces-steppers", false);
  const after = await api(player, "GET", "/api/matches");
  const s = (Array.isArray(after) ? after : after.items).find((x) => x.opponentName === "Riley Stepper");
  check("NEW", "aces/double-fault steppers: 4 up 1 down = 3 aces, one minus = 0 double faults", s?.stats?.aces === 3 && s?.stats?.doubleFaults === 0, { stats: s?.stats, ...clean(q, mark) });
  await q.close();
}

async function restore() {
  const who = await account("restore", "player");
  for (const viewport of ["mobile", "desktop"]) {
    const p = await signIn(who, "restore", viewport);
    await p.dismissFirstRun();
    for (const [label, fulfil] of [["429", { status: 429 }], ["500", { status: 500 }], ["offline", null]]) {
      await p.page.route("**/api/auth/me", (route) => (fulfil ? route.fulfill({ ...fulfil, contentType: "application/json", body: '{"message":"synthetic"}' }) : route.abort("internetdisconnected")));
      await p.page.reload();
      await p.page.waitForTimeout(2500);
      const text = await body(p);
      const token = await p.page.evaluate(() => !!localStorage.getItem("tennisai_token"));
      const held = text.includes(t("accountStatus.restore.title")) && token && !/\/login/.test(p.page.url());
      const shot = await p.shot(`restore-${label}-${viewport}`, false);
      await p.page.unroute("**/api/auth/me");
      await p.page.getByRole("button", { name: t("accountStatus.restore.retry") }).click({ timeout: 4000 }).catch(() => {});
      await p.settle();
      check("B2", `session check answering ${label} (${viewport}): kept, explained, recovers`, held && (await p.page.locator("main").count()) > 0 && /dashboard/.test(p.page.url()), { held, token, url: p.page.url(), text: text.slice(0, 300), shot });
    }
    await p.page.route("**/api/auth/me", (route) => route.fulfill({ status: 401, contentType: "application/json", body: '{"message":"synthetic"}' }));
    await p.page.reload();
    await p.page.waitForTimeout(2500);
    check("B2", `session check answering 401 (${viewport}) signs out`, /\/login/.test(p.page.url()), { url: p.page.url() });
    await p.close();
  }
}

// Shared tablet: a coach signs out and a player signs in on the same tab. The
// pages are reached by tapping, never by reloading, so anything still held in
// memory would show.
async function sharedTablet() {
  const coach = await account("kcoach", "coach");
  const player = await account("kplayer", "player");
  const secret = await account("zebulon", "player");
  await connect(coach, player);
  await connect(coach, secret);
  await api(coach, "POST", "/api/trainings", { title: "ZEBULONONLY session", trainingType: "individual", playerIds: [secret.user.id], startDate: new Date(Date.now() - 7200000).toISOString(), endDate: new Date(Date.now() - 3600000).toISOString(), coachNotes: "COACHSECRET note" });
  const SECRETS = /Zebulon|ZEBULONONLY|COACHSECRET/i;
  for (const viewport of ["mobile", "desktop"]) {
    const mobile = viewport === "mobile";
    const p = await signIn(coach, "tablet", viewport);
    await p.dismissFirstRun();
    const page = p.page;
    const sheet = page.getByRole("dialog").last();
    const goTo = async (href) => {
      if (!mobile) await page.locator(`aside nav a[href="${href}"]`).click();
      else {
        const tab = page.locator(`[data-testid="bottom-nav"] a[href="${href}"]`);
        if (await tab.count()) await tab.click();
        else {
          await page.locator('[data-testid="bottom-nav"]').getByRole("button", { name: t("nav.tabs.more"), exact: true }).click();
          await sheet.locator(`a[href="${href}"]`).click();
        }
      }
      await p.settle();
    };
    let coachSaw = "";
    for (const href of ["/players", "/notifications", "/calendar", "/trainings"]) {
      await goTo(href);
      coachSaw += await main(p);
    }
    // Leave a half-made session behind (the Session Builder keeps a draft).
    await goTo("/session-builder");
    await page.locator("#session-duration").click();
    await page.locator('[role="option"][aria-selected="false"]').first().click();
    await page.waitForTimeout(1500);
    const draftKeys = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("tennisai:draft:")));
    const before = await draftKeys();
    check("SEC", `control ${viewport}: coach had data on screen and a stored draft`, /Zebulon/.test(coachSaw) && before.length > 0, { before });
    // The server never answers the sign-out call: it must not matter.
    await page.route("**/api/auth/logout", () => {});
    if (mobile) {
      await page.locator('[data-testid="bottom-nav"]').getByRole("button", { name: t("nav.tabs.more"), exact: true }).click();
      await sheet.getByRole("button", { name: t("dashboard.actions.logout") }).click();
    } else {
      await page.locator("aside").getByRole("button", { name: t("dashboard.account.menuAria") }).click();
      await page.getByRole("menuitem", { name: t("dashboard.actions.logout") }).click();
    }
    const out_ = await page.waitForURL(/login|\/$/, { timeout: 4000 }).then(() => true, () => false);
    const left = await draftKeys();
    check("SEC", `${viewport}: sign-out is immediate even if the server never answers, drafts and token gone`, out_ && !left.length && !(await page.evaluate(() => localStorage.getItem("tennisai_token"))), { url: page.url(), left });
    await page.unroute("**/api/auth/logout");
    if (!/login/.test(page.url())) await page.getByRole("link", { name: t("navbar.signIn") }).first().click();
    await page.evaluate((source) => {
      window.__leaks = [];
      const re = new RegExp(source, "i");
      new MutationObserver(() => {
        const hit = document.body.innerText.match(re);
        if (hit && window.__leaks.length < 10) window.__leaks.push(`${location.pathname}: ${hit[0]}`);
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    }, SECRETS.source);
    await page.fill("#email", player.email);
    await page.fill("#password", NEW_PASSWORD);
    await page.getByRole("button", { name: t("auth.signIn"), exact: true }).click();
    await page.waitForURL(/dashboard/);
    await p.settle();
    await p.dismissFirstRun();
    for (const href of ["/notifications", "/calendar", "/trainings", "/connections", "/training-requests", "/training-plans", "/finance", "/dashboard"]) await goTo(href === "/dashboard" ? "/dashboard" : href).catch((e) => check("SEC", `tablet navigation to ${href} ${viewport}`, false, { error: String(e).slice(0, 200) }));
    const marker = await page.evaluate(() => window.__leaks);
    check("SEC", `${viewport}: player on the same tab never sees anything of the coach's`, Array.isArray(marker) && marker.length === 0, { leaks: marker, shot: await p.shot(`shared-tablet-${viewport}`) });
    await p.close();
  }
}

// What must still work, and still say "off", after the security changes.
async function afterSecurity() {
  const who = await account("mailchange", "player");
  const next = `changed-${stamp}@e2e.test`;
  const r = await call("PATCH", "/api/me/profile", { token: who.token, body: { email: next } });
  const again = await call("POST", "/api/auth/login", { body: { email: next, password: NEW_PASSWORD } });
  check("SEC", "profile email change still works with no mail, and the new address signs in", r.status === 200 && again.status === 200, { patch: r.status, login: again.status, body: r.text.slice(0, 200) });
  const dk = await login(DEMO.coach);
  const ai = await api(dk, "GET", "/api/ai/status");
  check("SEC", "AI status reports itself off", JSON.stringify(ai).match(/false/) && !/"(enabled|configured|available)":true/.test(JSON.stringify(ai)), ai);
}

const SIZES = { phone: { width: 390, height: 844 }, small: { width: 320, height: 568 }, landscape: { width: 844, height: 390 }, desktop: { width: 1280, height: 800 } };

async function publicPages() {
  for (const [size, dims] of Object.entries(SIZES)) {
    const p = await person(`public-${size}`, size === "desktop" ? "desktop" : "mobile", { size: dims });
    for (const path of ["/", "/login", "/signup", "/forgot-password", "/reset-password", "/verify-email", "/guardian-consent", "/privacy", "/terms", "/status", "/nope"]) {
      const mark = p.mark();
      await p.goto(path);
      const seen = await p.inspect();
      const c = clean(p, mark);
      // The not-found page logs the missing address itself.
      if (path === "/nope") c.console = c.console.filter((m) => !/404 Error: User attempted|status of 404/.test(m));
      // A link page opened without its token is expected to be refused.
      const failed = c.failed.filter((f) => !(f.status === 400 && /verify-email|guardian-consent|reset-password/.test(f.url)));
      const shot = await p.shot(`public-${size}-${path === "/" ? "landing" : path}`, path === "/");
      check("R", `${path} ${size}: renders, no overflow, no console errors, no raw keys`, seen.textLength > (path === "/nope" ? 5 : 40) && seen.overflowX <= 2 && !c.console.length && !failed.length && !seen.rawKeys.length, { overflowX: seen.overflowX, console: c.console, failed, raw: seen.rawKeys, shot });
      if (!["/", "/login", "/signup"].includes(path)) continue;
      const perf = await p.page.evaluate(async () => {
        const ball = () => document.querySelector("[data-ball-ground]");
        const at = () => (ball() ? getComputedStyle(ball()).transform + getComputedStyle(document.querySelector("[data-ball-lift]")).transform : null);
        const first = at();
        let long = 0;
        let worst = 0;
        new PerformanceObserver((l) => l.getEntries().forEach((e) => (long++, (worst = Math.max(worst, e.duration))))).observe({ type: "longtask" });
        let frames = 0;
        const start = performance.now();
        await new Promise((res) => {
          const tick = () => (++frames, performance.now() - start < 3000 ? requestAnimationFrame(tick) : res());
          requestAnimationFrame(tick);
        });
        const box = document.querySelector("[data-court-ball] svg")?.getBoundingClientRect();
        return { ball: !!ball(), moved: first !== at(), fps: Math.round(frames / 3), longTasks: long, worstLongTaskMs: Math.round(worst), ballBox: box && [Math.round(box.x), Math.round(box.y), Math.round(box.width)], motion: document.querySelector("[data-court-ball]")?.getAttribute("data-ball-motion") };
      });
      check("NEW", `${path} ${size}: ball animates and page stays responsive`, perf.ball && perf.moved && perf.fps >= 20 && perf.worstLongTaskMs < 250, perf);
      // Nothing decorative may sit on top of a control.
      const blocked = await p.page.evaluate(() =>
        [...document.querySelectorAll("a[href], button, input, select, textarea")]
          .filter((el) => el.getClientRects().length)
          .flatMap((el) => {
            el.scrollIntoView({ block: "center" });
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return hit && (el === hit || el.contains(hit) || hit.contains(el) || hit.closest("label")) ? [] : [(el.innerText || el.id || el.getAttribute("aria-label") || el.tagName).slice(0, 30)];
          }),
      );
      check("R", `${path} ${size}: every control can be clicked`, blocked.length === 0, { blocked });
      const anchors = await p.page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute("href")).filter((h) => h.length > 1 && !document.getElementById(h.slice(1))));
      if (path === "/") check("R", `landing ${size}: every in-page anchor has a target`, anchors.length === 0, { anchors });
      await p.page.evaluate(() => window.scrollTo(0, 0));
      await p.shot(`public-${size}-${path === "/" ? "landing" : path}-fold`, false);
    }
    await p.page.evaluate(() => localStorage.setItem("tennisai_locale", "es"));
    for (const path of ["/", "/login", "/signup"]) {
      await p.goto(path);
      const seen = await p.inspect();
      check("R", `${path} ${size} in Spanish: no overflow or raw keys`, seen.overflowX <= 2 && !seen.rawKeys.length, { overflowX: seen.overflowX, raw: seen.rawKeys, shot: await p.shot(`public-es-${size}-${path === "/" ? "landing" : path}`, false) });
    }
    await p.close();
  }
  const still = await person("public-reduced", "desktop", { reducedMotion: "reduce" });
  for (const path of ["/", "/login"]) {
    await still.goto(path);
    const motion = await still.page.locator("[data-court-ball]").first().getAttribute("data-ball-motion").catch(() => null);
    check("NEW", `${path} with reduced motion: ball stands still`, motion === "still", { motion });
  }
  await still.close();
}

export async function scenarios(results, flush) {
  out = results;
  for (const [name, fn] of Object.entries({ stats, focus, finance, access, minors, trainingsAndConnections, matchForm, restore, sharedTablet, afterSecurity, publicPages })) {
    section = name;
    console.log(`— scenario ${name}`);
    relief(1);
    try {
      await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("scenario timed out")), 8 * 60000).unref())]);
    } catch (err) {
      check("harness", `${name} died`, false, { error: String(err.stack ?? err).slice(0, 900) });
    }
    flush();
  }
}
