// Targeted checks for things the broad pass flagged, plus journeys it did not cover.
import { t, person, relief } from "./harness.mjs";
import { call, login, NEW_PASSWORD, isoDay } from "./lib.mjs";
import { tapQuick } from "./flows.mjs";

const stamp = Date.now().toString(36);

async function account(key, role) {
  const email = `probe-${key}-${stamp}@e2e.test`;
  const r = await call("POST", "/api/auth/signup", { body: { email, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, firstName: `Probe${key}`, lastName: "Synthetic", role, dateOfBirth: "1990-01-01", termsAccepted: true } });
  if (r.status !== 201) throw new Error(`signup ${key}: ${r.status} ${r.text}`);
  return { email, ...(await login(email, NEW_PASSWORD)) };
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

// Which elements make the page wider than the phone?
const culprits = (page) =>
  page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    const main = document.querySelector("main");
    const wide = [...main.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > limit + 2);
    const outermost = wide.filter((el) => !wide.includes(el.parentElement));
    return {
      viewportWidth: limit,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      outermost: outermost.slice(0, 6).map((el) => ({ tag: el.tagName, class: String(el.className).slice(0, 140), width: Math.round(el.getBoundingClientRect().width), right: Math.round(el.getBoundingClientRect().right), text: el.innerText?.replace(/\s+/g, " ").slice(0, 80) })),
      widest: [...main.querySelectorAll(".truncate")].map((el) => ({ scroll: el.scrollWidth, text: el.innerText.slice(0, 80) })).sort((a, b) => b.scroll - a.scroll).slice(0, 3),
    };
  });

export async function probes(flush) {
  const results = [];
  const coach = await account("coach", "coach");
  const player = await account("player", "player");
  const parent = await account("parent", "observer");
  const fresh = await account("fresh", "player");
  await connect(coach, player);
  await connect(parent, player);
  await api(coach, "POST", "/api/trainings", { title: "Probe session", trainingType: "individual", playerIds: [player.user.id], startDate: new Date(Date.now() - 7200000).toISOString(), endDate: new Date(Date.now() - 3600000).toISOString() });

  const probe = async (name, fn) => {
    relief();
    const x = { name, ok: true, notes: [] };
    try {
      await fn(x);
    } catch (err) {
      x.ok = false;
      x.error = String(err.message ?? err).split("\n").slice(0, 10).join(" | ");
    }
    results.push(x);
    console.log(x.ok ? "ok" : "FAIL", name, x.error ?? "");
    flush();
  };
  const signIn = async (who, label, viewport = "mobile") => {
    const p = await person(label, viewport);
    await p.login(who.email, NEW_PASSWORD);
    await p.goto("/dashboard");
    return p;
  };
  const text = async (p) => (await p.page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 1200);

  for (const [name, who] of [["player-with-activity", player], ["player-brand-new", fresh], ["parent", parent], ["coach", coach]]) {
    await probe(`phone dashboard width: ${name}`, async (x) => {
      const p = await signIn(who, `probe-${name}`);
      Object.assign(x, await culprits(p.page));
      x.shot = await p.shot(`probe-dashboard-${name}`, false);
      await p.close();
    });
  }

  for (const [name, who] of [["player-brand-new", fresh], ["player-with-activity", player]]) {
    await probe(`phone quick actions open: ${name}`, async (x) => {
      const p = await signIn(who, `probe-qa-${name}`);
      await p.page.getByRole("button", { name: t("nav.tabs.logAria") }).click();
      await p.page.waitForTimeout(1500);
      x.shot = await p.shot(`probe-quick-actions-${name}`, false);
      for (const key of ["checkIn.menu.title", "quick.menu.matchScore.title"]) {
        await tapQuick(p.page, t(key), x.notes);
        await p.settle();
        await p.shot(`probe-quick-${name}-${key}`, false);
        await p.page.getByRole("button", { name: t("quick.back") }).evaluate((el) => el.click());
        await p.page.waitForTimeout(500);
      }
      await p.close();
    });
  }

  // Can all four be tapped? Brand-new account, account with activity, and the
  // same account with the overflowing dashboard cards allowed to shrink.
  const four = ["checkIn.menu.title", "quick.menu.matchScore.title", "quickEntry.menu.string.title", "quickEntry.menu.expense.title"];
  for (const [name, who, css] of [["brand-new", fresh, null], ["with-activity", player, null], ["with-activity-old-overflow-forced-back", player, "main .grid > *, main .flex > * { min-width: auto !important }"]]) {
    await probe(`four real taps: ${name}`, async (x) => {
      const q = await signIn(who, `probe-taps-${name}`);
      for (const key of four) {
        await q.goto("/dashboard");
        if (css) await q.page.addStyleTag({ content: css });
        x.control = css ? "min-width forced back to auto" : null;
        await q.page.waitForTimeout(300);
        x.layoutWidth = await q.page.evaluate(() => window.innerWidth);
        const opened = await q.page.getByRole("button", { name: t("nav.tabs.logAria") }).click({ timeout: 6000 }).then(() => true, (e) => e);
        if (opened !== true) {
          if (!css) throw opened;
          x.notes.push("CONTROL: tap on Log is blocked, as expected");
          break;
        }
        await q.page.waitForTimeout(1500);
        if (key === four[0]) x.shot = await q.shot(`probe-taps-${name}`, false);
        if (!css) await tapQuick(q.page, t(key), x.notes);
        else {
          // Control: with the old overflow forced back, a tap must be blocked,
          // which shows this measurement can still fail.
          const button = q.page.getByRole("button", { name: new RegExp(`^${t(key)}`) });
          const open = await button.isVisible().catch(() => false);
          x.notes.push(open ? `${t(key)}: sheet opened` : "sheet did not open");
          break;
        }
      }
      await q.close();
    });
  }

  // Every player quick action, end to end.
  await api(player, "POST", `/api/players/${player.user.id}/equipment`, { category: "racket", name: "Probe Racket" });
  const p = await signIn(player, "probe-player");
  const action = async (title, fill) => {
    await probe(`quick action: ${title}`, async (x) => {
      await p.goto("/dashboard");
      await p.page.getByRole("button", { name: t("nav.tabs.logAria") }).click();
      await tapQuick(p.page, title, x.notes);
      const d = p.page.getByRole("dialog");
      const mark = p.mark();
      try {
        await fill(d);
        await d.getByText(t("quickSaved.title")).first().waitFor();
        await p.settle();
        x.said = (await d.innerText()).replace(/\s+/g, " ");
      } finally {
        Object.assign(x, p.since(mark));
        x.shot = await p.shot(`probe-quick-${title}`, false);
        x.dialog = (await d.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 600);
      }
    });
  };
  const click = (loc) => loc.click({ timeout: 5000 }).catch(() => loc.evaluate((el) => el.click()));
  await action(t("checkIn.menu.title"), async (d) => {
    await click(d.getByRole("group", { name: t("training.feedback.energyLabel") }).getByRole("button", { name: "4", exact: true }));
    await click(d.getByRole("group", { name: t("checkIn.feeling") }).getByRole("button").first());
  });
  await action(t("quick.menu.matchScore.title"), async (d) => {
    await d.locator("#quick-match-opponent").fill("Riley Rival");
    await d.getByLabel(`${t("quick.player.set", { n: 1 })} — ${t("quick.player.you")}`).fill("6");
    await d.getByLabel(`${t("quick.player.set", { n: 1 })} — ${t("quick.player.them")}`).fill("3");
    await click(d.getByRole("button", { name: t("quick.player.submit") }));
  });
  await action(t("quickEntry.menu.string.title"), async (d) => {
    await click(d.getByRole("button", { name: t("quickEntry.string.other"), exact: true }));
    await d.locator("#quick-string-tension").fill("22.5");
    await click(d.getByRole("button", { name: t("quickEntry.string.submit") }));
  });
  await action(t("quickEntry.menu.expense.title"), async (d) => {
    await d.locator("#quick-expense-amount").fill("47");
    await click(d.getByRole("group", { name: t("quickEntry.expense.category") }).getByRole("button").first());
    await click(d.getByRole("button", { name: t("quickEntry.expense.submit") }));
  });
  await p.close();

  const c = await signIn(coach, "probe-coach", "desktop");
  await probe("coach player file after quick actions", async (x) => {
    await c.goto(`/players/${player.user.id}`);
    const all = (await c.page.locator("main").innerText()).replace(/\s+/g, " ");
    x.found = { opponentName: all.includes("Riley Rival"), expense47: /€\s?47|47\s?€/.test(all), tension: /22[.,]5/.test(all), checkIn: !/No feedback from/.test(all) };
    x.text = all.slice(0, 2500);
    x.shot = await c.shot("probe-coach-player-file");
  });

  await probe("session builder: generate and save to the player's plan", async (x) => {
    await c.goto("/session-builder");
    const mark = c.mark();
    await c.page.getByRole("button", { name: t("session.generate") }).click();
    await c.settle();
    x.generatedApiCalls = c.since(mark).apiCalls;
    x.screen = await text(c);
    x.shot = await c.shot("probe-session-builder");
    await c.page.getByRole("button", { name: t("session.saveToPlan") }).click();
    await c.page.locator("#session-assign-player").click();
    await c.page.getByRole("option").first().click();
    await c.page.getByRole("button", { name: t("session.save"), exact: true }).click();
    await c.settle();
    Object.assign(x, c.since(mark));
    x.playerPlans = (await api(player, "GET", "/api/training-plans")).length;
  });
  await probe("player opens the saved training plan", async (x) => {
    const q = await signIn(player, "probe-player-plan");
    await q.goto("/training-plans");
    x.screen = await text(q);
    x.shot = await q.shot("probe-player-plan");
    await q.close();
  });

  await probe("player requests a training, coach approves", async (x) => {
    const q = await signIn(player, "probe-player-req");
    await q.goto("/training-requests");
    await q.page.getByRole("button", { name: t("requests.request") }).first().click();
    await q.page.fill("#request-date", isoDay(5));
    await q.page.fill("#request-start", "10:00");
    await q.page.fill("#request-end", "11:00");
    await q.page.getByRole("button", { name: t("requests.form.send") }).click();
    await q.settle();
    x.playerSees = await text(q);
    await c.goto("/training-requests");
    await c.page.locator("main").getByText("Probeplayer Synthetic").first().click();
    await c.page.getByRole("button", { name: t("requests.detail.approve") }).click();
    await c.settle();
    x.coachSees = await text(c);
    x.shot = await c.shot("probe-request-approved");
    await c.goto("/calendar");
    x.coachCalendar = await text(c);
    await q.close();
  });

  await probe("player finds a second coach by ID", async (x) => {
    const coach2 = await account("coachb", "coach");
    const q = await signIn(player, "probe-player-conn");
    await q.goto("/connections");
    await q.page.getByRole("button", { name: t("connections.newRequest") }).first().click();
    const d = q.page.getByRole("dialog");
    await d.locator("#publicId").fill(coach2.user.publicId.toLowerCase());
    await d.getByRole("button", { name: t("connections.dialog.lookup") }).click();
    await q.settle();
    await d.getByRole("button", { name: t("connections.dialog.send") }).click();
    await d.getByText(t("connections.dialog.sentTitle")).waitFor();
    x.notes.push("lower-case ID accepted");
    await q.close();
  });
  await probe("coach creates a training on the Trainings page", async (x) => {
    await c.goto("/trainings");
    const mark = c.mark();
    await c.page.getByRole("button", { name: t("training.create") }).first().click();
    const d = c.page.getByRole("dialog");
    await d.locator("#training-title").fill("UI made session");
    const day = isoDay(-1);
    await d.locator("#training-start").fill(`${day}T10:00`);
    await d.locator("#training-end").fill(`${day}T11:00`);
    await d.locator("label", { hasText: "Probeplayer" }).click();
    await d.getByRole("button", { name: t("training.form.createTitle") }).click();
    await d.waitFor({ state: "hidden" });
    await c.settle();
    Object.assign(x, c.since(mark));
    x.screen = await text(c);
    x.shot = await c.shot("probe-training-created");
  });
  await probe("coach opens the past session and takes the register", async (x) => {
    await c.goto("/trainings");
    const mark = c.mark();
    await c.page.locator("main").getByText("UI made session").first().click();
    await c.page.waitForTimeout(800);
    const sheet = c.page.getByRole("dialog").last();
    x.detail = (await sheet.innerText()).replace(/\s+/g, " ").slice(0, 900);
    x.shot = await c.shot("probe-session-detail", false);
    await sheet.getByRole("button", { name: /^Present$/ }).first().click();
    await c.settle();
    Object.assign(x, c.since(mark));
    x.after = (await sheet.innerText()).replace(/\s+/g, " ").slice(0, 900);
    const all = await api(coach, "GET", "/api/trainings");
    const made = (Array.isArray(all) ? all : all.items).find((r) => r.title === "UI made session");
    x.stored = JSON.stringify(made.attendance ?? made.participants ?? made).slice(0, 300);
    if (!/present/i.test(x.stored)) throw new Error(`register not stored: ${x.stored}`);
  });
  await probe("coach adds a calendar event", async (x) => {
    await c.goto("/calendar");
    const mark = c.mark();
    await c.page.getByRole("button", { name: t("calendar.addEvent") }).click();
    const d = c.page.getByRole("dialog");
    x.form = (await d.innerText()).replace(/\s+/g, " ").slice(0, 500);
    for (const input of await d.locator("input:visible").all()) {
      const type = (await input.getAttribute("type")) ?? "text";
      if (type === "datetime-local") await input.fill(`${isoDay(2)}T10:00`);
      else if (type === "date") await input.fill(isoDay(2));
      else if (type === "time") await input.fill("10:00");
      else if (type === "text" && !(await input.inputValue())) await input.fill("UI event");
    }
    const ends = d.locator('input[type="datetime-local"]');
    if ((await ends.count()) > 1) await ends.nth(1).fill(`${isoDay(2)}T11:00`);
    for (const combo of await d.getByRole("combobox").all()) {
      if (!/select|choose/i.test(await combo.innerText())) continue;
      await combo.click();
      await c.page.getByRole("option").first().click();
    }
    x.submitDisabled = await d.getByRole("button", { name: /save|create|add/i }).last().isDisabled();
    await d.getByRole("button", { name: /save|create|add/i }).last().click();
    await d.waitFor({ state: "hidden" });
    await c.settle();
    Object.assign(x, c.since(mark));
    x.screen = await text(c);
  });
  await probe("player adds a tournament from its page", async (x) => {
    const q = await signIn(player, "probe-player-tournament");
    const list = await api(player, "GET", "/api/tournaments");
    const upcoming = (Array.isArray(list) ? list : list.items).filter((r) => r.startDate > isoDay(10)).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    await q.goto(`/tournaments/${upcoming.id}`);
    const mark = q.mark();
    await q.page.getByRole("button", { name: t("tournaments.detail.addToCalendar") }).click();
    await q.page.waitForTimeout(800);
    const d = q.page.getByRole("dialog");
    if (await d.isVisible().catch(() => false)) {
      x.form = (await d.innerText()).replace(/\s+/g, " ").slice(0, 500);
      await d.getByRole("button", { name: /add|save|confirm/i }).last().click();
    }
    await q.settle();
    Object.assign(x, q.since(mark));
    x.screen = await text(q);
    x.entries = (await api(player, "GET", "/api/player-tournaments")).length;
    x.shot = await q.shot("probe-player-tournament");
    await q.close();
  });
  await c.close();

  await probe("linked parent opens Finance and waits 20 s", async (x) => {
    const q = await signIn(parent, "probe-parent", "desktop");
    const mark = q.mark();
    await q.page.locator('aside nav a[href="/finance"]').click();
    await q.page.waitForTimeout(20000);
    const net = q.since(mark);
    x.apiCalls = net.apiCalls;
    x.denied = net.denied.map((d) => `${d.status} ${d.url}`);
    x.console = net.console;
    x.screen = await text(q);
    x.skeletons = await q.page.locator("main .animate-pulse").count();
    x.shot = await q.shot("probe-parent-finance-after-20s", false);
    await q.close();
  });
  await probe("player grants the parent finance access, parent reloads Finance", async (x) => {
    await api(player, "PUT", `/api/players/${player.user.id}/finance/access/${parent.user.id}`, { level: "view" });
    const q = await signIn(parent, "probe-parent2", "desktop");
    await q.goto("/finance");
    x.screen = await text(q);
    x.shot = await q.shot("probe-parent-finance-granted", false);
    await q.close();
  });
  return results;
}
