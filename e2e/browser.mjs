// Usage: node browser.mjs   (env: E2E_ONLY=nav|flows, E2E_ROLES, E2E_VIEWPORTS)
import { start, stop, person, relief } from "./harness.mjs";
import { navPass } from "./nav.mjs";
import { flows } from "./flows.mjs";
import { save, DEMO } from "./lib.mjs";
import { probes } from "./probe.mjs";
import { scenarios } from "./scenarios.mjs";
import { routePass } from "./routes.mjs";

// E2E_PART splits the pass over parallel jobs: checks, routes, nav, flows-mobile,
// flows-desktop. Without it everything runs.
const part = process.env.E2E_PART;
const runs = (name) => !part || part === name;
const viewports = part?.startsWith("flows-") ? [part.slice(6)] : ["mobile", "desktop"];
const roles = (process.env.E2E_ROLES || "player,coach,parent,admin").split(",");
const out = { nav: [], menus: [], flows: [], logins: [], fatal: [], scenarios: [], routes: [] };
const flush = () => save(`browser-${part ?? "all"}.json`, out);
const guard = async (what, fn, minutes = 14) => {
  console.log(`— ${what}`);
  try {
    relief(1);
    await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("section timed out")), minutes * 60000).unref())]);
  } catch (err) {
    out.fatal.push({ what, error: String(err.stack ?? err).slice(0, 1000) });
    console.log(String(err).slice(0, 500));
  }
  flush();
};

await start();
if (runs("checks")) {
  await scenarios(out.scenarios, flush);
  await guard("probes", async () => {
    out.probes = await probes(flush);
  });
}
if (runs("routes")) await guard("routes", () => routePass(out.routes), 40);
if (runs("nav")) {
  for (const viewport of viewports) {
    for (const role of roles) {
      await guard(`nav ${role} ${viewport}`, async () => {
        const p = await person(role, viewport);
        const firstRun = await p.login(DEMO[role]);
        out.logins.push({ who: role, viewport, firstRun, ...p.since({ c: 0, f: 0, e: 0, a: 0 }) });
        await p.shot(`first-${role}-${viewport}`);
        await navPass(p, out.nav, out.menus);
        await p.close();
      });
    }
  }
}
for (const viewport of viewports.filter((v) => runs(`flows-${v}`))) {
  let made;
  await guard(`flows ${viewport}`, async () => {
    made = await flows(viewport, out.flows);
  });
  // The same menus again for accounts that hold only what the flows created.
  if (made) {
    for (const key of ["player", "coach", "parent"]) {
      await guard(`nav new ${key} ${viewport}`, async () => {
        await navPass(made.actors[key], out.nav, out.menus);
        await made.actors[key].close();
      });
    }
  }
}
await stop();
flush();
console.log(`scenario checks ${out.scenarios.filter((c) => c.id !== "info").length} (${out.scenarios.filter((c) => !c.pass).length} failed), routes ${out.routes.length}, nav records ${out.nav.length}, flow steps ${out.flows.length} (${out.flows.filter((f) => !f.ok).length} failed), fatal ${out.fatal.length}`);
