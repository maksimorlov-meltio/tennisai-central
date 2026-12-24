// ============================================================================
// QuickActions — the phone header's two-tap sheet.
//
// What matters to a coach or player standing at the fence:
//   • the sheet lists only THEIR action (and a role with nothing to do gets no
//     trigger at all, rather than a button that opens an empty sheet);
//   • tap two lands in a form that, submitted, calls the EXISTING mutation
//     with the payload the endpoint already takes;
//   • a failed save keeps what they typed and says why, inside the sheet.
//
// Every data hook is mocked at the module boundary — the sheet must never
// fetch anything before it is opened, and these specs are about the sheet.
// vaul needs two jsdom shims (pointer capture, a computed transform); they
// live in src/test/vaulJsdom.ts and are installed per sheet-test file.
// The Radix Selects are never opened here (jsdom lacks the pointer-capture
// APIs they need); the coach form pre-selects its only target, and the player
// form's one Select (surface) has a default.
// ============================================================================

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserRole } from "@/types";
import { installVaulJsdomShims } from "@/test/vaulJsdom";

beforeAll(installVaulJsdomShims);

const auth = { role: "coach" as UserRole };
const createTraining = { mutateAsync: vi.fn(), isPending: false };
const createMatch = { mutateAsync: vi.fn(), isPending: false };
const createOpponent = { mutateAsync: vi.fn(), isPending: false };
const matches: Array<Record<string, unknown>> = [];
const opponents: Array<Record<string, unknown>> = [];
const addIssue = { mutateAsync: vi.fn(), isPending: false };
const deleteIssue = { mutateAsync: vi.fn(), isPending: false };
const connections = { connectedPlayers: [] as Array<{ id: string; firstName: string; lastName: string }> };

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", firstName: "Aleksandr", lastName: "Kalinin", role: auth.role } }),
}));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => connections,
}));
vi.mock("@/hooks/api/queries", () => ({
  useTeams: () => ({ data: [] }),
  useCreateTraining: () => createTraining,
  useTrainings: () => ({ data: [] }),
  usePlayerTournaments: () => ({ data: [] }),
}));
vi.mock("@/hooks/api/matches", () => ({
  useOpponents: () => ({ data: opponents }),
  useMatches: () => ({ data: matches }),
  useCreateMatch: () => createMatch,
  useUpdateMatch: () => ({ mutateAsync: vi.fn() }),
  useCreateOpponent: () => createOpponent,
}));

vi.mock("@/hooks/api/matchIssues", () => ({
  useAddMatchIssue: () => addIssue,
  useDeleteMatchIssue: () => deleteIssue,
}));

import { QuickActions } from "@/components/mobile/QuickActions";

beforeEach(() => {
  createTraining.mutateAsync.mockReset().mockImplementation(async (input) => ({ data: { ...input, id: "t-new" } }));
  createMatch.mutateAsync.mockReset().mockImplementation(async (input) => ({ data: { ...input, id: "m-new" } }));
  matches.length = 0;
  opponents.length = 0;
  createOpponent.mutateAsync.mockReset().mockImplementation(async (input) => ({ data: { ...input, id: "o-new" } }));
  addIssue.mutateAsync.mockReset().mockImplementation(async ({ input }) => ({ data: { id: `i-${input.tag}`, ...input } }));
  deleteIssue.mutateAsync.mockReset().mockResolvedValue({ data: null });
  connections.connectedPlayers = [{ id: "p1", firstName: "Alice", lastName: "Adams" }];
});
afterEach(cleanup);

// `hidden: true`: while the sheet is open Radix marks everything outside it
// aria-hidden, and the trigger is outside it. Its data-state is what we read.
const trigger = () => screen.getByRole("button", { name: "Quick actions", hidden: true });

/** The "Who" Select shows its pick in the trigger AND in a hidden native <select>; read the trigger. */
const whoPick = (sheet: HTMLElement) => within(sheet).getByRole("combobox", { name: "Who" });

async function openSheet() {
  const user = userEvent.setup();
  await user.click(trigger());
  const sheet = await screen.findByRole("dialog");
  return { user, sheet };
}

// ── Who sees what ───────────────────────────────────────────────────────────
describe("the list (tap one)", () => {
  it("offers a coach exactly one action: log a training", async () => {
    auth.role = "coach";
    render(<QuickActions />);
    const { sheet } = await openSheet();

    const items = within(sheet).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(within(sheet).getByRole("button", { name: /log a training/i })).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: /match score/i })).not.toBeInTheDocument();
  });

  it("offers a player four actions: check-in, score, string job, expense", async () => {
    auth.role = "player";
    render(<QuickActions />);
    const { sheet } = await openSheet();

    expect(within(sheet).getAllByRole("listitem")).toHaveLength(4);
    expect(within(sheet).getByRole("button", { name: /enter a match score/i })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: /log a string job/i })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: /add an expense/i })).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: /log a training/i })).not.toBeInTheDocument();
  });

  it("renders no trigger at all for an observer or an admin", () => {
    auth.role = "observer";
    const { unmount } = render(<QuickActions />);
    expect(screen.queryByRole("button", { name: "Quick actions" })).not.toBeInTheDocument();
    unmount();

    auth.role = "admin";
    render(<QuickActions />);
    expect(screen.queryByRole("button", { name: "Quick actions" })).not.toBeInTheDocument();
  });
});

// ── Coach: log a training ───────────────────────────────────────────────────
describe("coach → log a training (tap two)", () => {
  beforeEach(() => {
    auth.role = "coach";
  });

  it("pre-selects the only player, defaults to now / 60 min, and posts the existing training payload", async () => {
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /log a training/i }));

    // The one honest answer is already picked; the coach just confirms.
    await waitFor(() => expect(whoPick(sheet)).toHaveTextContent("Alice Adams"));
    const start = within(sheet).getByLabelText("Start") as HTMLInputElement;
    expect(start.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(within(sheet).getByRole("combobox", { name: "Duration" })).toHaveTextContent("60 min");

    await user.type(within(sheet).getByLabelText(/note/i), "Second serve");
    await user.click(within(sheet).getByRole("button", { name: "Log training" }));

    await waitFor(() => expect(createTraining.mutateAsync).toHaveBeenCalledTimes(1));
    const payload = createTraining.mutateAsync.mock.calls[0][0];
    expect(payload).toMatchObject({
      title: "Training with Alice Adams",
      trainingType: "individual",
      coachId: "u1",
      playerIds: ["p1"],
      coachNotes: "Second serve",
    });
    expect(payload).not.toHaveProperty("teamId");
    expect(new Date(payload.endDate).getTime() - new Date(payload.startDate).getTime()).toBe(60 * 60_000);

    // The coach is told what it changed, then closes the sheet.
    expect(await within(sheet).findByText("First session on file with Alice Adams.")).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(trigger()).toHaveAttribute("data-state", "closed"));
  });

  it("keeps the sheet and the input when the save fails, and says why inline", async () => {
    createTraining.mutateAsync.mockRejectedValue({ message: "Coach is not connected to this player" });
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /log a training/i }));
    await waitFor(() => expect(whoPick(sheet)).toHaveTextContent("Alice Adams"));

    await user.type(within(sheet).getByLabelText(/note/i), "Footwork");
    await user.click(within(sheet).getByRole("button", { name: "Log training" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Coach is not connected to this player");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(trigger()).toHaveAttribute("data-state", "open");
    expect((within(sheet).getByLabelText(/note/i) as HTMLTextAreaElement).value).toBe("Footwork");
  });

  it("says so, and offers no form, when the coach has nobody to log a training for", async () => {
    connections.connectedPlayers = [];
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /log a training/i }));

    expect(await within(sheet).findByText(/nobody to log a training for yet/i)).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "Log training" })).not.toBeInTheDocument();
  });
});

// ── Player: enter a match score ─────────────────────────────────────────────
describe("player → enter a match score (tap two)", () => {
  beforeEach(() => {
    auth.role = "player";
  });

  it("posts only the typed sets with the API's required defaults, then closes", async () => {
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /enter a match score/i }));

    await user.type(await within(sheet).findByLabelText("Set 1 — You"), "6");
    await user.type(within(sheet).getByLabelText("Set 1 — Opponent"), "4");
    await user.type(within(sheet).getByLabelText("Set 2 — You"), "7");
    await user.type(within(sheet).getByLabelText("Set 2 — Opponent"), "5");
    await user.click(within(sheet).getByRole("button", { name: "Save score" }));

    await waitFor(() => expect(createMatch.mutateAsync).toHaveBeenCalledTimes(1));
    const payload = createMatch.mutateAsync.mock.calls[0][0];
    expect(payload).toEqual({
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      surface: "hard",
      indoorOutdoor: "outdoor",
      format: "best_of_3",
      scoreSets: [
        { player: 6, opponent: 4 },
        { player: 7, opponent: 5 },
      ],
      result: "win", // two finished sets to none: the score says so
    });
    // Not recorded ⇒ not sent. Nothing is invented on the player's behalf.
    expect(payload).not.toHaveProperty("opponentId");
    expect(createOpponent.mutateAsync).not.toHaveBeenCalled();

    expect(await within(sheet).findByText(/First match on file/)).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(trigger()).toHaveAttribute("data-state", "closed"));
  });

  it("prefills the surface from the last match on file", async () => {
    matches.push({ id: "a", date: "2026-05-01", surface: "grass" }, { id: "b", date: "2026-06-01", surface: "clay" });
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /enter a match score/i }));
    await user.type(await within(sheet).findByLabelText("Set 1 — You"), "6");
    await user.type(within(sheet).getByLabelText("Set 1 — Opponent"), "4");
    await user.click(within(sheet).getByRole("button", { name: "Save score" }));
    await waitFor(() => expect(createMatch.mutateAsync).toHaveBeenCalled());
    expect(createMatch.mutateAsync.mock.calls[0][0].surface).toBe("clay");
  });

  async function openScore() {
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /enter a match score/i }));
    return { user, sheet };
  }
  const chip = (sheet: HTMLElement, name: string) => within(sheet).getByRole("button", { name });
  const save = async (user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement) => {
    await user.click(chip(sheet, "Save score"));
    await waitFor(() => expect(createMatch.mutateAsync).toHaveBeenCalled());
    return createMatch.mutateAsync.mock.calls.at(-1)![0];
  };

  it("takes the whole score from one tap plus digits, then opponent and save: three taps", async () => {
    opponents.push({ id: "o1", firstName: "Marta", lastName: "Ruiz", createdAt: "2026-01-01" });
    const { user, sheet } = await openScore();
    await user.click(within(sheet).getByLabelText("Set 1 — You"));
    await user.keyboard("6463"); // the cursor moves on after each digit
    await user.click(chip(sheet, "Marta Ruiz"));
    expect(await save(user, sheet)).toMatchObject({
      scoreSets: [{ player: 6, opponent: 4 }, { player: 6, opponent: 3 }],
      result: "win",
      opponentId: "o1",
    });
  });

  it("does not jump after a 1, which may become 10", async () => {
    const { user, sheet } = await openScore();
    await user.click(within(sheet).getByLabelText("Set 1 — You"));
    await user.keyboard("10");
    expect(within(sheet).getByLabelText("Set 1 — You")).toHaveValue(10);
  });

  it("opens a third set once two are split, and leaves the result to the player until it is filled", async () => {
    const { user, sheet } = await openScore();
    await user.click(within(sheet).getByLabelText("Set 1 — You"));
    await user.keyboard("6436");
    expect(within(sheet).getByLabelText("Set 3 — You")).toBeInTheDocument();
    expect(chip(sheet, "Win")).toHaveAttribute("aria-pressed", "false");
    expect(chip(sheet, "Loss")).toHaveAttribute("aria-pressed", "false");
    expect(await save(user, sheet)).not.toHaveProperty("result");
  });

  it("lets a tap overrule the score, and says what the score reads as", async () => {
    const { user, sheet } = await openScore();
    await user.click(within(sheet).getByLabelText("Set 1 — You"));
    await user.keyboard("6463");
    await user.click(chip(sheet, "Loss"));
    expect(within(sheet).getByText(/The score reads as a win/)).toBeInTheDocument();
    expect((await save(user, sheet)).result).toBe("loss");
  });

  it("creates a typed opponent, once, even when the match save has to be retried", async () => {
    createMatch.mutateAsync.mockRejectedValueOnce({ message: "Network down" });
    const { user, sheet } = await openScore();
    await user.type(within(sheet).getByLabelText("Set 1 — You"), "6");
    await user.type(within(sheet).getByLabelText("Set 1 — Opponent"), "4");
    await user.type(within(sheet).getByLabelText("Opponent"), "Lucia");
    await user.click(chip(sheet, "Save score"));
    await within(sheet).findByRole("alert");
    expect((await save(user, sheet)).opponentId).toBe("o-new");
    expect(createOpponent.mutateAsync.mock.calls).toEqual([[{ firstName: "Lucia", lastName: "" }]]);
  });

  it("reuses somebody already on file when their name is typed", async () => {
    opponents.push({ id: "o1", firstName: "Lucía", lastName: "Gómez", createdAt: "2026-01-01" });
    const { user, sheet } = await openScore();
    await user.type(within(sheet).getByLabelText("Set 1 — You"), "6");
    await user.type(within(sheet).getByLabelText("Set 1 — Opponent"), "4");
    await user.type(within(sheet).getByLabelText("Opponent"), "lucia gomez");
    expect((await save(user, sheet)).opponentId).toBe("o1");
    expect(createOpponent.mutateAsync).not.toHaveBeenCalled();
  });

  async function saved() {
    const view = await openScore();
    await view.user.type(within(view.sheet).getByLabelText("Set 1 — You"), "4");
    await view.user.type(within(view.sheet).getByLabelText("Set 1 — Opponent"), "6");
    await save(view.user, view.sheet);
    await within(view.sheet).findByText("What needs work?");
    return view;
  }

  it("offers tags only after the save, stops at three, and takes one back", async () => {
    const { user, sheet } = await saved();
    expect(addIssue.mutateAsync).not.toHaveBeenCalled();
    for (const tag of ["Serve", "Footwork", "Mental", "Tactics"]) await user.click(chip(sheet, tag));
    expect(addIssue.mutateAsync.mock.calls.map(([v]) => v)).toEqual(
      ["serve", "footwork", "mental"].map((tag) => ({ matchId: "m-new", input: { tag } })),
    );
    expect(chip(sheet, "Tactics")).toHaveAttribute("aria-pressed", "false");

    await user.click(chip(sheet, "Serve"));
    expect(deleteIssue.mutateAsync).toHaveBeenCalledWith({ id: "i-serve", matchId: "m-new" });
    await user.click(chip(sheet, "Tactics"));
    expect(chip(sheet, "Tactics")).toHaveAttribute("aria-pressed", "true");
  });

  it("unpicks a tag that was not saved, and says the match is safe", async () => {
    addIssue.mutateAsync.mockRejectedValue(new Error("x"));
    const { user, sheet } = await saved();
    await user.click(chip(sheet, "Serve"));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("The match itself is saved.");
    expect(chip(sheet, "Serve")).toHaveAttribute("aria-pressed", "false");
  });

  it("refuses an empty score without calling the API", async () => {
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /enter a match score/i }));
    await user.click(await within(sheet).findByRole("button", { name: "Save score" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Add at least one set score.");
    expect(createMatch.mutateAsync).not.toHaveBeenCalled();
    expect(trigger()).toHaveAttribute("data-state", "open");
  });

  it("keeps the score on screen when the save fails", async () => {
    createMatch.mutateAsync.mockRejectedValue({ message: "Network down" });
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /enter a match score/i }));

    await user.type(await within(sheet).findByLabelText("Set 1 — You"), "6");
    await user.type(within(sheet).getByLabelText("Set 1 — Opponent"), "3");
    await user.click(within(sheet).getByRole("button", { name: "Save score" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Network down");
    expect(trigger()).toHaveAttribute("data-state", "open");
    expect((within(sheet).getByLabelText("Set 1 — You") as HTMLInputElement).value).toBe("6");
    expect((within(sheet).getByLabelText("Set 1 — Opponent") as HTMLInputElement).value).toBe("3");
  });
});

// ── Navigation inside the sheet ─────────────────────────────────────────────
describe("the sheet itself", () => {
  it("has a Back control from a form to the list", async () => {
    auth.role = "coach";
    render(<QuickActions />);
    const { user, sheet } = await openSheet();
    await user.click(within(sheet).getByRole("button", { name: /log a training/i }));
    await waitFor(() => expect(whoPick(sheet)).toHaveTextContent("Alice Adams"));

    await user.click(within(sheet).getByRole("button", { name: "Back" }));
    expect(within(sheet).getByRole("button", { name: /log a training/i })).toBeInTheDocument();
  });
});
