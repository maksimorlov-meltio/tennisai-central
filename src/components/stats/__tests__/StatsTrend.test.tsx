// The trend card and the page around it: what is stated, what is withheld, and
// whose figures are asked for. The API module is mocked; hooks and i18n are real.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { emptyAggregateStats } from "@/lib/stats/format";
import { emptyPlayerIssueSummary, type AggregateMatchStats, type MatchTrends, type MatchTrendSeries } from "@/types";

const api = vi.hoisted(() => ({ getMatchTrends: vi.fn(), getMatchStats: vi.fn(), getMatches: vi.fn() }));
vi.mock("@/api/endpoints/matches", () => ({ matchesApi: api }));
vi.mock("@/api/endpoints/matchIssues", () => ({
  matchIssuesApi: { playerSummary: async (id: string) => ({ data: emptyPlayerIssueSummary(id) }) },
}));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "me", role: "player" }, hasRole: () => false }) }));

import { StatsTrend } from "@/components/stats";
import StatsPage from "@/pages/StatsPage";

const bucket = (start: string, value: number | null, matches: number, won: number, total: number) => ({ start, value, matches, won, total });
const wins: MatchTrendSeries = {
  metric: "winRatePct",
  granularity: "month",
  enough: true,
  matches: 17,
  buckets: [
    bucket("2026-01-01", 0, 5, 0, 5),
    bucket("2026-02-01", null, 0, 0, 0),
    bucket("2026-03-01", 60, 5, 3, 5),
    bucket("2026-04-01", 40, 5, 2, 5),
    bucket("2026-05-01", null, 2, 2, 2),
  ],
};
const few = (metric: MatchTrendSeries["metric"], matches: number): MatchTrendSeries => ({
  metric,
  granularity: "quarter",
  enough: false,
  matches,
  buckets: matches ? [bucket("2026-04-01", null, matches, matches, matches)] : [],
});
const answer = (...series: MatchTrendSeries[]): { data: MatchTrends } => ({
  data: { minimum: { results: 5, points: 40, matches: 2, buckets: 3 }, series },
});

const show = (node: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
});
afterEach(cleanup);

describe("StatsTrend", () => {
  it("asks for the player it was given and prints every figure with its sample", async () => {
    api.getMatchTrends.mockResolvedValue(answer(wins));
    show(<StatsTrend playerId="another-player" />);
    const rows = within(await screen.findByRole("list", { name: "Matches won" })).getAllByRole("listitem");
    expect(api.getMatchTrends).toHaveBeenCalledWith("another-player");
    expect(rows.map((r) => r.textContent)).toEqual([
      "Jan 20260%won 0 of 5",
      "Feb 2026—Nothing entered",
      "Mar 202660%won 3 of 5",
      "Apr 202640%won 2 of 5",
      "May 2026—won 2 of 2 · too few for a percentage",
    ]);
    expect(screen.getByText(/needs 5 matches with a result/)).toBeInTheDocument();
  });

  it("draws nothing and shows no percentage without enough matches", async () => {
    api.getMatchTrends.mockResolvedValue(answer(few("winRatePct", 2)));
    show(<StatsTrend playerId="p" />);
    expect(await screen.findByText("Not enough matches yet")).toBeInTheDocument();
    expect(screen.getByText(/data from 2 matches/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d\s?%/);
  });

  it("opens on a figure that has a trend, offers only entered ones, and names quarters", async () => {
    const games: MatchTrendSeries = {
      metric: "gamesWonPct",
      granularity: "quarter",
      enough: true,
      matches: 9,
      buckets: [bucket("2025-10-01", 52.5, 3, 42, 80), bucket("2026-01-01", 50, 3, 30, 60), bucket("2026-04-01", 55, 3, 33, 60)],
    };
    api.getMatchTrends.mockResolvedValue(answer(few("winRatePct", 9), games, few("firstServePct", 0)));
    show(<StatsTrend playerId="p" />);
    const list = await screen.findByRole("list", { name: "Games won" });
    expect(within(list).getByText("Oct – Dec 2025")).toBeInTheDocument();
    expect(within(list).getByText("42 of 80 games · 3 matches")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "1st serve in" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Matches won" }));
    expect(screen.getByText("Not enough matches yet")).toBeInTheDocument();
  });

  it("has an empty state", async () => {
    api.getMatchTrends.mockResolvedValue(answer(few("winRatePct", 0)));
    show(<StatsTrend playerId="p" />);
    expect(await screen.findByText(/Nothing to compare yet/)).toBeInTheDocument();
  });

  it("says when it failed and offers a retry", async () => {
    api.getMatchTrends.mockRejectedValue(new Error("boom"));
    show(<StatsTrend playerId="p" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the figures over time.");
    expect(screen.getByRole("button", { name: /try again|retry/i })).toBeInTheDocument();
  });
});

describe("StatsPage", () => {
  const stats = (over: Partial<AggregateMatchStats> = {}): AggregateMatchStats => ({
    ...emptyAggregateStats(),
    matchesPlayed: 2,
    resultsRecorded: 2,
    wins: 1,
    losses: 1,
    winRatePct: 50,
    ...over,
  });
  beforeEach(() => {
    api.getMatches.mockResolvedValue({ data: [] });
    api.getMatchTrends.mockResolvedValue(answer(few("winRatePct", 2)));
  });

  it("replaces a wall of dashes with one line on how to get serve numbers", async () => {
    api.getMatchStats.mockResolvedValue({ data: stats() });
    show(<StatsPage />);
    expect(await screen.findByText("Want serve and return numbers?")).toBeInTheDocument();
    expect(screen.queryByText("Aces")).not.toBeInTheDocument();
    expect(await screen.findByText("Not enough matches yet")).toBeInTheDocument();
    expect(api.getMatchTrends).toHaveBeenCalledWith("me");
  });

  it("shows the counts that were entered, keeps a real zero, and names the rest", async () => {
    const base = stats();
    api.getMatchStats.mockResolvedValue({ data: { ...base, serve: { ...base.serve, aces: { value: 0, sample: 1 } } } });
    show(<StatsPage />);
    expect((await screen.findByText("Aces")).parentElement).toHaveTextContent("Aces0from 1 match");
    expect(screen.getByText(/Not entered yet: 1st serve in,/)).toBeInTheDocument();
    expect(screen.queryByText("Want serve and return numbers?")).not.toBeInTheDocument();
  });
});
