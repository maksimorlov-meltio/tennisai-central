// Money on the dashboards is never added across currencies, a player can share
// before logging anything, and a refused parent is told what to ask for.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import en from "@/locales/en.json";
import { ApiError } from "@/api/client";
import { SeasonCosts } from "@/components/finance/SeasonCosts";
import { ParentFinanceSummaries } from "@/components/finance/ParentFinanceSummaries";
import FinancePage from "@/pages/FinancePage";
import type { FinanceSummary } from "@/types";

let role: "player" | "observer" = "player";
let children = [{ id: "p1", firstName: "Sam" }];
let summaries: Record<string, { data?: FinanceSummary; error?: unknown }> = {};
let entriesError: unknown = null;

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: role === "player" ? "p1" : "o1", role, firstName: "T" } }),
}));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => ({ connectedPlayers: role === "observer" ? [{ id: "p1", firstName: "Sam" }] : [] }),
}));
vi.mock("@/hooks/api/parent", () => ({ useParentChildren: () => ({ data: children, isLoading: false }) }));
const idle = { mutate: vi.fn(), isPending: false };
vi.mock("@/hooks/api/queries", () => ({
  useFinanceEntries: () => ({ data: [], isLoading: false, error: entriesError, refetch: vi.fn() }),
  useFinanceSummary: (id: string) => ({ isLoading: false, refetch: vi.fn(), error: null, ...(summaries[id] ?? {}) }),
  useFinanceAccess: () => ({
    data: { grants: [], eligible: [{ id: "o1", name: "Morgan Lee", role: "observer" }] },
    isLoading: false,
    error: null,
  }),
  useCreateFinanceEntry: () => idle,
  useUpdateFinanceEntry: () => idle,
  useDeleteFinanceEntry: () => idle,
  useSaveFinanceBudget: () => idle,
  useSetFinanceAccess: () => idle,
  useRemoveFinanceAccess: () => idle,
  useFinanceInsights: () => ({ isLoading: true }),
}));

const block = (currency: string, byCategory: Record<string, number>) => {
  const expenses = Object.values(byCategory).reduce((a, b) => a + b, 0);
  return { currency, entries: 1, income: 0, expenses, net: -expenses, byCategory, incomeByCategory: {} };
};
const summary = (currency: string, ...perCurrency: ReturnType<typeof block>[]) =>
  ({
    currency,
    perCurrency,
    season: { label: "2026", start: "2026-01-01", end: "2026-12-31" },
    totalTraining: 0,
    totalTravel: 0,
    totalTournament: 0,
    totalEquipment: 0,
  }) as FinanceSummary;

/** Ignores the non-breaking spaces and symbol placement of the formatter. */
const money = (amount: string) => screen.queryAllByText((t) => t.replace(/\s/g, "").includes(amount));

beforeEach(() => {
  role = "player";
  children = [{ id: "p1", firstName: "Sam" }];
  summaries = {};
  entriesError = null;
});
afterEach(cleanup);

describe("the season costs card", () => {
  it("shows EUR 47 of stringing, not a total of zero", () => {
    render(<SeasonCosts summary={summary("EUR", block("EUR", { stringing: 47 }))} />);
    expect(screen.getByText(en.finance.category.stringing)).toBeInTheDocument();
    expect(money("€47")).toHaveLength(2); // the line and the total
    expect(money("€0")).toHaveLength(0);
  });

  it("totals the main currency and names the other without adding it", () => {
    render(
      <SeasonCosts
        summary={summary(
          "EUR",
          block("USD", { training: 800, travel: 640, equipment: 220 }),
          block("EUR", { coaching: 360, stringing: 28, tournament_fee: 95, accommodation: 90 }),
        )}
      />,
    );
    expect(money("€573")).toHaveLength(1);
    expect(money("$1,660")).toHaveLength(1); // in the "also spent" line
    expect(money("2,233")).toHaveLength(0);
    expect(money("€800")).toHaveLength(0);
    expect(screen.getByText(en.finance.category.accommodation)).toBeInTheDocument();
  });
});

describe("a player with no expenses", () => {
  it("can still open Access and grant a parent", () => {
    render(<MemoryRouter><FinancePage /></MemoryRouter>);
    expect(screen.getByText(en.empty.finance.title)).toBeInTheDocument();
    const tab = screen.getByRole("tab", { name: en.finance.tabs.access });
    fireEvent.mouseDown(tab);
    expect(screen.getByText("Morgan Lee")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.finance.access.grant })).toBeInTheDocument();
  });
});

describe("a parent without access", () => {
  const refused = new ApiError(403, "no");

  it("is told on the Finance page what to ask the child to press", () => {
    role = "observer";
    entriesError = refused;
    render(<MemoryRouter><FinancePage /></MemoryRouter>);
    expect(screen.getByText(/Only Sam can share this/)).toHaveTextContent(
      "open Finance, choose the Access tab, pick “View” next to your name and press Grant",
    );
  });

  it("is told the same on the dashboard card, with one child and nothing to select", () => {
    summaries = { p1: { error: refused } };
    render(<ParentFinanceSummaries players={[{ id: "p1", firstName: "Sam", shareable: true }]} />);
    expect(screen.getByText(/Only Sam can share this/)).toBeInTheDocument();
  });

  it("is not told to ask a child who cannot grant it", () => {
    render(<ParentFinanceSummaries players={[{ id: "p2", firstName: "Kim", shareable: false }]} />);
    expect(screen.getByText(/can't be shared with this account/)).toBeInTheDocument();
    expect(screen.queryByText(/Only Kim can share/)).toBeNull();
  });

  it("sees the costs once granted", () => {
    summaries = { p1: { data: summary("EUR", block("EUR", { travel: 120 })) } };
    render(<ParentFinanceSummaries players={[{ id: "p1", firstName: "Sam", shareable: true }]} />);
    expect(money("€120").length).toBeGreaterThan(0);
  });
});
