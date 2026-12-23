// A coach assigned a player by an academy has no connection with them, so the
// player list has to come from the assignment as well as from connections.
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

let role = "coach";
const assigned = vi.fn(async () => ({
  data: [{ id: "p9", playerPublicId: "TAI-P-009", firstName: "Sam", lastName: "Nine", connectedSince: "2026-01-01" }],
}));

vi.mock("@/auth/AuthContext", () => {
  const users: Record<string, unknown> = {};
  return { useAuth: () => ({ user: (users[role] ??= { id: `u-${role}`, role }) }) };
});
vi.mock("@/api/endpoints/connections", () => ({
  isMockMode: () => false,
  connectionsApi: { list: async () => ({ data: [] }) },
}));
vi.mock("@/api/endpoints/academies", () => ({ academiesApi: { assignedPlayers: () => assigned() } }));

import { ConnectionProvider, useConnections } from "@/store/ConnectionStore";

function Names() {
  const { connectedPlayers } = useConnections();
  return <p data-testid="names">{connectedPlayers.map((p) => p.firstName).join(",")}</p>;
}
const show = () => render(<ConnectionProvider><Names /></ConnectionProvider>);

describe("assigned players", () => {
  it("appear in a coach's player list without a connection", async () => {
    role = "coach";
    show();
    await waitFor(() => expect(screen.getByTestId("names")).toHaveTextContent("Sam"));
  });

  it("are not asked for by anyone else", () => {
    role = "player";
    assigned.mockClear();
    show();
    expect(assigned).not.toHaveBeenCalled();
  });
});
