// The Stats page with no match, one, three and eight: every block shows a real
// number with its sample or the one thing to do, and no percentage appears
// before its minimum. The API is mocked; hooks, formatting and i18n are real.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { emptyAggregateStats } from "@/lib/stats/format";
import { emptyPlayerIssueSummary, type AggregateMatchStats, type RecordTally } from "@/types";

const api = vi.hoisted(() => ({ getMatchTrends: vi.fn(), getMatchStats: vi.fn(), getMatches: vi.fn() }));
const issues = vi.hoisted(() => ({ playerSummary: vi.fn() }));
vi.mock("@/api/endpoints/matches", () => ({ matchesApi: api }));
vi.mock("@/api/endpoints/matchIssues", () => ({ matchIssuesApi: issues }));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "me", role: "player" }, hasRole: () => false }) }));

import StatsPage from "@/pages/StatsPage";

const tally = (won: number, total: number, matches: number): RecordTally => ({ won, total, matches });

function stats(results: ("win" | "loss" | null)[], over: Partial<AggregateMatchStats> = {}): AggregateMatchStats {
  const decided = results.filter(Boolean).length;
  const wins = results.filter((r) => r === "win").length;
  const rate = decided ? Math.round((wins / decided) * 1000) / 10 : null;
  const base = emptyAggregateStats();
  return {
    ...base,
    matchesPlayed: results.length,
    resultsRecorded: decided,
    wins: decided ? wins : null,
    losses: decided ? decided - wins : null,
    winRatePct: rate,
    surfaces: [
      { surface: "clay", matches: results.length, resultsRecorded: decided, wins, losses: decided - wins, winRatePct: rate },
    ],
    matchesWithoutRacquet: results.length,
    recentForm: {
      ...base.recentForm,
      sampleSize: results.length,
      matches: results.map((result, i) => ({ id: `m${i}`, date: "2026-12-01", surface: "clay", result })),
    },
    ...over,
  };
}

const mount = async (data: AggregateMatchStats) => {
  api.getMatchStats.mockResolvedValue({ data });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <StatsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Statistics" });
  await screen.findByText(data.matchesPlayed ? "Your record" : "No match data yet");
};
const tile = (label: string) => screen.getByText(label).parentElement!;
const text = () => document.body.textContent!;

beforeEach(() => {
  api.getMatches.mockResolvedValue({ data: [] });
  api.getMatchTrends.mockReset().mockResolvedValue({ data: { minimum: { results: 5, points: 40, matches: 2, buckets: 3 }, series: [] } });
  issues.playerSummary.mockResolvedValue({ data: emptyPlayerIssueSummary("me") });
});
afterEach(cleanup);

describe("StatsPage", () => {
  it("with no match: one thing to do and no number", async () => {
    await mount(stats([]));
    expect(screen.getByRole("link", { name: "Log your first match" })).toHaveAttribute("href", "/matches");
    expect(screen.queryByText("Matches won")).not.toBeInTheDocument();
    expect(text()).not.toMatch(/%|—/);
  });

  it("with one match: a record, no percentage, and what adds more", async () => {
    await mount(
      stats(["win"], {
        record: {
          sets: tally(2, 3, 1),
          games: tally(16, 32, 1),
          tieBreaks: tally(1, 1, 1),
          decidingSets: tally(1, 1, 1),
          resultsFromScore: 1,
          opponents: [{ opponentId: "o", name: "Ana Ruiz", matches: 1, resultsRecorded: 1, wins: 1, lastPlayed: "2026-12-01T00:00:00.000Z" }],
        },
      }),
    );
    expect(tile("Matches won")).toHaveTextContent("Matches won1 of 1from 1 match");
    expect(tile("Sets won")).toHaveTextContent("2 of 3from 1 match");
    expect(tile("Games won")).toHaveTextContent("16 of 32from 1 match");
    expect(tile("Tie-breaks")).toHaveTextContent("won 1 of 1");
    expect(tile("Deciding sets")).toHaveTextContent("won 1 of 1");
    expect(screen.getByText(/1 result was read from the score/)).toBeInTheDocument();
    expect(screen.getByText("Ana Ruiz").closest("li")).toHaveTextContent("Dec 1, 2026won 1 of 1");
    expect(screen.getByText("4 more matches with a result for a win rate.")).toBeInTheDocument();
    expect(screen.getByText(/tap them in right after you save/)).toBeInTheDocument();
    expect(text()).not.toMatch(/\d\s?%|Not enough/);
    expect(api.getMatchTrends).not.toHaveBeenCalled();
  });

  it("with three matches: counts by surface, an unfinished match named, still no percentage", async () => {
    await mount(stats(["win", "loss", null]));
    expect(tile("Matches won")).toHaveTextContent("1 of 2from 2 matches");
    expect(screen.getByText("Clay").parentElement).toHaveTextContent("won 1 of 2");
    expect(screen.getByText(/1 match has no result yet: edit it/)).toBeInTheDocument();
    expect(screen.getByText("3 more matches with a result for a win rate.")).toBeInTheDocument();
    expect(text()).not.toMatch(/\d\s?%/);
  });

  it("with eight matches: the win rate appears, the trend loads, and serve counts keep their sample", async () => {
    const base = emptyAggregateStats();
    await mount(
      stats(["win", "win", "loss", "win", "loss", "win", "win", "loss"], {
        serve: {
          ...base.serve,
          firstServePct: { value: 60, sample: 1, won: 33, total: 55 },
          firstServeWonPct: { value: 70, sample: 2, won: 42, total: 60 },
          aces: { value: 0, sample: 1 },
        },
      }),
    );
    expect(tile("Matches won")).toHaveTextContent("5 of 862.5%");
    expect(screen.queryByText(/for a win rate/)).not.toBeInTheDocument();
    expect(api.getMatchTrends).toHaveBeenCalledWith("me");
    const card = (label: string) => screen.getByText(label).parentElement!;
    // One match is not enough for a percentage; two with 40 points are. A real 0 stays 0.
    expect(card("1st serve in")).toHaveTextContent("1st serve in33 of 55from 1 match");
    expect(card("1st serve points won")).toHaveTextContent("70% (42 of 60)from 2 matches");
    expect(card("Aces")).toHaveTextContent("Aces0from 1 match");
    expect(screen.getByText(/Not counted yet: 2nd serve points won/)).toBeInTheDocument();
    expect(within(document.body).queryByText(/tap them in right after/)).not.toBeInTheDocument();
  });
});
