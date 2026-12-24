// ============================================================================
// IssueSummaryCard — what went wrong most, lately.
//
// Pins that every tag prints its count with its sample, that the marks are the
// server's, that no advice is worded here, and that only a coach gets the link
// into the Session Builder.
// ============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PlayerIssueSummary } from "@/types";
import { emptyPlayerIssueSummary } from "@/types/matchIssues";

const auth = vi.hoisted(() => ({ role: "coach" }));
vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: auth.role === "coach" ? "c1" : "p1", role: auth.role },
    isAuthenticated: true,
    isLoading: false,
    hasRole: (r: string) => auth.role === r,
  }),
}));

const api = vi.hoisted(() => ({ playerSummary: vi.fn() }));
vi.mock("@/api/endpoints/matchIssues", () => ({ matchIssuesApi: api }));

import { IssueSummaryCard } from "@/components/matches/IssueSummaryCard";

const PATTERN: PlayerIssueSummary = {
  playerId: "p1",
  window: { requested: 5, matchesConsidered: 5, matchesWithIssues: 5, lossesWithIssues: 3, from: "2026-05-01T00:00:00.000Z", to: "2026-06-01T00:00:00.000Z" },
  totalEntries: 9,
  byTag: [
    { tag: "footwork", count: 4, matches: 4, losses: 3, raisedBy: ["player", "coach"] },
    { tag: "serve", count: 3, matches: 3, losses: 1, raisedBy: ["player"] },
    { tag: "backhand", count: 1, matches: 1, losses: 0, raisedBy: ["coach"] },
    { tag: "net", count: 1, matches: 1, losses: 0, raisedBy: ["player"] },
  ],
  recurring: ["footwork", "serve"],
  fading: ["backhand"],
  fresh: ["net"],
  nextStep: { tag: "footwork", focusArea: "movement" },
  confidence: { level: "high", matchesWithIssues: 5, raisedBy: ["player", "coach"] },
};

function mount(playerId = "p1") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <IssueSummaryCard playerId={playerId} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.role = "coach";
  api.playerSummary.mockResolvedValue({ data: PATTERN });
});
afterEach(cleanup);

describe("IssueSummaryCard", () => {
  const rows = async () => (await screen.findAllByRole("listitem")).map((li) => li.textContent);

  it("counts each tag over the tagged matches, with losses and the server's marks", async () => {
    mount();
    expect(await rows()).toEqual([
      "Footwork4 of 5 matches3 of them lost · keeps coming back",
      "Serve3 of 5 matches1 of them lost · keeps coming back",
      "Backhand1 of 5 matchesnot in the last 2 matches",
      "Net play1 of 5 matchesnew in the last match",
    ]);
    expect(screen.getByRole("link", { name: "Build a session: Footwork" })).toHaveAttribute(
      "href",
      "/session-builder?focus=movement",
    );
    expect(api.playerSummary).toHaveBeenCalledWith("p1", undefined);
  });

  it("gives a player the counts, no advice and no link", async () => {
    auth.role = "player";
    mount();
    expect(await rows()).toHaveLength(4);
    expect(screen.queryByRole("link")).toBeNull();
    expect(document.body.textContent).not.toMatch(/work on/i);
  });

  it("claims no pattern from a single tagged match", async () => {
    api.playerSummary.mockResolvedValue({
      data: {
        ...emptyPlayerIssueSummary("p1"),
        window: { requested: 5, matchesConsidered: 3, matchesWithIssues: 1, lossesWithIssues: 0, from: null, to: null },
        totalEntries: 1,
        byTag: [{ tag: "serve", count: 1, matches: 1, losses: 0, raisedBy: ["player"] }],
        fresh: ["serve"],
      },
    });
    mount();
    expect(await rows()).toEqual(["Serve1 of 1 match"]);
    expect(screen.getByText(/1 of the last 3 matches/)).toBeInTheDocument();
  });

  it("with no tags says the one thing to do, to a player and to a coach", async () => {
    api.playerSummary.mockResolvedValue({ data: emptyPlayerIssueSummary("p1") });
    mount();
    expect(await screen.findByText(/Open a match and tap what went wrong/)).toBeInTheDocument();
    cleanup();
    auth.role = "player";
    mount();
    expect(await screen.findByText(/After you save a match, tap what needs work/)).toBeInTheDocument();
  });
});
