// ============================================================================
// Nothing is wider than the phone.
//
// jsdom does no layout, so this renders the real dashboards with the kind of
// content that broke them (a long one-line notification), compiles the app's
// real CSS for that markup and lays it out in headless Chrome at 390px. The
// control run removes the fix and must overflow, or the guard guards nothing.
// Without a Chrome on the machine the layout half is skipped (set CHROME_BIN).
// ============================================================================

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import tailwindConfig from "../../../tailwind.config";

const LONG =
  "Your Thursday serve and return session has been moved to court number four at the north end of the club, please arrive early to warm up properly";
const inert = { data: [] as unknown[], isLoading: false, error: null, refetch: vi.fn() };
const notification = { id: "n", userId: "u", type: "system", title: "Session moved", message: LONG, read: false, createdAt: "2026-12-01T10:00:00Z" };

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "u", role: "player", firstName: "Sam" } }) }));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => ({ activeRelationships: [], connectedPlayers: [], requests: [] }),
}));
vi.mock("@/hooks/api/queries", () => ({
  useCalendarEvents: () => inert,
  usePlayerTournaments: () => inert,
  useNotifications: () => ({ ...inert, data: [notification] }),
  useFinanceSummary: () => ({ ...inert, data: undefined }),
  useEquipment: () => inert,
}));
vi.mock("@/hooks/api/parent", () => ({ useParentChildren: () => inert }));
vi.mock("@/hooks/api/onboarding", () => ({ useOnboarding: () => ({ data: undefined, isLoading: true, error: null }) }));
vi.mock("@/components/dashboard/IncomingRequestsCard", () => ({ IncomingRequestsCard: () => null }));
vi.mock("@/components/dashboard/SessionCheckInNudge", () => ({ SessionCheckInNudge: () => null }));
vi.mock("@/components/dashboard/GetStartedCard", () => ({ GetStartedCard: () => null }));
vi.mock("@/components/dashboard/StatisticsSummaryCard", () => ({ StatisticsSummaryCard: () => null }));
vi.mock("@/components/focus/FocusCard", () => ({ FocusCard: () => null }));
vi.mock("@/components/tournaments/NextTournamentCard", () => ({ NextTournamentCard: () => <div /> }));

import PlayerDashboard from "@/pages/dashboard/PlayerDashboard";
import ObserverDashboard from "@/pages/dashboard/ObserverDashboard";

const CHROME = [
  process.env.CHROME_BIN,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path): path is string => !!path && existsSync(path));

// `?raw` on a stylesheet is emptied under Vitest, so read it from disk.
const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8").replace(/@import url\([^)]*\);/, "");
const FIX = /:where\(\.grid, \.inline-grid\) > \*,[^{]*\{\s*min-width: 0;\s*\}/;

const dir = mkdtempSync(join(tmpdir(), "overflow-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(cleanup);

/** The page's scroll width when `body` is laid out on a 390px screen. */
async function widthOnPhone(body: string, stylesheet: string): Promise<number> {
  const built = await postcss([
    tailwindcss({ ...tailwindConfig, content: [{ raw: body, extension: "html" }] }),
  ]).process(stylesheet, { from: undefined });
  const inner = `<!doctype html><style>${built.css}</style><body><main class="min-w-0"><div class="p-4">${body}</div></main>`;
  const attr = inner.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const file = join(dir, "page.html");
  // An iframe, because headless Chrome will not make its own window this narrow.
  writeFileSync(
    file,
    `<!doctype html><meta charset="utf-8"><iframe style="width:390px;height:844px;border:0" srcdoc="${attr}" onload="document.title='w=' + this.contentDocument.documentElement.scrollWidth"></iframe>`,
  );
  const dom = execFileSync(
    CHROME!,
    ["--headless", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--dump-dom", `file://${file}`],
    { encoding: "utf8", timeout: 30_000, stdio: ["ignore", "pipe", "ignore"] },
  );
  return Number(/<title>w=(\d+)<\/title>/.exec(dom)?.[1]);
}

describe("phone width", () => {
  it("keeps the rule that lets grid and flex children shrink", () => {
    expect(css).toMatch(FIX);
  });

  it.skipIf(!CHROME).each([
    ["player", PlayerDashboard],
    ["parent", ObserverDashboard],
  ])(
    "the %s dashboard with a long notification fits 390px, and would not without the rule",
    async (_name, Dashboard) => {
      const { container } = render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>,
      );
      expect(container.innerHTML).toContain(LONG);
      expect(await widthOnPhone(container.innerHTML, css)).toBe(390);
      expect(await widthOnPhone(container.innerHTML, css.replace(FIX, ""))).toBeGreaterThan(390);
    },
    60_000,
  );
});
