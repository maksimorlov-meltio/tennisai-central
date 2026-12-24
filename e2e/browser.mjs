// Usage: node browser.mjs   (env: E2E_ONLY=nav|flows, E2E_ROLES, E2E_VIEWPORTS)
import { start, stop, person } from "./harness.mjs";
import { navPass } from "./nav.mjs";
import { flows } from "./flows.mjs";
import { save, DEMO } from "./lib.mjs";
import { probes } from "./probe.mjs";

const only = process.env.E2E_ONLY;
const viewports = (process.env.E2E_VIEWPORTS || "mobile,desktop").split(",");
const roles = (process.env.E2E_ROLES || "player,coach,parent,admin").split(",");
const out = { nav: [], menus: [], flows: [], logins: [], fatal: [] };
const flush = () => save("browser.json", out);
const guard = async (what, fn) => {
  console.log(`— ${what}`);
  try {
    await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("section timed out")), 9 * 60000).unref())]);
  } catch (err) {
    out.fatal.push({ what, error: String(err.stack ?? err).slice(0, 1000) });
    console.log(String(err).slice(0, 500));
  }
  flush();
};

await start();
if (only === "probe" || !only) {
  await guard("probes", async () => {
    out.probes = await probes(flush);
  });
}
if (only !== "flows" && only !== "probe") {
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
if (only !== "nav" && only !== "probe") {
  for (const viewport of viewports) {
    let made;
    await guard(`flows ${viewport}`, async () => {
      made = await flows(viewport, out.flows);
    });
    // The same menus again for accounts that hold only what the flows created.
    if (made && only !== "flows") {
      for (const key of ["player", "coach", "parent"]) {
        await guard(`nav new ${key} ${viewport}`, async () => {
          await navPass(made.actors[key], out.nav, out.menus);
          await made.actors[key].close();
        });
      }
    }
  }
}
await stop();
flush();
console.log(`nav records ${out.nav.length}, flow steps ${out.flows.length} (${out.flows.filter((f) => !f.ok).length} failed), fatal ${out.fatal.length}`);
