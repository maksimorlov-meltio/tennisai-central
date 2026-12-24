// A player with two coaches can ask either of them.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import en from "@/locales/en.json";
import TrainingRequestsPage from "@/pages/TrainingRequestsPage";

const rel = (id: string, name: string) => ({
  id, fromUserId: id, fromUserRole: "coach", fromUserName: name, toUserId: "p1", toUserRole: "player", toUserName: "Me",
});
let relationships = [rel("c1", "Coach One"), rel("c2", "Coach Two")];

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "p1", role: "player" } }) }));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => ({ activeRelationships: relationships, connectedPlayers: [] }),
}));
const idle = { mutate: vi.fn(), isPending: false };
vi.mock("@/hooks/api/queries", () => ({
  useTrainingRequests: () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() }),
  useCreateTrainingRequest: () => idle,
  useApproveTrainingRequest: () => idle,
  useRejectTrainingRequest: () => idle,
  useRescheduleTrainingRequest: () => idle,
  useCancelTrainingRequest: () => idle,
}));

const open = () => {
  render(<MemoryRouter><TrainingRequestsPage /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: en.requests.request }));
};

afterEach(() => {
  cleanup();
  relationships = [rel("c1", "Coach One"), rel("c2", "Coach Two")];
});

describe("choosing a coach for a training request", () => {
  it("offers the choice when there are two", () => {
    open();
    expect(screen.getByLabelText(en.accountStatus.requests.coach)).toHaveTextContent("Coach One");
  });

  it("asks nothing extra with one", () => {
    relationships = [rel("c2", "Coach Two")];
    open();
    expect(screen.queryByLabelText(en.accountStatus.requests.coach)).toBeNull();
    expect(screen.getByText(/Coach Two/)).toBeInTheDocument();
  });
});
