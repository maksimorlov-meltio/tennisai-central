// The journeys the product exists for, with brand-new synthetic accounts.
// A failing step is recorded and the run goes on. Where a later step depends on
// a failed one, the state is created through the API and marked "fallback".
import { t, person } from "./harness.mjs";
import { call, login as apiLogin, NEW_PASSWORD, isoDay } from "./lib.mjs";

// A real tap first. If Playwright cannot land one, note it and dispatch the click
// so the form behind the button still gets tested.
export async function tapQuick(page, title, notes) {
  const button = page.getByRole("button", { name: new RegExp(`^${title}`) });
  try {
    await button.click({ timeout: 6000 });
    notes?.push(`${title}: real tap worked`);
  } catch (err) {
    const box = await button.boundingBox().catch(() => null);
    notes?.push(`${title}: REAL TAP FAILED box=${JSON.stringify(box)} viewport=${JSON.stringify(page.viewportSize())} :: ${String(err.message).replace(/<button[^>]*>/g, "<button>").split("\n").slice(0, 14).join(" | ")}`);
    await button.evaluate((el) => el.click());
  }
}

export async function flows(vp, steps) {
  const mobile = vp === "mobile";
  const stamp = `${vp}-${Date.now().toString(36)}`;
  const who = {};
  const actors = {};
  for (const [key, role, first] of [["coach", "coach", "Casey"], ["player", "player", "Pat"], ["parent", "observer", "Morgan"]]) {
    who[key] = { role, firstName: first, lastName: `Synthetic${vp === "mobile" ? "M" : "D"}`, email: `${key}-${stamp}@e2e.test` };
    actors[key] = await person(`new-${key}`, vp);
  }
  const { coach, player, parent } = actors;

  async function step(flow, name, p, fn, fallback) {
    const mark = p.mark();
    const rec = { viewport: vp, flow, step: name, actor: p.label, ok: true };
    try {
      p.newIp();
      rec.note = await fn(p.page);
    } catch (err) {
      rec.ok = false;
      rec.note = String(err.message ?? err).split("\n").slice(0, 6).join(" | ").slice(0, 600);
    }
    await p.settle(8000);
    Object.assign(rec, p.since(mark));
    const seen = await p.inspect().catch(() => ({}));
    rec.path = seen.path;
    rec.alerts = seen.alerts;
    rec.screen = seen.text;
    rec.shot = await p.shot(`flow-${vp}-${flow}-${String(steps.length).padStart(3, "0")}-${name}`);
    // Toasts and dialog text live outside <main>.
    rec.toasts = await p.page.locator("[data-sonner-toast]").allInnerTexts().catch(() => []);
    if (!rec.ok) {
      rec.dialog = (await p.page.getByRole("dialog").last().innerText({ timeout: 1000 }).catch(() => "")).slice(0, 500);
      await p.page.keyboard.press("Escape").catch(() => {});
      if (fallback) {
        try {
          rec.fallback = (await fallback()) ?? "state created through the API";
        } catch (e) {
          rec.fallback = `fallback failed: ${String(e).slice(0, 200)}`;
        }
      }
    }
    steps.push(rec);
    return rec.ok;
  }
  const btn = (page, name, exact = true) => page.getByRole("button", { name, exact }).first();
  const mainText = async (page) => (await page.locator("main").innerText()).replace(/\s+/g, " ");
  const mustSee = async (page, needle) => {
    await page.locator("body").getByText(needle).first().waitFor({ state: "visible", timeout: 6000 }).catch(() => {
      throw new Error(`"${needle}" is not on screen`);
    });
  };
  const api = {};
  const apiAs = async (key) => (api[key] ??= await apiLogin(who[key].email, NEW_PASSWORD));
  const apiCall = async (key, method, path, body) => {
    const r = await call(method, path, { token: (await apiAs(key)).token, body });
    if (r.status >= 300) throw new Error(`${method} ${path} -> ${r.status} ${r.text.slice(0, 200)}`);
    return r.json?.data;
  };

  // ── Sign up, sign in, read own public ID ────────────────────────────────
  for (const key of ["coach", "player", "parent"]) {
    const u = who[key];
    const p = actors[key];
    await step("signup", `${key}-signup`, p, async (page) => {
      await p.goto("/signup");
      await page.locator("form button", { hasText: t(`auth.signUp.roles.${u.role}.description`) }).click();
      await page.fill("#firstName", u.firstName);
      await page.fill("#lastName", u.lastName);
      await page.fill("#email", u.email);
      await page.fill("#dateOfBirth", key === "player" ? isoDay(-365 * 17 - 30) : "1985-03-02");
      await page.fill("#password", NEW_PASSWORD);
      await page.fill("#confirmPassword", NEW_PASSWORD);
      await page.click("#terms");
      await btn(page, t("auth.signUp.submit")).click();
      await btn(page, t("auth.goToLogin")).waitFor();
      return (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300);
    }, async () => {
      const r = await call("POST", "/api/auth/signup", { body: { email: u.email, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, firstName: u.firstName, lastName: u.lastName, role: u.role, dateOfBirth: "1985-03-02", termsAccepted: true, ageConfirmed: true } });
      return `API signup ${r.status}`;
    });
    await step("signup", `${key}-first-login`, p, async () => p.login(u.email, NEW_PASSWORD));
    await step("signup", `${key}-empty-dashboard`, p, async (page) => {
      await p.goto("/dashboard");
      await p.dismissFirstRun();
      return (await mainText(page)).slice(0, 500);
    });
    await step("signup", `${key}-find-own-id`, p, async (page) => {
      await p.goto("/profile");
      u.publicId = (await page.locator("main code").first().innerText()).trim();
      await p.goto("/connections");
      const onConnections = (await mainText(page)).includes(u.publicId);
      return `ID ${u.publicId}; shown on Connections page: ${onConnections}`;
    }, async () => {
      u.publicId = (await apiAs(key)).user.publicId;
    });
    u.publicId ??= (await apiAs(key).catch(() => null))?.user.publicId;
    u.id = (await apiAs(key).catch(() => null))?.user.id;
  }
  const playerName = `${who.player.firstName} ${who.player.lastName}`;
  const coachName = `${who.coach.firstName} ${who.coach.lastName}`;

  // ── Connect (a) and (f) ─────────────────────────────────────────────────
  async function requestConnection(page, p, targetId) {
    await p.goto("/connections");
    await btn(page, t("connections.newRequest")).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("#publicId").fill(targetId);
    await dialog.getByRole("button", { name: t("connections.dialog.lookup") }).click();
    await p.settle();
    await dialog.getByRole("button", { name: t("connections.dialog.send") }).click({ timeout: 5000 });
    await dialog.getByText(t("connections.dialog.sentTitle")).waitFor();
    await dialog.getByRole("button", { name: t("connections.dialog.done") }).click();
    return "request sent";
  }
  const apiConnect = (from, to) => async () => {
    const list = await apiCall(to, "GET", "/api/connections");
    let req = list.find((r) => [r.fromUserId, r.toUserId].includes(who[from].id));
    req ??= await apiCall(from, "POST", "/api/connections", { toUserId: who[to].id, toPublicId: who[to].publicId });
    if (req.status !== "active") await apiCall(to, "PATCH", `/api/connections/${req.id}`, { status: "active" });
  };
  await step("a-connect", "coach-finds-player-by-id", coach, (page) => requestConnection(page, coach, who.player.publicId));
  await step("a-connect", "player-sees-notification", player, async (page) => {
    await player.goto("/notifications");
    await mustSee(page, "wants to connect");
    return "notification listed";
  });
  await step("a-connect", "player-approves", player, async (page) => {
    await player.goto("/connections");
    await btn(page, t("connections.approve"), false).click();
    await player.settle();
    return (await mainText(page)).slice(0, 300);
  }, apiConnect("coach", "player"));
  await step("a-connect", "coach-sees-player-on-players", coach, async (page) => {
    await coach.goto("/players");
    await mustSee(page, playerName);
    return (await mainText(page)).slice(0, 400);
  });
  await step("a-connect", "coach-opens-player-file", coach, async (page) => {
    await page.getByRole("link", { name: t("coachFile.openFor", { name: playerName }) }).click();
    await page.waitForURL(/players\/.+/);
    await coach.settle();
    return (await mainText(page)).slice(0, 600);
  });

  // ── Coach logs a session (quick action on phone) ────────────────────────
  const apiTraining = async () => {
    await apiCall("coach", "POST", "/api/trainings", { title: "Fallback session", trainingType: "individual", playerIds: [who.player.id], startDate: new Date(Date.now() - 7200000).toISOString(), endDate: new Date(Date.now() - 3600000).toISOString() });
  };
  if (mobile) {
    await step("b-quick", "coach-quick-log-training", coach, async (page) => {
      await coach.goto("/dashboard");
      await btn(page, t("quick.trigger")).click();
      await page.getByRole("button", { name: new RegExp(t("quick.menu.logTraining.title")) }).click();
      await page.locator("#quick-training-who").click();
      await page.getByRole("option", { name: playerName }).click();
      const d = new Date(Date.now() - 2 * 3600000);
      const pad = (n) => String(n).padStart(2, "0");
      await page.fill("#quick-training-start", `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
      await btn(page, t("quick.coach.submit")).click();
      await page.getByRole("dialog").getByText(t("quickSaved.title")).first().waitFor();
      const said = await page.getByRole("dialog").innerText();
      await btn(page, t("quickSaved.done")).click();
      return said.replace(/\s+/g, " ").slice(0, 200);
    }, apiTraining);
  } else {
    await apiTraining().catch(() => {});
  }

  // ── Player quick actions (b) ────────────────────────────────────────────
  const openQuick = async (page, titleKey) => {
    await player.goto("/dashboard");
    await btn(page, t("quick.trigger")).click({ timeout: 4000 });
    await tapQuick(page, t(titleKey));
    return page.getByRole("dialog");
  };
  const saved = async (dialog) => {
    await dialog.getByText(t("quickSaved.title")).first().waitFor();
    await player.settle();
    const said = (await dialog.innerText()).replace(/\s+/g, " ").slice(0, 250);
    await player.shot(`flow-${vp}-saved-${Date.now().toString(36)}`, false);
    await dialog.getByRole("button", { name: t("quickSaved.done") }).click();
    return said;
  };
  const scores = [[6, 3], [4, 6], [7, 5]];
  const apiMatch = (i) => async () => {
    await apiCall("player", "POST", "/api/matches", { date: isoDay(-i - 1), surface: "hard", indoorOutdoor: "outdoor", format: "best_of_3", result: scores[i][0] > scores[i][1] ? "win" : "loss", scoreSets: [{ player: scores[i][0], opponent: scores[i][1] }] });
  };
  if (mobile) {
    await step("b-quick", "player-session-checkin", player, async (page) => {
      const d = await openQuick(page, "checkIn.menu.title");
      await d.getByRole("group", { name: t("training.feedback.energyLabel") }).getByRole("button", { name: "4", exact: true }).click();
      await d.getByRole("group", { name: t("checkIn.feeling") }).getByRole("button").first().click();
      return saved(d);
    });
    for (let i = 0; i < 3; i++) {
      await step(i === 0 ? "b-quick" : "c-stats", `player-match-score-${i + 1}`, player, async (page) => {
        const d = await openQuick(page, "quick.menu.matchScore.title");
        await d.locator("#quick-match-opponent").fill(`Riley Rival${i + 1}`);
        await d.getByLabel(`${t("quick.player.set", { n: 1 })} — ${t("quick.player.you")}`).fill(String(scores[i][0]));
        await d.getByLabel(`${t("quick.player.set", { n: 1 })} — ${t("quick.player.them")}`).fill(String(scores[i][1]));
        await d.getByRole("button", { name: t("quick.player.submit") }).click();
        return saved(d);
      }, apiMatch(i));
    }
    await step("b-quick", "player-string-job-with-no-racket", player, async (page) => {
      const d = await openQuick(page, "quickEntry.menu.string.title");
      await player.settle();
      return (await d.innerText()).replace(/\s+/g, " ").slice(0, 300);
    });
  } else {
    await step("b-quick", "desktop-has-no-quick-actions", player, async (page) => {
      await player.goto("/dashboard");
      return `quick-action buttons visible at 1280px: ${await btn(page, t("quick.trigger")).isVisible().catch(() => false)}`;
    });
    for (let i = 0; i < 3; i++) {
      await step("c-stats", `player-logs-match-on-matches-page-${i + 1}`, player, async (page) => {
        await player.goto("/matches");
        await btn(page, t("matches.logMatch")).click();
        await page.fill("#set-0-player", String(scores[i][0]));
        await page.fill("#set-0-opponent", String(scores[i][1]));
        await page.locator('form button[type="submit"]').click();
        await page.locator("#set-0-player").waitFor({ state: "detached", timeout: 6000 });
        return (await mainText(page)).slice(0, 300);
      }, apiMatch(i));
    }
  }
  await step("b-quick", "player-adds-racket-on-equipment", player, async (page) => {
    await player.goto("/equipment");
    await btn(page, t("equipment.addItem")).click();
    const d = page.getByRole("dialog");
    await d.locator("#equipment-name").fill("Synthetic Racket 98");
    await d.getByRole("button", { name: t("equipment.add.submit") }).click();
    await d.waitFor({ state: "hidden" });
    await mustSee(page, "Synthetic Racket 98");
    return "racket added (dialog default category)";
  }, async () => {
    await apiCall("player", "POST", `/api/players/${who.player.id}/equipment`, { category: "racket", name: "Synthetic Racket 98" });
  });
  if (mobile) {
    await step("b-quick", "player-string-job", player, async (page) => {
      const d = await openQuick(page, "quickEntry.menu.string.title");
      await d.getByRole("button", { name: t("quickEntry.string.other"), exact: true }).click();
      await d.locator("#quick-string-tension").fill("22.5");
      await d.getByRole("button", { name: t("quickEntry.string.submit") }).click();
      return saved(d);
    });
    await step("b-quick", "player-expense", player, async (page) => {
      const d = await openQuick(page, "quickEntry.menu.expense.title");
      await d.locator("#quick-expense-amount").fill("47");
      await d.getByRole("group", { name: t("quickEntry.expense.category") }).getByRole("button").first().click();
      await d.getByRole("button", { name: t("quickEntry.expense.submit") }).click();
      return saved(d);
    });
  } else {
    await apiCall("player", "POST", `/api/players/${who.player.id}/finance`, { category: "stringing", description: "Synthetic", amount: 47, date: isoDay(0) }).catch(() => {});
  }
  await step("b-quick", "coach-sees-it-in-player-file", coach, async (page) => {
    await coach.goto(`/players/${who.player.id}`);
    await coach.settle();
    const text = await mainText(page);
    const tabTexts = [];
    for (const tab of await page.locator('main [role="tab"]').all()) {
      await tab.click();
      await coach.settle();
      tabTexts.push(await mainText(page));
    }
    const all = [text, ...tabTexts].join(" ");
    const checks = { opponentName: /Rival\d/.test(all), expense47: /47([.,]00)?/.test(all), tension22_5: /22[.,]5/.test(all), racket: all.includes("Synthetic Racket 98"), checkInEnergy: /energy/i.test(all) };
    return `found in coach's player file: ${JSON.stringify(checks)} :: ${all.slice(0, 1500)}`;
  });
  await step("b-quick", "coach-finance-page", coach, async (page) => {
    await coach.goto("/finance");
    return (await mainText(page)).slice(0, 500);
  });
  await step("b-quick", "coach-notifications", coach, async (page) => {
    await coach.goto("/notifications");
    return (await mainText(page)).slice(0, 500);
  });

  // ── Stats (c) ───────────────────────────────────────────────────────────
  await step("c-stats", "player-opens-stats", player, async (page) => {
    await player.goto("/stats");
    return (await mainText(page)).slice(0, 1500);
  });
  await step("c-stats", "player-opens-matches", player, async (page) => {
    await player.goto("/matches");
    return (await mainText(page)).slice(0, 600);
  });

  // ── Team (d) ────────────────────────────────────────────────────────────
  await step("d-team", "coach-creates-team", coach, async (page) => {
    await coach.goto("/teams");
    await btn(page, t("empty.teams.action")).or(btn(page, t("teams.create"))).first().click();
    await page.locator("#team-name").fill("Synthetic Squad");
    await page.getByRole("dialog").getByRole("button", { name: t("teams.save") }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await mustSee(page, "Synthetic Squad");
    return "team created";
  }, async () => {
    await apiCall("coach", "POST", "/api/teams", { name: "Synthetic Squad" });
  });
  await step("d-team", "coach-opens-team-and-adds-player", coach, async (page) => {
    await coach.goto("/teams");
    await btn(page, t("coachTeam.open"), false).click();
    await coach.settle();
    await btn(page, t("coachTeam.add.open"), false).click();
    const d = page.getByRole("dialog");
    await d.locator("label", { hasText: playerName }).click();
    await d.getByRole("button", { name: "Add 1 player" }).click();
    await d.waitFor({ state: "hidden" });
    await coach.settle();
    await mustSee(page, playerName);
    return (await mainText(page)).slice(0, 700);
  });

  // ── Academy (e) ─────────────────────────────────────────────────────────
  const academyName = `Synthetic Academy ${vp}`;
  await step("e-academy", "coach-creates-academy", coach, async (page) => {
    await coach.goto("/academy");
    await page.fill("#academy-name", academyName);
    await btn(page, t("academy.create.submit")).click();
    await coach.settle();
    await mustSee(page, academyName);
    return (await mainText(page)).slice(0, 400);
  });
  await step("e-academy", "coach-invites-player", coach, async (page) => {
    await coach.goto("/academy/members");
    await page.getByRole("combobox", { name: t("academy.invite.choose") }).click();
    await page.getByRole("option", { name: new RegExp(playerName) }).click();
    await btn(page, t("academy.invite.submit")).click();
    await coach.settle();
    return (await mainText(page)).slice(0, 400);
  });
  await step("e-academy", "player-accepts-invitation", player, async (page) => {
    await player.goto("/academy");
    await btn(page, t("academy.invitation.accept")).click();
    await player.settle();
    return (await mainText(page)).slice(0, 400);
  });
  await step("e-academy", "coach-assigns-himself", coach, async (page) => {
    await coach.goto("/academy/structure");
    await page.getByRole("combobox", { name: t("academy.structure.chooseFor", { player: playerName }) }).click();
    const options = await page.getByRole("option").allInnerTexts();
    await page.getByRole("option", { name: new RegExp(coachName) }).click({ timeout: 3000 });
    await btn(page, t("academy.structure.assign")).click();
    await coach.settle();
    return `coach options: ${options.join(", ")} :: ${(await mainText(page)).slice(0, 500)}`;
  });

  // ── Parent (f) ──────────────────────────────────────────────────────────
  await step("f-parent", "parent-finds-child-by-id", parent, (page) => requestConnection(page, parent, who.player.publicId));
  await step("f-parent", "player-approves-parent", player, async (page) => {
    await player.goto("/connections");
    await btn(page, t("connections.approve"), false).click();
    await player.settle();
    return (await mainText(page)).slice(0, 300);
  }, apiConnect("parent", "player"));
  await step("f-parent", "parent-opens-child-page", parent, async (page) => {
    await parent.goto("/dashboard");
    const dash = (await mainText(page)).slice(0, 300);
    await parent.goto("/child");
    await mustSee(page, playerName);
    return `dashboard: ${dash} :: child page: ${(await mainText(page)).slice(0, 1200)}`;
  });
  for (const path of ["/calendar", "/finance", "/tournaments", "/connections", "/notifications"]) {
    await step("f-parent", `parent-after-link${path.replace("/", "-")}`, parent, async (page) => {
      await parent.goto(path);
      return (await mainText(page)).slice(0, 500);
    });
  }

  // ── Forgot password (g) and an under-age signup (h) ─────────────────────
  const anon = await person("anonymous", vp);
  await step("g-forgot", "request-reset", anon, async (page) => {
    await anon.goto("/forgot-password");
    await page.fill("#email", who.player.email);
    await btn(page, t("auth.forgot.submit")).click();
    await anon.settle();
    return (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500);
  });
  await step("h-minor", "13-year-old-signs-up", anon, async (page) => {
    await anon.goto("/signup");
    await page.locator("form button", { hasText: t("auth.signUp.roles.player.description") }).click();
    await page.fill("#firstName", "Junior");
    await page.fill("#lastName", "Synthetic");
    await page.fill("#email", `junior-${stamp}@e2e.test`);
    await page.fill("#dateOfBirth", isoDay(-365 * 13 - 30));
    await page.fill("#password", NEW_PASSWORD);
    await page.fill("#confirmPassword", NEW_PASSWORD);
    await page.fill("#guardianName", "Guardian Synthetic");
    await page.fill("#guardianEmail", `guardian-${stamp}@e2e.test`);
    await page.click("#terms");
    await btn(page, t("auth.signUp.submit")).click();
    await btn(page, t("auth.goToLogin")).waitFor();
    return (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500);
  });
  await step("h-minor", "13-year-old-tries-to-sign-in", anon, async (page) => {
    await anon.goto("/login");
    await page.fill("#email", `junior-${stamp}@e2e.test`);
    await page.fill("#password", NEW_PASSWORD);
    await btn(page, t("auth.signIn")).click();
    await anon.settle();
    return (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500);
  });
  await anon.close();
  return { actors, who };
}
