// ============================================================================
// The coach's one page on a player, and "last logged" on the roster.
//
// Pinned: what was entered is shown and what was not is said, not zeroed; one
// failing request takes down its own section only; another player's feedback
// is not shown as this one's; and an id the coach is not linked to asks the
// server for none of that player's data.
// ============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import en from "@/locales/en.json";
import type { CoachPlayer, ConnectedPlayer, EquipmentItem, MatchView, PlayerExpenses, StringSetup, TrainingSession } from "@/types";

type Q<T> = { data: T | undefined; isLoading: boolean; error: unknown; refetch: ReturnType<typeof vi.fn> };
const loaded = <T,>(data: T): Q<T> => ({ data, isLoading: false, error: null, refetch: vi.fn() });
const failed = <T,>(status = 500): Q<T> => ({ data: undefined, isLoading: false, error: { status, message: "x" }, refetch: vi.fn() });
const pending = <T,>(): Q<T> => ({ data: undefined, isLoading: true, error: null, refetch: vi.fn() });

let connectedPlayers: ConnectedPlayer[];
let roster: Q<CoachPlayer[]>;
let trainings: Q<TrainingSession[]>;
let matches: Q<MatchView[]>;
let equipment: Q<EquipmentItem[]>;
let setups: Q<StringSetup[]>;
let expenses: Q<PlayerExpenses>;
const asked = vi.fn();

vi.mock("@/store/ConnectionStore", () => ({ useConnections: () => ({ connectedPlayers }) }));
vi.mock("@/hooks/api/coach", () => ({
  useCoachPlayers: () => roster,
  usePlayerExpenses: (id: string) => { asked(id); return expenses; },
}));
vi.mock("@/hooks/api/matches", () => ({ useMatches: (id: string) => { asked(id); return matches; } }));
// Has its own suite; here it only has to be asked for the right player.
vi.mock("@/components/stats", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/stats")>()),
  StatsTrend: ({ playerId }: { playerId: string }) => <div data-testid="trend">{playerId}</div>,
}));
// Has its own suite.
vi.mock("@/components/matches/PlayerMatchResults", () => ({
  PlayerMatchResults: () => <div data-testid="match-results" />,
}));
vi.mock("@/hooks/api/queries", () => ({
  useTrainings: () => trainings,
  usePlayerTournaments: () => loaded([]),
  useTeams: () => loaded([]),
  useEquipment: (id: string) => { asked(id); return equipment; },
  useStringSetups: (id: string) => { asked(id); return setups; },
  useDeleteStringSetup: () => ({ mutate: vi.fn(), isPending: false }),
  // The racket row now carries the hours-on-this-set control (string workstream).
  useUpdateStringSetup: () => ({ mutate: vi.fn(), isPending: false }),
}));
// Have their own suites and their own queries.
vi.mock("@/components/focus/BriefingSection", () => ({ BriefingSection: ({ playerId }: { playerId: string }) => <div data-testid="briefing">{playerId}</div> }));
vi.mock("@/components/matches/IssueSummaryCard", () => ({ IssueSummaryCard: ({ playerId }: { playerId: string }) => <div data-testid="issues">{playerId}</div> }));
vi.mock("@/components/stats/MatchDetailPanel", () => ({ MatchDetailPanel: () => null }));
vi.mock("@/components/equipment/RestringDialog", () => ({ RestringDialog: () => null }));
vi.mock("@/components/players/PlayerStatsDrawer", () => ({ PlayerStatsDrawer: () => null }));
vi.mock("@/components/equipment/PlayerEquipmentDrawer", () => ({ PlayerEquipmentDrawer: () => null }));

import PlayerFilePage from "@/pages/PlayerFilePage";
import PlayersPage from "@/pages/PlayersPage";

const C = en.coachFile;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString(); };

const SAM: ConnectedPlayer = { id: "p1", playerPublicId: "TAI-P-1", firstName: "Sam", lastName: "One", connectedSince: "2026-01-01T00:00:00Z" };
const samRow = (lastLogged: CoachPlayer["lastLogged"]): CoachPlayer => ({ id: "p1", playerPublicId: "TAI-P-1", firstName: "Sam", lastName: "One", lastLogged });

function session(over: Partial<TrainingSession> = {}): TrainingSession {
  return { id: "s1", title: "Serve work", trainingType: "individual", coachId: "c1", playerIds: ["p1"], startDate: daysAgo(3), endDate: daysAgo(3), createdAt: daysAgo(9), ...over };
}
const expense = (id: string, description: string): PlayerExpenses["entries"][number] => ({ id, category: "travel", description, amount: 120, currency: "EUR", date: "2026-03-14" });

const open = (id = "p1") =>
  render(
    <MemoryRouter initialEntries={[`/players/${id}`]}>
      <Routes>
        <Route path="/players/:playerId" element={<PlayerFilePage />} />
        <Route path="/players" element={<PlayersPage />} />
      </Routes>
    </MemoryRouter>,
  );
const section = (name: string) => within(screen.getByRole("region", { name }));

beforeEach(() => {
  asked.mockClear();
  connectedPlayers = [SAM];
  roster = loaded([samRow(null)]);
  trainings = loaded([]);
  matches = loaded([]);
  equipment = loaded([]);
  setups = loaded([]);
  expenses = loaded({ season: { label: "2026", start: "2026-01-01", end: "2026-12-31" }, totals: [], entries: [] });
});
afterEach(cleanup);

describe("PlayerFilePage", () => {
  it("puts sessions, matches, strings, bag and spending on one page", () => {
    roster = loaded([samRow({ at: daysAgo(2), kind: "expense" })]);
    trainings = loaded([session({ sessionCheckIns: [{ feeling: "good", energyLevel: 4, tags: [], submittedAt: daysAgo(3), submittedBy: "p1" }] })]);
    matches = loaded([{ id: "m1", playerId: "p1", date: "2026-12-01", surface: "clay", format: "best_of_3", result: "win", scoreSets: [{ player: 6, opponent: 4 }], opponentName: "Rival A" } as unknown as MatchView]);
    equipment = loaded([
      { id: "r1", playerId: "p1", category: "racket", name: "Match racket", condition: "Good" },
      { id: "sh", playerId: "p1", category: "shoes", name: "Clay shoes" },
    ] as EquipmentItem[]);
    setups = loaded([{ id: "set1", playerId: "p1", racketItemId: "r1", mainsCustomName: "Poly 1.25", tensionMainsKg: 23, strungAt: daysAgo(12), hoursPlayed: 9, isCurrent: true, createdAt: "", updatedAt: "" } as StringSetup]);
    expenses = loaded({
      season: { label: "2026", start: "2026-01-01", end: "2026-12-31" },
      totals: [{ currency: "EUR", entries: 1, total: 120, byCategory: { travel: 120 } }],
      entries: [{ ...expense("e1", "Bus to the open"), amount: 12.5 }],
    });
    open();

    expect(screen.getByRole("heading", { level: 1, name: "Sam One" })).toBeInTheDocument();
    expect(screen.getByText(/^Last logged 2 days ago, .* · expense$/)).toBeInTheDocument();
    expect(section(C.sessions.title).getByText("Good · energy 4/5")).toBeInTheDocument();
    expect(section(C.matches.title).getByText("Rival A")).toBeInTheDocument();
    expect(screen.getByTestId("issues")).toHaveTextContent("p1");
    expect(section(C.strings.title).getByText(/12 days on these strings · 9 h played/)).toBeInTheDocument();
    expect(section(C.bag.title).getByText("Clay shoes")).toBeInTheDocument();
    expect(section(C.bag.title).getByText(C.bag.conditionUnknown)).toBeInTheDocument();
    expect(section(C.spending.title).getByText("Bus to the open")).toBeInTheDocument();
    // As entered, not rounded to 13.
    expect(section(C.spending.title).getByText("€12.50")).toBeInTheDocument();

    const glance = within(screen.getByRole("navigation", { name: C.glance.label }));
    expect(glance.getByRole("link", { name: /12 days/ })).toHaveAttribute("href", "#strings");
    // The season is a label, not a quantity: never "2,026".
    expect(glance.getByText("Spent in 2026")).toBeInTheDocument();
    expect(glance.getByText("€120")).toBeInTheDocument();
  });

  it("the oldest strings are ones still in a racket, not a set left un-retired under a newer one", () => {
    const set = (id: string, days: number) => ({ id, playerId: "p1", racketItemId: "r1", tensionMainsKg: 23, strungAt: daysAgo(days), isCurrent: true, createdAt: "", updatedAt: "" }) as StringSetup;
    setups = loaded([set("new", 5), set("forgotten", 90)]);
    open();
    const glance = within(screen.getByRole("navigation", { name: C.glance.label }));
    expect(glance.getByText("5 days")).toBeInTheDocument();
    expect(glance.queryByText("90 days")).not.toBeInTheDocument();
  });

  it("offers no way to add, change or remove an expense", () => {
    expenses = loaded({ season: { label: "2026", start: "", end: "" }, totals: [], entries: [expense("e1", "Bus")] });
    open();
    expect(section(C.spending.title).queryByRole("button")).not.toBeInTheDocument();
    expect(section(C.spending.title).getByText(C.spending.description)).toBeInTheDocument();
  });

  it("with nothing entered: every section says so and no number is made up", () => {
    open();
    expect(screen.getByText(C.lastLogged.never)).toBeInTheDocument();
    expect(screen.getByText("No past session with Sam yet.")).toBeInTheDocument();
    expect(screen.getByText("Sam has no match logged yet.")).toBeInTheDocument();
    expect(screen.getByText("Sam has not added a racket yet.")).toBeInTheDocument();
    expect(screen.getByText(C.bag.empty)).toBeInTheDocument();
    expect(screen.getByText("No expense logged for Sam yet.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/0 days|€0|0%/);
  });

  it("change over time: this 28 days beside the 28 before, and no average over too few answers", () => {
    const felt = (id: string, days: number, energyLevel: number) =>
      session({ id, startDate: daysAgo(days), endDate: daysAgo(days), sessionCheckIns: [{ feeling: "good", energyLevel, tags: [], submittedAt: daysAgo(days), submittedBy: "p1" }] });
    trainings = loaded([felt("a", 2, 3), felt("b", 5, 4), felt("c", 9, 5), felt("d", 40, 1)]);
    matches = loaded([{ id: "m1", playerId: "p1", date: daysAgo(35), surface: "clay", format: "best_of_3", result: "loss", scoreSets: [] } as unknown as MatchView]);
    open();
    const cells = (name: string) => within(section(en.coachTeam.player.title).getByRole("row", { name: new RegExp(`^${name}`) })).getAllByRole("cell").map((c) => c.textContent);
    expect(cells(en.coachTeam.members.sessions)).toEqual(["3", "1"]);
    expect(cells(en.coachTeam.player.energy)).toEqual(["4.0 of 5, from 3 answers", en.coachTeam.compare.notEnough]);
    expect(cells(en.coachTeam.members.attendance)).toEqual([en.coachTeam.compare.notEnough, en.coachTeam.compare.notEnough]);
    expect(cells(en.coachTeam.members.matches)).toEqual([en.coachTeam.count.none, "0 won, 1 lost"]);
  });

  it("does not show a team-mate's feedback as this player's", () => {
    trainings = loaded([session({ playerIds: ["p1", "p2"], sessionCheckIns: [{ feeling: "awful", energyLevel: 1, tags: [], submittedAt: daysAgo(3), submittedBy: "p2" }] })]);
    open();
    expect(screen.queryByText(/Awful/)).not.toBeInTheDocument();
    expect(section(C.sessions.title).getByText("No feedback from Sam")).toBeInTheDocument();
  });

  it("one failing section keeps to itself and retries on its own", async () => {
    expenses = failed();
    trainings = loaded([session()]);
    open();
    const spending = section(C.spending.title);
    expect(spending.getByText(C.loadError.spending)).toBeInTheDocument();
    expect(section(C.sessions.title).getByText("Serve work")).toBeInTheDocument();
    await userEvent.setup().click(spending.getByRole("button", { name: en.states.retry }));
    expect(expenses.refetch).toHaveBeenCalledTimes(1);
    expect(trainings.refetch).not.toHaveBeenCalled();
  });

  it("a section still loading does not claim to be empty", () => {
    matches = pending();
    open();
    expect(screen.queryByText("Sam has no match logged yet.")).not.toBeInTheDocument();
  });

  it("the roster request failing costs only the last-logged line", () => {
    roster = failed();
    trainings = loaded([session()]);
    open();
    expect(screen.getByText(C.lastLogged.error)).toBeInTheDocument();
    expect(section(C.sessions.title).getByText("Serve work")).toBeInTheDocument();
  });

  it("an id the coach is not linked to: says so and asks for none of their data", () => {
    open("somebody-else");
    expect(screen.getByText(C.notLinked.title)).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it("long expense lists open on request", async () => {
    expenses = loaded({ season: { label: "2026", start: "", end: "" }, totals: [], entries: Array.from({ length: 7 }, (_, i) => expense(`e${i}`, `Cost ${i}`)) });
    open();
    expect(screen.queryByText("Cost 6")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Show all 7" }));
    expect(screen.getByText("Cost 6")).toBeInTheDocument();
  });
});

describe("PlayersPage: who to chase", () => {
  const list = () => render(<MemoryRouter><PlayersPage /></MemoryRouter>);

  it("shows each player's last logged fact, an assigned player included, and links to the file", () => {
    roster = loaded([samRow({ at: daysAgo(3), kind: "match" }), { id: "p2", playerPublicId: "TAI-P-2", firstName: "Ana", lastName: "Two", lastLogged: null }]);
    list();
    expect(screen.getByText(/^Last logged 3 days ago, .* · match$/)).toBeInTheDocument();
    expect(screen.getByText(C.lastLogged.never)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the file of Sam One" })).toHaveAttribute("href", "/players/p1");
    expect(screen.getByRole("link", { name: "Open the file of Ana Two" })).toHaveAttribute("href", "/players/p2");
  });

  it("when the check fails it says that, and does not say 'nothing logged'", () => {
    roster = failed();
    list();
    expect(screen.getByText(C.lastLogged.error)).toBeInTheDocument();
    expect(screen.queryByText(C.lastLogged.never)).not.toBeInTheDocument();
  });
});
