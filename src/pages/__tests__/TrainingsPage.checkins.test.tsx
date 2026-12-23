// ============================================================================
// Check-ins on the Trainings page: a coach reads each player's under their
// name; a player reads only their own, even from a response holding more.
// ============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom";
import en from "@/locales/en.json";
import type { TrainingSession, UserRole } from "@/types";

let viewer: { id: string; role: UserRole };
let rows: TrainingSession[];
const inert = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, isError: false, error: null, reset: vi.fn() };

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: viewer }) }));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => ({
    connectedPlayers: [
      { id: "p1", playerPublicId: "A", firstName: "Sam", lastName: "One", connectedSince: "2026-01-01" },
      { id: "p2", playerPublicId: "B", firstName: "Ana", lastName: "Two", connectedSince: "2026-01-01" },
    ],
    activeRelationships: [],
  }),
}));
vi.mock("@/hooks/api/queries", () => ({
  useTrainings: () => ({ data: rows, isLoading: false, error: null, refetch: vi.fn() }),
  useTeams: () => ({ data: [] }),
  useCreateTraining: () => inert,
  useUpdateTraining: () => inert,
  useDeleteTraining: () => inert,
  useDuplicateTraining: () => inert,
  useAnalyzeTraining: () => inert,
  useSaveTrainingFeedback: () => inert,
}));
vi.mock("@/hooks/api/useTrainingAttendance", () => ({ useMarkAttendance: () => inert }));
vi.mock("@/components/training/TrainingAdvicePanel", () => ({ TrainingAdvicePanel: () => null }));
vi.mock("@/components/PlayerDetailDrawer", () => ({ PlayerDetailDrawer: () => null }));

import TrainingsPage from "@/pages/TrainingsPage";

// The check-in dialog has a slider, which measures itself.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const hourAgo = () => new Date(Date.now() - 3_600_000).toISOString();

beforeEach(() => {
  rows = [
    {
      id: "g", title: "Squad serve", trainingType: "team", coachId: "c1", playerIds: ["p1", "p2"],
      startDate: hourAgo(), endDate: hourAgo(), createdAt: hourAgo(),
      sessionCheckIns: [
        { feeling: "good", energyLevel: 4, tags: [], note: "SAM-NOTE", submittedBy: "p1" },
        { feeling: "bad", energyLevel: 2, tags: [], note: "ANA-NOTE", submittedBy: "p2" },
      ],
    },
  ];
});
afterEach(cleanup);

async function openSession() {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/trainings?filter=past"]}>
      <TrainingsPage />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole("heading", { name: "Squad serve" }));
  return { user, drawer: await screen.findByRole("dialog") };
}

describe("check-ins on the Trainings page", () => {
  it("shows the coach every player's, named", async () => {
    viewer = { id: "c1", role: "coach" };
    const { drawer } = await openSession();
    const cards = within(drawer).getAllByTestId("session-check-in");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("Sam One");
    expect(cards[0]).toHaveTextContent("SAM-NOTE");
    expect(cards[1]).toHaveTextContent("Ana Two");
    expect(cards[1]).toHaveTextContent("ANA-NOTE");
  });

  it("shows a player their own and nobody else's", async () => {
    viewer = { id: "p1", role: "player" };
    const { user, drawer } = await openSession();
    expect(within(drawer).getAllByTestId("session-check-in")).toHaveLength(1);
    expect(drawer).toHaveTextContent("SAM-NOTE");
    expect(document.body).not.toHaveTextContent("ANA-NOTE");
    await user.click(within(drawer).getByRole("button", { name: en.training.detail.editFeedback }));
    expect(await screen.findByDisplayValue("SAM-NOTE")).toBeInTheDocument();
  });

  it("still asks a player who has not answered, when a team-mate has", async () => {
    viewer = { id: "p1", role: "player" };
    rows[0].sessionCheckIns = rows[0].sessionCheckIns!.slice(1);
    const { drawer } = await openSession();
    expect(within(drawer).queryByTestId("session-check-in")).not.toBeInTheDocument();
    expect(within(drawer).getByRole("button", { name: en.training.detail.leaveFeedback })).toBeInTheDocument();
  });
});
