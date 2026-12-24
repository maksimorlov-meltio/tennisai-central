// Connections shows your own ID, and copying it works.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import type { UserRole } from "@/types";

let user: { id: string; role: UserRole; publicId?: string };
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user }) }));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => ({ requests: [], sendRequest: vi.fn(), updateStatus: vi.fn(), revokeRelationship: vi.fn() }),
}));
vi.mock("@/components/connections/NewConnectionDialog", () => ({ NewConnectionDialog: () => null }));

import ConnectionsPage from "@/pages/ConnectionsPage";

afterEach(cleanup);

describe("your ID on Connections", () => {
  it("shows it with what it is for, and copies it", async () => {
    user = { id: "p1", role: "player", publicId: "TAI-P-7K2M9" };
    const actor = userEvent.setup();
    render(<ConnectionsPage />);
    expect(screen.getByText("TAI-P-7K2M9")).toBeInTheDocument();
    expect(screen.getByText(/Give this to your coach or parent/)).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Copy ID" }));
    expect(await navigator.clipboard.readText()).toBe("TAI-P-7K2M9");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("shows no empty card for an account without one", () => {
    user = { id: "p1", role: "player" };
    render(<ConnectionsPage />);
    expect(screen.queryByText("Your ID")).not.toBeInTheDocument();
  });
});
