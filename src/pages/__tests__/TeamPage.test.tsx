// ============================================================================
// The team page and adding players to a team.
//
// Pinned: the numbers are what the server sent and a missing one is said, not
// zeroed; too little data is called that; a failed numbers request leaves the
// list of players usable; another coach's team asks the server for nothing;
// several players go in one request; and a new team opens on picking players.
// ============================================================================
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import en from "@/locales/en.json";
import type { CoachPlayer, ConnectedPlayer, Team, TeamMemberOverview, TeamOverview, TeamPeriod } from "@/types";

type Q<T> = { data: T | undefined; isLoading: boolean; isFetching: boolean; error: unknown; refetch: ReturnType<typeof vi.fn> };
const loaded = <T,>(data: T): Q<T> => ({ data, isLoading: false, isFetching: false, error: null, refetch: vi.fn() });
const failed = <T,>(): Q<T> => ({ data: undefined, isLoading: false, isFetching: false, error: { status: 500 }, refetch: vi.fn() });
const pending = <T,>(): Q<T> => ({ data: undefined, isLoading: true, isFetching: true, error: null, refetch: vi.fn() });

let teams: Q<Team[]>;
let overview: Q<TeamOverview>;
let roster: Q<CoachPlayer[]>;
let connectedPlayers: ConnectedPlayer[];
const asked = vi.fn();
const addMembers = vi.fn();
const removeMember = vi.fn();
const createTeam = vi.fn();

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "c1", role: "coach" } }) }));
vi.mock("@/store/ConnectionStore", () => ({ useConnections: () => ({ connectedPlayers }) }));
vi.mock("@/hooks/api/coach", () => ({ useCoachPlayers: () => roster }));
vi.mock("@/hooks/api/queries", () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useTeams: () => teams,
    useTeamOverview: (id?: string) => { asked(id); return overview; },
    useAddTeamMembers: () => ({ mutate: addMembers, isPending: false }),
    useRemoveTeamMember: () => ({ mutate: removeMember, isPending: false }),
    useCreateTeam: () => ({ mutate: createTeam, isPending: false }),
    useUpdateTeam: idle,
    useDeleteTeam: idle,
    useTrainings: () => loaded([]),
    usePlayerTournaments: () => loaded([]),
  };
});

import TeamPage from "@/pages/TeamPage";
import TeamsPage from "@/pages/TeamsPage";

const T = en.coachTeam;
const player = (id: string, firstName: string): ConnectedPlayer => ({ id, playerPublicId: `TAI-P-${id}`, firstName, lastName: "X", connectedSince: "2026-01-01T00:00:00Z" });
const SAM = player("p1", "Sam");
const ANA = player("p2", "Ana");
const LEO = player("p3", "Leo");
const team = (id: string, name: string, players: ConnectedPlayer[]): Team => ({ id, name, coachId: "c1", players, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" });
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

const period = (over: Partial<TeamPeriod> = {}): TeamPeriod => ({ sessions: 0, registers: 0, attendance: { attended: 0, marked: 0 }, matches: { played: 0, won: 0, lost: 0 }, ...over });
const member = (p: ConnectedPlayer, over: Partial<TeamMemberOverview> = {}): TeamMemberOverview => ({
  id: p.id, firstName: p.firstName, lastName: p.lastName, lastLogged: null, sessions: 0,
  attendance: { attended: 0, marked: 0 }, matches: { played: 0, won: 0, lost: 0 }, strings: { due: 0, ok: 0, unknown: 0 }, ...over,
});
const numbers = (members: TeamMemberOverview[], current = period(), previous = period()): Q<TeamOverview> =>
  loaded({ team: teams.data![0], windowDays: 28, current, previous, members });

const Where = () => { const l = useLocation(); return <output data-testid="loc">{l.pathname + l.search}</output>; };
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teams" element={<TeamsPage />} />
        <Route path="/teams/:teamId" element={<TeamPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
const region = (name: string) => within(screen.getByRole("region", { name }));
const row = (name: string) => within(screen.getByRole("listitem", { name }));
const names = () => screen.getAllByRole("listitem").map((li) => li.getAttribute("aria-label")).filter(Boolean);

beforeEach(() => {
  vi.clearAllMocks();
  connectedPlayers = [SAM, ANA, LEO];
  roster = loaded([]);
  teams = loaded([team("t1", "U14", [SAM, ANA]), team("t2", "Advanced", [LEO])]);
  overview = numbers([member(SAM), member(ANA)]);
});
afterEach(cleanup);

describe("TeamPage", () => {
  it("shows each member's records, links to their file, and the group's totals", () => {
    overview = numbers(
      [
        member(SAM, { lastLogged: { at: daysAgo(2), kind: "match" }, sessions: 6, attendance: { attended: 4, marked: 5 }, matches: { played: 4, won: 2, lost: 1 }, strings: { due: 1, ok: 1, unknown: 0 } }),
        member(ANA, { strings: { due: 0, ok: 0, unknown: 1 } }),
      ],
      period({ sessions: 4, registers: 3, attendance: { attended: 5, marked: 6 }, matches: { played: 4, won: 2, lost: 1 } }),
      period({ sessions: 2, registers: 1, attendance: { attended: 2, marked: 2 } }),
    );
    open("/teams/t1");

    const sam = row("Sam X");
    expect(sam.getByRole("link")).toHaveAttribute("href", "/players/p1");
    expect(sam.getByText(/^Last logged 2 days ago/)).toBeInTheDocument();
    expect(sam.getByText("6")).toBeInTheDocument();
    expect(sam.getByText("4 of 5")).toBeInTheDocument();
    expect(sam.getByText("2 won, 1 lost · 1 without a result")).toBeInTheDocument();
    expect(sam.getByText("Due in 1 racket")).toBeInTheDocument();

    const ana = row("Ana X");
    expect(ana.getByText(en.coachFile.lastLogged.never)).toBeInTheDocument();
    expect(ana.getAllByText(T.count.none)).toHaveLength(2);
    expect(ana.getByText(T.count.notMarked)).toBeInTheDocument();
    expect(ana.getByText(T.strings.unknown)).toBeInTheDocument();

    const glance = region(T.glance.label);
    expect(glance.getByText("register taken in 3 of 4")).toBeInTheDocument();
    expect(glance.getByText("1 of 2")).toBeInTheDocument();
    expect(glance.getByText("Ana")).toBeInTheDocument();

    // One register is not a month's attendance, however good it looks.
    const attendance = region(T.progress.title).getByRole("row", { name: new RegExp(T.members.attendance) });
    expect(within(attendance).getByText("5 of 6")).toBeInTheDocument();
    expect(within(attendance).getByText(T.compare.notEnough)).toBeInTheDocument();
    expect(attendance).not.toHaveTextContent("2 of 2");
  });

  it("with nothing before: says so, and offers no second column", () => {
    overview = numbers([member(SAM), member(ANA)], period({ sessions: 2 }));
    open("/teams/t1");
    const progress = region(T.progress.title);
    expect(progress.getByText(T.compare.nothingBefore)).toBeInTheDocument();
    expect(progress.queryByRole("columnheader", { name: T.compare.previous })).not.toBeInTheDocument();
  });

  it("with nothing recorded at all: no zero and no percentage anywhere", () => {
    open("/teams/t1");
    expect(region(T.progress.title).getByText(T.progress.empty)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\b0\b|%/);
  });

  it("starts with whoever has been quiet longest, and can be sorted another way", async () => {
    overview = numbers([member(ANA, { lastLogged: { at: daysAgo(1), kind: "match" }, sessions: 1 }), member(SAM, { lastLogged: { at: daysAgo(9), kind: "match" }, sessions: 5 })]);
    open("/teams/t1");
    expect(names()).toEqual(["Sam X", "Ana X"]);
    await userEvent.click(screen.getByRole("button", { name: T.sort.sessions }));
    expect(names()).toEqual(["Ana X", "Sam X"]);
  });

  it("numbers failed: the players are still there, and it can be retried", async () => {
    overview = failed();
    open("/teams/t1");
    expect(row("Sam X").getByRole("link")).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button"));
    expect(overview.refetch).toHaveBeenCalled();
  });

  it("loading: names already, no claim about their records", () => {
    overview = pending();
    open("/teams/t1");
    expect(row("Sam X").getByText(en.coachFile.lastLogged.loading)).toBeInTheDocument();
    expect(screen.queryByText(T.count.none)).not.toBeInTheDocument();
  });

  it("a team that is not this coach's: says so and asks for no numbers", () => {
    open("/teams/someone-elses");
    expect(screen.getByText(T.notFound.title)).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalledWith("someone-elses");
  });

  it("removes a player only after asking", async () => {
    open("/teams/t1");
    await userEvent.click(screen.getByRole("button", { name: "Remove Sam X from the team" }));
    expect(removeMember).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: en.teams.remove }));
    expect(removeMember).toHaveBeenCalledWith({ teamId: "t1", playerId: "p1" });
  });
});

describe("adding players", () => {
  it("says who is where, and adds several in one request", async () => {
    connectedPlayers = [SAM, ANA, LEO, player("p4", "Mia")];
    // Assigned by an academy, so in the server's roster but not a connection.
    roster = loaded([{ ...player("p5", "Noa"), lastLogged: null }]);
    open("/teams/t1");
    await userEvent.click(screen.getByRole("button", { name: T.add.open }));

    const dialog = within(screen.getByRole("dialog"));
    const box = (name: RegExp) => dialog.getByRole("checkbox", { name });
    expect(box(/Sam X.*Already in this team/)).toBeDisabled();
    expect(box(/Leo X.*In Advanced/)).toBeEnabled();
    expect(box(/Mia X.*No team/)).toBeEnabled();
    expect(dialog.getByRole("button", { name: T.add.open })).toBeDisabled();

    await userEvent.click(box(/Leo X/));
    // Searching for the next one does not lose the first.
    await userEvent.type(dialog.getByRole("textbox"), "noa");
    await userEvent.click(box(/Noa X/));
    await userEvent.click(dialog.getByRole("button", { name: "Add 2 players" }));

    expect(addMembers).toHaveBeenCalledTimes(1);
    const [sent, { onSuccess }] = addMembers.mock.calls[0];
    expect(sent.teamId).toBe("t1");
    expect(sent.players.map((p: ConnectedPlayer) => p.id)).toEqual(["p3", "p5"]);
    // Stays open until the server says yes.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    act(() => onSuccess());
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("with no players yet: points at connecting one", async () => {
    connectedPlayers = [];
    open("/teams/t1?add=1");
    expect(within(await screen.findByRole("dialog")).getByRole("link", { name: en.players.connect })).toHaveAttribute("href", "/connections");
  });
});

describe("TeamsPage", () => {
  it("a new team opens straight on picking its players", async () => {
    open("/teams");
    await userEvent.click(screen.getByRole("button", { name: en.teams.create }));
    await userEvent.type(screen.getByLabelText(en.teams.nameLabel), "U16");
    await userEvent.click(screen.getByRole("button", { name: en.teams.save }));
    const [sent, { onSuccess }] = createTeam.mock.calls[0];
    expect(sent.name).toBe("U16");
    teams = loaded([...teams.data!, team("t3", "U16", [])]);
    act(() => onSuccess({ data: { id: "t3" } }));
    expect(await screen.findByRole("dialog", { name: "Add players to U16" })).toBeInTheDocument();
    expect(screen.getByTestId("loc")).toHaveTextContent("/teams/t3?add=1");
  });

  it("names the players who are in no team", () => {
    connectedPlayers = [SAM, ANA, LEO, player("p4", "Mia")];
    open("/teams");
    expect(screen.getByText("1 player is not in any team yet: Mia X")).toBeInTheDocument();
  });

  it("an old /teams?team= link lands on the team", () => {
    open("/teams?team=t1");
    expect(screen.getByRole("heading", { level: 1, name: "U14" })).toBeInTheDocument();
    expect(screen.getByTestId("loc")).toHaveTextContent("/teams/t1");
  });
});
