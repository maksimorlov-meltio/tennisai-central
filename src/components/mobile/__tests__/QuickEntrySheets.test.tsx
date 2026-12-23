// ============================================================================
// Quick expense and quick string job: saving with only the minimum, what is
// prefilled, and what happens when something fails. Data hooks are mocked at
// the module boundary; the payloads asserted are what the endpoints receive.
// ============================================================================
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { format } from "date-fns";
import { installVaulJsdomShims } from "@/test/vaulJsdom";

beforeAll(installVaulJsdomShims);

const today = format(new Date(), "yyyy-MM-dd");

type Row = Record<string, unknown>;
const data: { equipment: Row[]; setups: Row[]; entries: Row[]; tournaments: Row[] } = {
  equipment: [],
  setups: [],
  entries: [],
  tournaments: [],
};
const failing = { setups: false };
const createEntry = { mutateAsync: vi.fn(), isPending: false };
const createSetup = { mutateAsync: vi.fn(), isPending: false };
const updateSetup = { mutateAsync: vi.fn(), isPending: false };

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "p1", firstName: "Test", lastName: "Player", role: "player" } }),
}));
vi.mock("@/store/ConnectionStore", () => ({ useConnections: () => ({ connectedPlayers: [] }) }));
vi.mock("@/hooks/api/matches", () => ({
  useMatches: () => ({ data: [] }),
  useOpponents: () => ({ data: [] }),
  useCreateMatch: () => ({}),
  useCreateOpponent: () => ({}),
}));
vi.mock("@/hooks/api/queries", () => ({
  useEquipment: () => ({ data: data.equipment, refetch: vi.fn() }),
  useStringSetups: () => ({ data: data.setups, error: failing.setups ? new Error("x") : null, refetch: vi.fn() }),
  useFinanceEntries: () => ({ data: data.entries }),
  useFinanceSummary: () => ({ data: { currency: "EUR", budget: null } }),
  usePlayerTournaments: () => ({ data: data.tournaments }),
  useTrainings: () => ({ data: [] }),
  useTeams: () => ({ data: [] }),
  useCreateTraining: () => ({}),
  useCreateFinanceEntry: () => createEntry,
  useCreateStringSetup: () => createSetup,
  useUpdateStringSetup: () => updateSetup,
}));

import { QuickActions } from "@/components/mobile/QuickActions";

const racket = { id: "r1", playerId: "p1", category: "racket", name: "Pure Aero" };
const lastJob = {
  id: "s1",
  playerId: "p1",
  racketItemId: "r1",
  mainsCustomName: "RPM Blast",
  tensionMainsKg: 23,
  strungAt: "2026-01-10T00:00:00.000Z",
};
const tournament = {
  id: "pt1",
  tournamentId: "tn1",
  status: "registered",
  tournament: { name: "Winter Cup", startDate: today, endDate: today },
};

beforeEach(() => {
  window.localStorage.clear();
  data.equipment = [];
  data.setups = [];
  data.entries = [];
  data.tournaments = [];
  failing.setups = false;
  createEntry.mutateAsync.mockReset().mockImplementation(async ({ data: d }) => ({ data: { ...d, id: "e-new" } }));
  createSetup.mutateAsync.mockReset().mockImplementation(async ({ data: d }) => ({ data: { ...d, id: "s-new" } }));
  updateSetup.mutateAsync.mockReset().mockResolvedValue({ data: {} });
});
afterEach(cleanup);

async function open(action: RegExp) {
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter>
      <QuickActions />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole("button", { name: "Quick actions", hidden: true }));
  const sheet = await screen.findByRole("dialog");
  await user.click(within(sheet).getByRole("button", { name: action }));
  return { user, sheet, view };
}

describe("quick expense", () => {
  it("saves with an amount and a category; date, currency and description are filled in", async () => {
    const { user, sheet } = await open(/add an expense/i);
    expect(within(sheet).getByText("Your coach can see this expense.")).toBeInTheDocument();

    await user.type(within(sheet).getByLabelText("Amount"), "12,50");
    await user.click(within(sheet).getByRole("button", { name: "Food" }));
    await user.click(within(sheet).getByRole("button", { name: "Save expense" }));

    await waitFor(() => expect(createEntry.mutateAsync).toHaveBeenCalledTimes(1));
    expect(createEntry.mutateAsync.mock.calls[0][0]).toEqual({
      playerId: "p1",
      data: { kind: "expense", category: "food", description: "Food", amount: 12.5, currency: "EUR", date: today },
    });
    expect(await within(sheet).findByText("First expense on file. The next one starts a monthly total.")).toBeInTheDocument();
  });

  it("links the tournament being played today and reuses the last currency", async () => {
    data.tournaments = [tournament];
    data.entries = [{ id: "old", kind: "expense", category: "food", amount: 5, currency: "GBP", date: "2026-01-01" }];
    const { user, sheet } = await open(/add an expense/i);
    expect(within(sheet).getByRole("button", { name: "Winter Cup" })).toHaveAttribute("aria-pressed", "true");

    await user.type(within(sheet).getByLabelText("Amount"), "30");
    await user.click(within(sheet).getByRole("button", { name: "Travel" }));
    await user.click(within(sheet).getByRole("button", { name: "Save expense" }));

    await waitFor(() => expect(createEntry.mutateAsync).toHaveBeenCalled());
    expect(createEntry.mutateAsync.mock.calls[0][0].data).toMatchObject({ tournamentId: "tn1", currency: "GBP" });
  });

  it("keeps the input and says why when the save fails", async () => {
    createEntry.mutateAsync.mockRejectedValue({ message: "Network down" });
    const { user, sheet } = await open(/add an expense/i);
    await user.type(within(sheet).getByLabelText("Amount"), "8");
    await user.click(within(sheet).getByRole("button", { name: "Food" }));
    await user.click(within(sheet).getByRole("button", { name: "Save expense" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Network down");
    expect(within(sheet).getByLabelText("Amount")).toHaveValue("8");
  });

  it("refuses a save without a category", async () => {
    const { user, sheet } = await open(/add an expense/i);
    await user.type(within(sheet).getByLabelText("Amount"), "8");
    await user.click(within(sheet).getByRole("button", { name: "Save expense" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Pick what it was for.");
    expect(createEntry.mutateAsync).not.toHaveBeenCalled();
  });

  it("brings back a half-typed entry and says so", async () => {
    const first = await open(/add an expense/i);
    await first.user.type(within(first.sheet).getByLabelText("Amount"), "42");
    await new Promise((r) => setTimeout(r, 500)); // past the draft's write delay
    first.view.unmount();

    const { sheet } = await open(/add an expense/i);
    expect(within(sheet).getByLabelText("Amount")).toHaveValue("42");
    expect(within(sheet).getByText(/It is not saved yet/)).toBeInTheDocument();
  });
});

describe("quick string job", () => {
  it("repeats the last job with one tap and takes the old set out", async () => {
    data.equipment = [racket];
    data.setups = [lastJob];
    const { user, sheet } = await open(/log a string job/i);
    expect(within(sheet).getByText("Your coach can see your string jobs.")).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Pure Aero" })).toHaveAttribute("aria-pressed", "true");
    expect(within(sheet).getByRole("button", { name: "Same as last: RPM Blast" })).toHaveAttribute("aria-pressed", "true");
    expect(within(sheet).getByLabelText("Tension (kg)")).toHaveValue("23");

    await user.click(within(sheet).getByRole("button", { name: "Save string job" }));

    await waitFor(() => expect(createSetup.mutateAsync).toHaveBeenCalledTimes(1));
    expect(createSetup.mutateAsync.mock.calls[0][0].data).toEqual({
      racketItemId: "r1",
      tensionMainsKg: 23,
      mainsCustomName: "RPM Blast",
      strungAt: today,
    });
    await waitFor(() =>
      expect(updateSetup.mutateAsync).toHaveBeenCalledWith({
        id: "s1",
        playerId: "p1",
        data: { retiredAt: today, retiredReason: "switched" },
      }),
    );
    await user.click(await within(sheet).findByRole("button", { name: "It broke" }));
    expect(updateSetup.mutateAsync).toHaveBeenLastCalledWith({ id: "s1", playerId: "p1", data: { retiredReason: "broke" } });
  });

  it("steps the tension and draws the usual metres from a reel", async () => {
    data.equipment = [
      racket,
      { id: "reel", playerId: "p1", category: "string", name: "Alu Power", stringForm: "reel", stringLengthM: 200, stringRemainingM: 100 },
    ];
    data.setups = [{ ...lastJob, mainsCustomName: "Alu Power", mainsItemId: "reel", mainsLengthM: 11 }];
    const { user, sheet } = await open(/log a string job/i);
    await user.click(within(sheet).getByRole("button", { name: "Tension (kg): 0.5 kg higher" }));
    await user.click(within(sheet).getByRole("button", { name: "Save string job" }));

    await waitFor(() => expect(createSetup.mutateAsync).toHaveBeenCalled());
    expect(createSetup.mutateAsync.mock.calls[0][0].data).toMatchObject({
      tensionMainsKg: 23.5,
      mainsItemId: "reel",
      mainsLengthM: 11,
    });
  });

  it("does not ask for a second save when only retiring the old set fails", async () => {
    data.equipment = [racket];
    data.setups = [lastJob];
    updateSetup.mutateAsync.mockRejectedValue(new Error("x"));
    const { user, sheet } = await open(/log a string job/i);
    await user.click(within(sheet).getByRole("button", { name: "Save string job" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Do not save this job again.");
    expect(createSetup.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("keeps the sheet and says why when the save fails", async () => {
    data.equipment = [racket];
    data.setups = [lastJob];
    createSetup.mutateAsync.mockRejectedValue({ message: "Network down" });
    const { user, sheet } = await open(/log a string job/i);
    await user.click(within(sheet).getByRole("button", { name: "Save string job" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Network down");
    expect(updateSetup.mutateAsync).not.toHaveBeenCalled();
  });

  it("offers no form when the string history cannot be loaded", async () => {
    data.equipment = [racket];
    failing.setups = true;
    const { sheet } = await open(/log a string job/i);
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Could not load your rackets and string history.");
    expect(within(sheet).queryByRole("button", { name: "Save string job" })).not.toBeInTheDocument();
  });

  it("says a racket is needed first", async () => {
    const { sheet } = await open(/log a string job/i);
    expect(within(sheet).getByRole("link", { name: "Add a racket" })).toHaveAttribute("href", "/equipment");
  });
});
