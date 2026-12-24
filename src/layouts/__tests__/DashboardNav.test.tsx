// The shell as it is used: bottom bar, More, section links, badges.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import "@testing-library/jest-dom";
import type { UserRole } from "@/types";

let role: UserRole;
vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u", role, firstName: "Sam", lastName: "One", email: "s@example.test", onboardingCompletedAt: "2026-01-01" },
    logout: vi.fn(),
  }),
}));
vi.mock("@/hooks/api/queries", () => ({
  useNotifications: () => ({ data: [{ id: "n", read: false }, { id: "m", read: true }] }),
  useTrainings: () => ({ data: [{ id: "t", endDate: "2020-01-01T00:00:00Z" }] }),
}));
vi.mock("@/components/onboarding/OnboardingDialog", () => ({ OnboardingDialog: () => null }));
vi.mock("@/components/search/CommandPalette", () => ({ CommandPalette: () => null }));
vi.mock("@/components/PlayerAvatar", () => ({ PlayerAvatar: () => null }));
vi.mock("@/components/ThemeToggle", () => ({ ThemeToggle: () => null }));

import { DashboardLayout } from "@/layouts/DashboardLayout";

afterEach(cleanup);

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}
function show(as: UserRole, at: string) {
  role = as;
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="*" element={<Where />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), bar: screen.getByTestId("bottom-nav") };
}

describe("the dashboard shell", () => {
  it("marks the current tab and keeps both badges", () => {
    const { bar } = show("coach", "/trainings");
    expect(within(bar).getByRole("link", { name: /Training/ })).toHaveAttribute("aria-current", "page");
    expect(within(bar).getByLabelText("1 session needs review")).toBeInTheDocument();
    expect(screen.getAllByLabelText("1 unread notification").length).toBeGreaterThan(0);
  });

  it("opens More, goes where tapped and closes", async () => {
    const { user, bar } = show("player", "/dashboard/player");
    await user.click(within(bar).getByRole("button", { name: "More" }));
    const sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("link", { name: "Finance" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/finance");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("links the training pages to each other", async () => {
    const { user } = show("player", "/trainings");
    const strip = screen.getByRole("navigation", { name: "Related pages" });
    await user.click(within(strip).getByRole("link", { name: "Training plans" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/training-plans");
  });

  it("offers quick actions on any page to a player, and not to a parent", async () => {
    const { user, bar } = show("player", "/finance");
    await user.click(within(bar).getByRole("button", { name: /quick actions/i }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Enter a match score");
    cleanup();
    expect(within(show("observer", "/calendar").bar).queryByRole("button", { name: /quick actions/i })).toBeNull();
  });
});
