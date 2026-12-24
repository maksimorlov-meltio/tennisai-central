// Turns out/*.json into out/summary.md.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { OUT } from "./lib.mjs";

const read = (f) => {
  try {
    return JSON.parse(readFileSync(OUT + f, "utf8"));
  } catch {
    return null;
  }
};
const api = read("api.json");
// One browser-<part>.json per job: join them.
let br = null;
for (const file of readdirSync(OUT).filter((f) => /^browser-.*\.json$/.test(f)).sort()) {
  const part = read(file);
  if (!part) continue;
  br ??= {};
  for (const [k, v] of Object.entries(part)) br[k] = [...(br[k] ?? []), ...v];
}
if (br) writeFileSync(OUT + "browser.json", JSON.stringify(br, null, 2));
const limits = read("limits.json");
const md = [`# E2E run`, `commit ${process.env.GITHUB_SHA ?? "local"} · run ${process.env.GITHUB_RUN_ID ?? "-"} · ${new Date().toISOString()}`, ""];
const short = (s, n = 220) => String(s ?? "").replace(/\s+/g, " ").slice(0, n);
const stageFiles = readdirSync(OUT).filter((f) => /^stages-.*\.json$/.test(f)).sort();
if (stageFiles.length) md.push("## Jobs", ...stageFiles.map((f) => `- ${f.slice(7, -5)}: ${JSON.stringify(read(f))}`), "");
if (api) {
  md.push(`## API sweep: ${api.total} requests, ${api.bad} findings`);
  const seen = new Set();
  for (const r of api.results.filter((r) => r.verdict !== "ok")) {
    const key = `${r.verdict} ${r.role} ${r.method} ${r.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    md.push(`- ${key} -> ${r.status} ${r.label ?? ""} ${short(r.response)}`);
  }
  md.push("");
}
if (br) {
  md.push(`## Navigation: ${br.nav.length} pages`, "| who | viewport | item | state | headings |", "|---|---|---|---|---|");
  for (const r of br.nav) {
    const problems = [
      r.broken && `BROKEN ${short(r.broken, 120)}`,
      r.settle?.state === "capped" && `NEVER IDLE ${r.settle.pending?.join(" ")}`,
      r.spinners > 0 && `spinners:${r.spinners}`,
      r.errorText?.length && `error:${r.errorText.join("/")}`,
      r.failed?.length && `http:${[...new Set(r.failed.map((f) => `${f.status} ${f.url}`))].join(" ")}`,
      r.denied?.length && `4xx:${[...new Set(r.denied.map((f) => `${f.status} ${f.url}`))].join(" ")}`,
      r.console?.length && `console:${r.console.length}`,
      r.sheetStillOpen && "SHEET STAYS OPEN",
      r.covered?.length && `under bottom bar: ${r.covered.join(", ")}`,
      r.arrived === false && `did not arrive at ${r.href}`,
      r.sidebarTopAfterScroll?.top < 0 && "sidebar scrolls away",
      r.rawKeys?.length && `raw keys ${r.rawKeys.join(",")}`,
      r.overflowX > 2 && `overflowX:${r.overflowX}px`,
      r.kind === "nav" && r.routeChanged === false && !String(r.href).startsWith("/dashboard") && "route unchanged",
    ].filter(Boolean);
    md.push(`| ${r.who} | ${r.viewport} | ${r.label} | ${problems.join("; ") || "ok"} | ${short((r.headings ?? []).join(" / "), 90)} |`);
  }
  md.push("", `## Flows: ${br.flows.length} steps, ${br.flows.filter((f) => !f.ok).length} failed`);
  for (const f of br.flows)
    md.push(`- ${f.ok ? "ok  " : "FAIL"} [${f.viewport}] ${f.flow}/${f.step}: ${short(f.note, 300)}${f.failed?.length ? ` | http ${f.failed.map((x) => `${x.status} ${x.method} ${x.url}`).join(" ")}` : ""}${f.alerts?.length ? ` | alerts ${f.alerts.join(" / ")}` : ""}${f.fallback ? ` | ${f.fallback}` : ""} | ${f.shot}`);
  const consoleAll = new Map();
  for (const r of [...br.nav, ...br.flows]) for (const c of r.console ?? []) consoleAll.set(c, `${r.who ?? r.actor} ${r.viewport} ${r.label ?? r.step}`);
  md.push("", "## Distinct console messages", ...[...consoleAll].map(([c, w]) => `- (${w}) ${short(c, 300)}`));
  if (br.fatal.length) md.push("", "## Harness sections that died", ...br.fatal.map((f) => `- ${f.what}: ${short(f.error, 500)}`));
}
const access = read("access.json");
if (access) md.push("", "## New routes: who gets what", ...access.map((x) => `- ${x.role} ${x.route} -> ${x.status} ${short(x.message, 100)}`));
if (br?.scenarios?.length) {
  const real = br.scenarios.filter((c) => c.id !== "info");
  md.push("", `## Scenario checks: ${real.length}, ${real.filter((c) => !c.pass).length} failed`);
  for (const c of real) md.push(`- ${c.pass ? "PASS" : "FAIL"} [${c.id}] ${c.name}${c.pass ? "" : ` :: ${short(JSON.stringify(c.detail), 900)}`}`);
}
if (br?.routes?.length) {
  md.push("", `## Direct routes: ${br.routes.length} visits`);
  for (const r of br.routes) {
    const problems = [
      r.broken && `BROKEN ${short(r.broken, 150)}`,
      r.allowed && r.denied_screen && "REFUSED though allowed",
      r.allowed === false && !r.denied_screen && `not refused (shows: ${short((r.headings ?? []).join(" / "), 60)} at ${r.path})`,
      r.overflowX > 2 && `overflowX:${r.overflowX}px`,
      r.overflow320 > 2 && `overflow at 320px:${r.overflow320}px`,
      r.covered?.length && `under bottom bar: ${r.covered.join(", ")}`,
      r.rawKeys?.length && `raw keys ${r.rawKeys.join(",")}`,
      r.errorText?.length && r.route !== "/no-such-page" && `error:${r.errorText.join("/")}`,
      r.failed?.length && `http:${[...new Set(r.failed.map((f) => `${f.status} ${f.url}`))].join(" ")}`,
      r.allowed && r.denied?.length && `4xx:${[...new Set(r.denied.map((f) => `${f.status} ${f.url}`))].join(" ")}`,
      r.console?.length && `console:${short(r.console.join(" ; "), 200)}`,
    ].filter(Boolean);
    if (problems.length) md.push(`- ${r.who} ${r.viewport} ${r.route}: ${problems.join("; ")}`);
  }
}
if (br?.menus?.length) {
  md.push("", "## Menus, strips and reachability");
  const reach = {};
  for (const m of br.menus) {
    const set = (reach[m.who] ??= new Set(["/dashboard"]));
    m.items.forEach((i) => set.add(i.href));
    (m.header ?? []).forEach((i) => set.add(i.href));
    (m.strips ?? []).forEach((s) => s.siblings.forEach((h) => set.add(h)));
    if (m.viewport === "mobile") md.push(`- ${m.who} phone: Log button ${m.hasLog}; strips ${JSON.stringify(m.strips)}; More scrolls ${JSON.stringify(m.moreScrolls)}`);
    md.push(`- ${m.who} ${m.viewport}: ${m.items.map((i) => `${i.label}[${i.via}]`).join(", ")} | groups: ${(m.groups ?? []).join("/")}`);
    set.inPage ??= new Set();
    (m.inPageLinks ?? []).forEach((l) => set.inPage.add(l.replace(/\?.*/, "")));
  }
  const { ROUTES } = await import("./routes.mjs").catch(() => ({ ROUTES: [] }));
  for (const [who, set] of Object.entries(reach)) {
    const role = who.replace("new-", "");
    const missing = ROUTES.filter(([r, allowed]) => allowed.includes(role) && !r.includes(":") && !set.has(r)).map(([r]) => `${r}${set.inPage?.has(r) ? " (in-page link only)" : ""}`);
    md.push(`- ${who}: allowed routes with no menu entry: ${missing.join(", ") || "none"}`);
  }
}
if (br?.probes) {
  md.push("", "## Targeted probes");
  for (const x of br.probes) md.push(`### ${x.ok ? "ok" : "FAIL"} ${x.name}`, "```json", JSON.stringify(x, null, 2).slice(0, 4000), "```");
}
if (limits) md.push("", "## Limits and production defaults", "```json", JSON.stringify(limits, null, 2), "```");
writeFileSync(OUT + "summary.md", md.join("\n") + "\n");
