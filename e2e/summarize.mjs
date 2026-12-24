// Turns out/*.json into out/summary.md.
import { readFileSync, writeFileSync } from "node:fs";
import { OUT } from "./lib.mjs";

const read = (f) => {
  try {
    return JSON.parse(readFileSync(OUT + f, "utf8"));
  } catch {
    return null;
  }
};
const api = read("api.json");
const br = read("browser.json");
const limits = read("limits.json");
const md = [`# E2E run`, `commit ${process.env.GITHUB_SHA ?? "local"} · run ${process.env.GITHUB_RUN_ID ?? "-"} · ${new Date().toISOString()}`, ""];
const short = (s, n = 220) => String(s ?? "").replace(/\s+/g, " ").slice(0, n);
const stages = read("stages.json");
if (stages) md.push("## Stages", ...Object.entries(stages).map(([k, v]) => `- ${k}: ${v}`), "");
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
      r.drawerStillOpen && "DRAWER STAYS OPEN",
      r.overflowX > 2 && `overflowX:${r.overflowX}px`,
      r.kind === "nav" && r.routeChanged === false && !String(r.href).startsWith("/dashboard") && "route unchanged",
    ].filter(Boolean);
    md.push(`| ${r.who} | ${r.viewport} | ${r.label} | ${problems.join("; ") || "ok"} | ${short((r.headings ?? []).join(" / "), 90)} |`);
  }
  md.push("", "## Menus");
  for (const m of br.menus) md.push(`- ${m.who} ${m.viewport}: ${m.items.map((i) => i.label).join(", ")} | menu scrolls: ${m.fold.scrolls}; below the fold: ${m.fold.hidden.join(", ") || "none"}`);
  md.push("", `## Flows: ${br.flows.length} steps, ${br.flows.filter((f) => !f.ok).length} failed`);
  for (const f of br.flows)
    md.push(`- ${f.ok ? "ok  " : "FAIL"} [${f.viewport}] ${f.flow}/${f.step}: ${short(f.note, 300)}${f.failed?.length ? ` | http ${f.failed.map((x) => `${x.status} ${x.method} ${x.url}`).join(" ")}` : ""}${f.alerts?.length ? ` | alerts ${f.alerts.join(" / ")}` : ""}${f.fallback ? ` | ${f.fallback}` : ""} | ${f.shot}`);
  const consoleAll = new Map();
  for (const r of [...br.nav, ...br.flows]) for (const c of r.console ?? []) consoleAll.set(c, `${r.who ?? r.actor} ${r.viewport} ${r.label ?? r.step}`);
  md.push("", "## Distinct console messages", ...[...consoleAll].map(([c, w]) => `- (${w}) ${short(c, 300)}`));
  if (br.fatal.length) md.push("", "## Harness sections that died", ...br.fatal.map((f) => `- ${f.what}: ${short(f.error, 500)}`));
}
if (br?.probes) {
  md.push("", "## Targeted probes");
  for (const x of br.probes) md.push(`### ${x.ok ? "ok" : "FAIL"} ${x.name}`, "```json", JSON.stringify(x, null, 2).slice(0, 4000), "```");
}
if (limits) md.push("", "## Limits and production defaults", "```json", JSON.stringify(limits, null, 2), "```");
writeFileSync(OUT + "summary.md", md.join("\n") + "\n");
