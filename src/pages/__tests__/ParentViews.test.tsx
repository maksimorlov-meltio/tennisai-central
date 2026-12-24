// The parent's pages: what shows, for which child, and what an honest empty or
// failed state says.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/lib/i18n";
import en from "@/locales/en.json";
import ChildPage from "@/pages/ChildPage";

const getChildren = vi.fn();
const getChildTrainings = vi.fn();
vi.mock("@/api/endpoints/parent", () => ({
  parentApi: {
    getChildren: () => getChildren(),
    getChildTrainings: (id: string) => getChildTrainings(id),
  },
}));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "parent", role: "observer" } }) }));
vi.mock("@/store/ConnectionStore", () => ({ useConnections: () => ({ connectedPlayers: [] }) }));

const none = { data: [], isLoading: false, error: null, refetch: vi.fn() };
vi.mock("@/hooks/api/queries", () => ({
  useCalendarEvents: () => none,
  usePlayerTournaments: () => none,
}));
const useMatches = vi.fn((_id: string) => none as unknown);
vi.mock("@/hooks/api/matches", () => ({ useMatches: (id: string) => useMatches(id) }));

const child = (id: string, firstName: string) => ({ id, publicId: `TAI-${id}`, firstName, lastName: "Test" });

function renderAt(url: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[url]}>
          <ChildPage />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.setItem("tennisai_locale", "en");
  getChildren.mockResolvedValue({ data: [child("c1", "Ana"), child("c2", "Ben")] });
  getChildTrainings.mockResolvedValue({ data: [] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("My child", () => {
  it("shows the child named in the URL, with honest empty states", async () => {
    renderAt("/child?child=c2");
    expect(await screen.findByRole("heading", { level: 1, name: "Ben Test" })).toBeInTheDocument();
    expect(await screen.findByText(en.parent.trainings.noUpcoming)).toBeInTheDocument();
    expect(screen.getByText(en.parent.week.empty)).toBeInTheDocument();
    expect(screen.getByText(en.parent.matches.empty)).toBeInTheDocument();
    expect(screen.getByText(en.parent.tournaments.empty)).toBeInTheDocument();
    expect(getChildTrainings).toHaveBeenCalledWith("c2");
    expect(useMatches).toHaveBeenLastCalledWith("c2");
  });

  it("switches between two children", async () => {
    renderAt("/child");
    await screen.findByRole("heading", { level: 1, name: "Ana Test" });
    fireEvent.click(screen.getByRole("button", { name: "Ben Test" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Ben Test" })).toBeInTheDocument();
    expect(getChildTrainings).toHaveBeenLastCalledWith("c2");
  });

  it("never asks about an id that is not one of theirs", async () => {
    renderAt("/child?child=someone-else");
    await screen.findByRole("heading", { level: 1, name: "Ana Test" });
    expect(getChildTrainings).not.toHaveBeenCalledWith("someone-else");
  });

  it("lists a training with the child's attendance", async () => {
    getChildTrainings.mockResolvedValue({
      data: [{ id: "t1", title: "Squad session", trainingType: "team", status: "scheduled", startDate: "2020-01-06T10:00:00Z", endDate: "2020-01-06T11:00:00Z", isGroup: true, attendance: "late" }],
    });
    renderAt("/child");
    expect(await screen.findByText("Squad session")).toBeInTheDocument();
    expect(screen.getByText(en.parent.trainings.attendance.late)).toBeInTheDocument();
  });

  it("says when trainings failed to load", async () => {
    getChildTrainings.mockRejectedValue(new Error("down"));
    renderAt("/child");
    expect(await screen.findByText(en.parent.trainings.error)).toBeInTheDocument();
  });

  it("explains how to link when there is no child", async () => {
    getChildren.mockResolvedValue({ data: [] });
    renderAt("/child");
    expect(await screen.findByText(en.parent.none.title)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: en.parent.none.action })).toHaveAttribute("href", "/connections");
  });
});
