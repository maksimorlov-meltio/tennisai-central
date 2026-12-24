// API sweep: every readable route, per seeded role, with real ids; then the
// write routes with synthetic data. Records 5xx, hangs, malformed bodies and
// (for writes that should work) any non-2xx.
import { call, login, save, DEMO, isoDay, isoAt, nextIp } from "./lib.mjs";

const results = [];
const tokens = {};

async function hit(role, method, path, { body, expect = "2xx", label } = {}) {
  const r = await call(method, path, { token: tokens[role]?.token, body });
  const ok2xx = r.status >= 200 && r.status < 300;
  const malformed =
    r.status !== 204 &&
    (r.json === null || (ok2xx && !/^\/api\/(health|feed)/.test(path) && !/\/photo$/.test(path) && !("data" in r.json)));
  let verdict = "ok";
  if (r.status === 0) verdict = "hang-or-network";
  else if (r.status >= 500 && !(r.status === 503 && /briefing\/writeup$/.test(path) && /not switched on/.test(r.text))) verdict = "5xx";
  else if (malformed) verdict = "malformed";
  else if (!ok2xx && expect === "2xx") verdict = "unexpected-4xx";
  results.push({ role, method, path, status: r.status, ms: r.ms, verdict, label, expect, body, response: verdict === "ok" ? undefined : r.text.slice(0, 500) });
  return r.json?.data;
}
const list = (d) => (Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : Array.isArray(d?.data) ? d.data : []);
const first = (d) => list(d)[0];

for (const [role, email] of Object.entries(DEMO)) {
  try {
    tokens[role] = await login(email);
  } catch (err) {
    results.push({ role, method: "POST", path: "/api/auth/login", status: 0, verdict: "login-failed", response: String(err) });
  }
}

async function reads(role) {
  if (!tokens[role]) return;
  const me = tokens[role].user;
  const g = (p, o) => hit(role, "GET", p, o);
  // 'any' = a role may legitimately be refused; only 5xx/hang/malformed count.
  const a = { expect: "any" };
  await g("/api/health");
  await g("/api/auth/signup-policy");
  await g("/api/auth/me");
  for (const p of ["/api/me/profile", "/api/me/onboarding", "/api/me/player-profile", "/api/me/calendar-preferences", "/api/notifications", "/api/notification-preferences", "/api/push/public-key", "/api/connections", "/api/users/directory", "/api/users/directory?publicId=TAI-P-001", "/api/countries", "/api/hidden-tournaments", "/api/ai/status"]) await g(p, a);
  await g("/api/ai/usage", a);
  const tournaments = await g("/api/tournaments");
  await g("/api/tournaments?page=1&pageSize=20", a);
  await g("/api/tournaments/facets");
  await g("/api/tournaments/scope", a);
  const t = first(tournaments);
  if (t) {
    await g(`/api/tournaments/${t.id}`, a);
    await g(`/api/tournaments/${t.id}/conditions`, a);
  }
  await g("/api/player-tournaments", a);
  const cat = await g("/api/catalogue", a);
  await g("/api/catalogue/facets", a);
  if (first(cat)) await g(`/api/catalogue/${first(cat).id}`, a);
  const trainings = await g("/api/trainings", a);
  if (first(trainings)) await g(`/api/trainings/${first(trainings).id}`);
  const events = await g("/api/calendar/events", a);
  if (first(events)) await g(`/api/calendar/events/${first(events).id}`);
  const reqs = await g("/api/training-requests", a);
  if (first(reqs)) await g(`/api/training-requests/${first(reqs).id}`);
  const plans = await g("/api/training-plans", a);
  if (first(plans)) await g(`/api/training-plans/${first(plans).id}`);
  const teams = await g("/api/teams", a);
  if (first(teams)) {
    await g(`/api/teams/${first(teams).id}`, a);
    await g(`/api/teams/${first(teams).id}/overview`, a);
  }
  const opps = await g("/api/opponents", a);
  if (first(opps)) await g(`/api/opponents/${first(opps).id}`, a);
  await g("/api/coach/players", a);
  await g("/api/academies/assigned-players", a);
  const mine = await g("/api/academies/mine", a);
  const ac = list(mine?.academies ?? mine)[0] ?? mine?.academy;
  const acId = ac?.id ?? "acad-1";
  await g(`/api/academies/${acId}`, a);
  await g(`/api/academies/${acId}/load`, a);
  await g("/api/parent/children", a);
  await g("/api/parent/children/p1/trainings", a);

  const players = role === "admin" ? ["p1"] : ["p1"];
  // New in round 2: every new GET route, for every role, own and other ids.
  for (const pid of new Set(["p1", me.id])) {
    const mine = (role === "player" && pid === me.id) || (role === "coach" && pid === "p1");
    await g(`/api/players/${pid}/focus`, { expect: role === "player" && pid === me.id ? "2xx" : "any" });
    await g(`/api/players/${pid}/briefing`, { expect: role === "coach" && pid === "p1" ? "2xx" : "any" });
    await g(`/api/players/${pid}/match-facts`, { expect: mine ? "2xx" : "any" });
  }
  for (const q of ["matches=1", "matches=20", "matches=0", "matches=abc", "matches=100000"]) await g(`/api/players/p1/match-facts?${q}`, a);
  for (const p of ["focus", "briefing", "match-facts"]) await g(`/api/players/no-such-player/${p}`, a);
  await hit(role, "POST", "/api/players/p1/briefing/writeup", { body: { language: "en" }, expect: "any", label: "AI write-up" });

  const matches = await g("/api/matches", a);
  await g("/api/matches?playerId=p1&limit=5", a);
  await g("/api/matches/stats?playerId=p1&recent=5", a);
  await g("/api/matches/stats/trends?playerId=p1", a);
  if (role === "player") {
    await g("/api/matches/stats");
    await g("/api/matches/stats/trends");
  }
  const m = first(matches) ?? { id: "match-seed-1" };
  await g(`/api/matches/${m.id}`, a);
  await g(`/api/matches/${m.id}/issues`, a);
  await g(`/api/matches/${m.id}/issues/summary`, a);
  for (const pid of role === "player" ? [me.id] : players) {
    const own = role === "player" || role === "coach" ? {} : a;
    for (const p of [`/api/players/${pid}/match-issues/summary`, `/api/players/${pid}/finance`, `/api/players/${pid}/finance/summary`, `/api/players/${pid}/finance/expenses`, `/api/players/${pid}/finance/budget`, `/api/players/${pid}/finance/insights?window=month`, `/api/players/${pid}/finance/insights?window=season`, `/api/players/${pid}/finance/insights?window=year`, `/api/players/${pid}/finance/access`, `/api/players/${pid}/home-country`, `/api/players/${pid}/string-setups`, `/api/players/${pid}/equipment`, `/api/players/${pid}/recommendations/strings`, `/api/players/${pid}/recommendations/tournaments`, `/api/players/${pid}/recommendations/money`, `/api/players/${pid}/photo`]) {
      await g(p, /photo$/.test(p) ? a : role === "player" ? own : a);
    }
  }
}

async function writes() {
  const { coach, player, admin } = tokens;
  if (!coach || !player) return;
  const w = (role, method, path, body, label) => hit(role, method, path, { body, label });

  const tr = await w("coach", "POST", "/api/trainings", { title: "E2E session", trainingType: "individual", playerIds: ["p1"], startDate: isoAt(-3), endDate: isoAt(-2), location: "Court 1", goal: "serve", intensity: "medium", coachNotes: "private", blocks: [{ kind: "warmup", title: "Warm up", minutes: 10 }] }, "create training");
  if (tr?.id) {
    await w("coach", "PATCH", `/api/trainings/${tr.id}`, { title: "E2E session edited" }, "edit training");
    await w("coach", "PATCH", `/api/trainings/${tr.id}/attendance`, { marks: [{ playerId: "p1", status: "present" }] }, "attendance");
    await w("player", "PATCH", `/api/trainings/${tr.id}/feedback`, { feeling: "good", energyLevel: 4, tags: [] }, "player check-in");
    await w("coach", "POST", `/api/trainings/${tr.id}/analysis`, { summary: "ok" }, "analysis");
    await w("coach", "POST", `/api/trainings/${tr.id}/duplicate`, { startDate: isoAt(48) }, "duplicate training");
    await w("coach", "DELETE", `/api/trainings/${tr.id}`, undefined, "delete training");
  }
  const rec = await w("coach", "POST", "/api/trainings", { title: "E2E weekly", trainingType: "individual", playerIds: ["p1"], startDate: isoAt(24), endDate: isoAt(25), recurrence: { freq: "weekly", byWeekday: [new Date(Date.now() + 86400000).getDay()], until: isoDay(30) } }, "recurring training");
  void rec;
  const ev = await w("coach", "POST", "/api/calendar/events", { title: "E2E event", type: "training", startDate: isoAt(24), endDate: isoAt(25), playerId: "p1" }, "create calendar event");
  if (ev?.id) {
    await w("coach", "PATCH", `/api/calendar/events/${ev.id}`, { title: "E2E event 2" }, "edit calendar event");
    await w("coach", "DELETE", `/api/calendar/events/${ev.id}`, undefined, "delete calendar event");
  }
  const mk = () => w("player", "POST", "/api/training-requests", { coachId: "c1", preferredDate: isoDay(7), preferredStartTime: "10:00", preferredEndTime: "11:00", trainingType: "individual" }, "request training");
  for (const [action, body] of [["approve", {}], ["reject", { coachMessage: "no" }], ["reschedule", { proposedDate: isoDay(8), proposedStartTime: "10:00", proposedEndTime: "11:00" }], ["cancel", {}]]) {
    const r = await mk();
    if (r?.id) await w(action === "cancel" ? "player" : "coach", "POST", `/api/training-requests/${r.id}/${action}`, body, `${action} training request`);
  }
  const plan = await w("coach", "POST", "/api/training-plans", { playerId: "p1", title: "E2E plan", weekOf: isoDay(0), drills: [{ objective: "Serve", category: "technical", instructions: "Serve 50", successCriteria: "30 in" }] }, "create training plan");
  if (plan?.drills?.[0]) await w("player", "PATCH", `/api/training-plans/${plan.id}/drills/${plan.drills[0].id}`, { completionStatus: "done" }, "tick a drill");

  const proposal = await w("coach", "POST", "/api/sessions/propose", { constraints: { totalMinutes: 90, players: 1, courts: 1, format: "singles", equipmentAvailable: ["balls", "cones", "targets"] }, playerIds: ["p1"], includeReviewed: true }, "session builder: propose");
  const sid = proposal?.id ?? proposal?.sessionId ?? proposal?.proposalId;
  if (sid) await hit("coach", "GET", `/api/sessions/${sid}`);
  results.push({ role: "coach", method: "INFO", path: "/api/sessions/propose", status: 200, verdict: "ok", label: "session proposal shape", response: JSON.stringify(proposal ?? null).slice(0, 1500) });
  if (sid && proposal?.proposal) await w("coach", "POST", `/api/sessions/${sid}/save`, { final: proposal.proposal }, "session builder: save proposal unchanged");

  const team = await w("coach", "POST", "/api/teams", { name: "E2E team" }, "create team");
  if (team?.id) {
    await w("coach", "POST", `/api/teams/${team.id}/members`, { playerUserIds: ["p1"] }, "add team member");
    await hit("coach", "GET", `/api/teams/${team.id}/overview`);
    await w("coach", "PATCH", `/api/teams/${team.id}`, { name: "E2E team 2" }, "rename team");
    await w("coach", "DELETE", `/api/teams/${team.id}/members/p1`, undefined, "remove team member");
    await w("coach", "DELETE", `/api/teams/${team.id}`, undefined, "delete team");
  }
  const opp = await w("player", "POST", "/api/opponents", { firstName: "Syn", lastName: "Opponent" }, "create opponent");
  const match = await w("player", "POST", "/api/matches", { date: isoDay(-1), surface: "hard", indoorOutdoor: "outdoor", format: "best_of_3", result: "win", scoreSets: [{ player: 6, opponent: 2 }], ...(opp?.id ? { opponentId: opp.id } : {}) }, "create match");
  if (match?.id) {
    await w("player", "PATCH", `/api/matches/${match.id}`, { competition: "E2E Cup" }, "edit match");
    const issue = await w("player", "POST", `/api/matches/${match.id}/issues`, { tag: "serve", note: "e2e" }, "tag a match");
    if (issue?.id) {
      await w("player", "PATCH", `/api/match-issues/${issue.id}`, { note: "edited" }, "edit tag");
      await w("player", "DELETE", `/api/match-issues/${issue.id}`, undefined, "delete tag");
    }
    await w("player", "DELETE", `/api/matches/${match.id}`, undefined, "delete match");
  }
  if (opp?.id) {
    await w("player", "PATCH", `/api/opponents/${opp.id}`, { weakestStroke: "backhand" }, "edit opponent");
    await w("player", "DELETE", `/api/opponents/${opp.id}`, undefined, "delete opponent");
  }
  const racket = await w("player", "POST", "/api/players/p1/equipment", { category: "racket", name: "E2E racket" }, "add equipment");
  if (racket?.id) {
    await w("player", "PATCH", `/api/equipment/${racket.id}`, { condition: "good" }, "edit equipment");
    const ss = await w("player", "POST", "/api/players/p1/string-setups", { racketItemId: racket.id, mainsCustomName: "Syn string", tensionMainsKg: 23, strungAt: isoDay(-1) }, "add string job");
    if (ss?.id) {
      await w("player", "PATCH", `/api/string-setups/${ss.id}`, { hoursPlayed: 3 }, "edit string job");
      await w("player", "DELETE", `/api/string-setups/${ss.id}`, undefined, "delete string job");
    }
    await w("player", "DELETE", `/api/equipment/${racket.id}`, undefined, "delete equipment");
  }
  const fin = await w("player", "POST", "/api/players/p1/finance", { category: "stringing", description: "E2E", amount: 20, date: isoDay(0) }, "add expense");
  if (fin?.id) {
    await w("player", "PATCH", `/api/finance/${fin.id}`, { amount: 21 }, "edit expense");
    await w("player", "DELETE", `/api/finance/${fin.id}`, undefined, "delete expense");
  }
  await w("player", "PUT", "/api/players/p1/finance/budget", { lines: { coaching: 1000 } }, "set budget");
  await w("player", "PUT", "/api/players/p1/finance/access/o1", { level: "view" }, "grant finance access (level=view)");
  await w("player", "DELETE", "/api/players/p1/finance/access/o1", undefined, "remove finance access");
  await w("player", "PUT", "/api/players/p1/home-country", { homeCountry: "ES" }, "home country");
  const tid = first(await hit("player", "GET", "/api/tournaments"))?.id;
  if (tid) {
    const pt = await w("player", "POST", "/api/player-tournaments", { tournamentId: tid, playerId: "p1", status: "planned" }, "plan a tournament");
    if (pt?.id) {
      await w("player", "PATCH", `/api/player-tournaments/${pt.id}`, { status: "registered" }, "change tournament status");
      await w("player", "DELETE", `/api/player-tournaments/${pt.id}`, undefined, "remove tournament entry");
    }
    await w("player", "POST", "/api/hidden-tournaments", { tournamentId: tid }, "hide tournament");
    await w("player", "DELETE", `/api/hidden-tournaments/${tid}`, undefined, "unhide tournament");
  }
  await w("coach", "POST", "/api/tournaments", { name: "E2E Local Open", city: "Linares", country: "ES", startDate: isoDay(20), endDate: isoDay(22), surface: "Clay", indoorOutdoor: "outdoor", level: "local", category: "U18" }, "coach adds a tournament");
  await w("player", "PATCH", "/api/me/profile", { firstName: "Alex" }, "edit profile");
  await w("player", "PUT", "/api/me/onboarding", { answers: { playingLevel: "advanced" } }, "save onboarding");
  await w("player", "PUT", "/api/me/calendar-preferences", { federations: [] }, "calendar preferences");
  await w("player", "PUT", "/api/notification-preferences", { emailEnabled: true }, "notification preferences");
  await w("player", "PATCH", "/api/notifications/read-all", {}, "mark all read");
  const n = first(await hit("player", "GET", "/api/notifications"));
  if (n) {
    await w("player", "PATCH", `/api/notifications/${n.id}/archive`, {}, "archive notification");
    await w("player", "PATCH", `/api/notifications/${n.id}/unarchive`, {}, "unarchive notification");
    await w("player", "DELETE", `/api/notifications/${n.id}`, undefined, "delete notification");
  }
  if (admin) await w("admin", "POST", "/api/academies", { name: "E2E Admin Academy" }, "admin creates academy");
}

for (const role of Object.keys(DEMO)) await reads(role);
await writes();
// Reads again: rows created above now flow through every serialiser.
for (const role of Object.keys(DEMO)) await reads(role);

// Who may read the new routes. A wrong status here is a finding.
const access = [];
for (const role of Object.keys(DEMO)) {
  if (!tokens[role]) continue;
  for (const [method, p] of [["GET", "focus"], ["GET", "briefing"], ["GET", "match-facts"], ["POST", "briefing/writeup"]]) {
    const r = await call(method, `/api/players/p1/${p}`, { token: tokens[role].token, body: method === "POST" ? {} : undefined });
    access.push({ role, route: `${method} /players/p1/${p}`, status: r.status, message: r.json?.message });
  }
}
for (const p of ["focus", "briefing", "match-facts"]) {
  const r = await call("GET", `/api/players/p1/${p}`, {});
  access.push({ role: "signed-out", route: `GET /players/p1/${p}`, status: r.status, message: r.json?.message });
}
save("access.json", access);
console.log(access.map((x) => `${x.role} ${x.route} ${x.status}`).join("\n"));

const bad = results.filter((r) => r.verdict !== "ok");
save("api.json", { total: results.length, bad: bad.length, results });
console.log(`API sweep: ${results.length} requests, ${bad.length} findings`);
for (const r of bad) console.log(r.verdict, r.status, r.role, r.method, r.path, r.label ?? "", (r.response ?? "").slice(0, 200));
void nextIp;
