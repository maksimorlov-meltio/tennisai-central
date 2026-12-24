// The Trainings page opens on what matters, and an address that asks for a tab gets it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom";
import type { TrainingSession } from "@/types";

let rows: TrainingSession[];
const inert = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, isError: false, error: null, reset: vi.fn() };

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "c1", role: "coach" } }) }));
vi.mock("@/store/ConnectionStore", () => ({ useConnections: () => ({ connectedPlayers: [], activeRelationships: [] }) }));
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
vi.mock("@/components/PlayerDetailDrawer", () => ({ PlayerDetailDrawer: () => null }));

import TrainingsPage from "@/pages/TrainingsPage";

const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const row = (id: string, days: number): TrainingSession => ({
  id, title: id, trainingType: "individual", coachId: "c1", playerIds: [],
  startDate: at(days), endDate: at(days), createdAt: at(days),
});

beforeEach(() => {
  rows = [row("Older", -9), row("Newer", -1), row("Next week", 7)];
});
afterEach(cleanup);

const show = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TrainingsPage />
    </MemoryRouter>,
  );
const selected = () => screen.getByRole("tab", { selected: true }).textContent;

describe("the Trainings page's first tab", () => {
  it("is Past, newest first, while a session waits for review", () => {
    show("/trainings");
    expect(selected()).toBe("Past");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Newer", "Older"]);
  });

  it("is what the address asks for", () => {
    show("/trainings?filter=upcoming");
    expect(selected()).toBe("Upcoming");
    expect(screen.getByRole("heading", { name: "Next week" })).toBeInTheDocument();
  });

  it("is Upcoming when nothing waits", () => {
    rows = [row("Next week", 7)];
    show("/trainings");
    expect(selected()).toBe("Upcoming");
  });
});
