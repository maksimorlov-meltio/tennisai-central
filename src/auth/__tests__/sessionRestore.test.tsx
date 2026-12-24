// Only the server saying the session is invalid signs anyone out. A rate limit,
// a server error or a dead connection keeps it, says so calmly and retries.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import en from "@/locales/en.json";
import { ApiError } from "@/api/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { RouteGuard, GuestGuard } from "@/auth/RouteGuard";

const getMe = vi.fn();
const serverLogout = vi.fn(async () => ({ data: null }));
vi.mock("@/api/endpoints/auth", () => ({
  authApi: { getMe: () => getMe(), logout: () => serverLogout() },
}));

const R = en.accountStatus.restore;
const me = { data: { id: "u1", role: "player", firstName: "A" } };

async function renderAt(path = "/private") {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/private" element={<RouteGuard><p>private page</p></RouteGuard>} />
          <Route path="/login" element={<GuestGuard><p>login page</p></GuestGuard>} />
          <Route path="/dashboard" element={<p>dashboard</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  await act(async () => {});
}

const wait = (seconds: number) => act(async () => void (await vi.advanceTimersByTimeAsync(seconds * 1000)));

beforeEach(() => {
  vi.useFakeTimers();
  getMe.mockReset();
  localStorage.setItem("tennisai_token", "stored-token");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe("restoring a stored session", () => {
  it.each([
    ["a rate limit", new ApiError(429, "Too many"), R.busy],
    ["a server error", new ApiError(500, "boom"), R.server],
    ["a proxy outage", new ApiError(503, "down"), R.server],
    ["no network", new TypeError("Failed to fetch"), R.offline],
  ])("keeps the session through %s and recovers on its own", async (_label, failure, sentence) => {
    getMe.mockRejectedValueOnce(failure).mockResolvedValue(me);
    await renderAt();

    expect(screen.getByRole("status")).toHaveTextContent(sentence);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("login page")).toBeNull();
    expect(localStorage.getItem("tennisai_token")).toBe("stored-token");

    await wait(2);
    expect(screen.getByText("private page")).toBeInTheDocument();
  });

  it("signs out on 401", async () => {
    getMe.mockRejectedValue(new ApiError(401, "Not authenticated"));
    await renderAt();
    expect(screen.getByText("login page")).toBeInTheDocument();
    expect(localStorage.getItem("tennisai_token")).toBeNull();
  });

  it("backs off between failures instead of hammering the server", async () => {
    getMe.mockRejectedValue(new ApiError(429, "Too many"));
    await renderAt();
    await wait(2);
    expect(getMe).toHaveBeenCalledTimes(2);
    await wait(4);
    expect(getMe).toHaveBeenCalledTimes(2);
    await wait(1);
    expect(getMe).toHaveBeenCalledTimes(3);
  });

  it("retries at once when the network comes back", async () => {
    getMe.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValue(me);
    await renderAt();
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(screen.getByText("private page")).toBeInTheDocument();
  });

  it("offers a way out, on the login address too, and a signed-out session stays out", async () => {
    getMe.mockRejectedValue(new ApiError(500, "boom"));
    await renderAt("/login");
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: R.signOut })));
    expect(screen.getByText("login page")).toBeInTheDocument();
    expect(localStorage.getItem("tennisai_token")).toBeNull();
    await wait(120);
    expect(getMe).toHaveBeenCalledTimes(1);
  });
});

describe("signing out on a shared device", () => {
  it("forgets everything fetched and drafted, at once, even if the server never answers", async () => {
    getMe.mockResolvedValue(me);
    serverLogout.mockReturnValueOnce(new Promise(() => {}));
    localStorage.setItem("tennisai:draft:match-form:create", "a match note");
    localStorage.setItem("unrelated", "kept");
    const client = new QueryClient();
    client.setQueryData(["trainings"], [{ notes: "the last person's" }]);
    const Probe = () => {
      const { isAuthenticated, logout } = useAuth();
      return <button onClick={() => void logout()}>{isAuthenticated ? "in" : "signed out"}</button>;
    };
    render(<QueryClientProvider client={client}><AuthProvider><Probe /></AuthProvider></QueryClientProvider>);
    await act(async () => {});
    expect(screen.getByText("in")).toBeInTheDocument();

    await act(async () => void fireEvent.click(screen.getByText("in")));

    expect(screen.getByText("signed out")).toBeInTheDocument();
    expect(client.getQueryData(["trainings"])).toBeUndefined();
    expect(localStorage.getItem("tennisai_token")).toBeNull();
    expect(localStorage.getItem("tennisai:draft:match-form:create")).toBeNull();
    expect(localStorage.getItem("unrelated")).toBe("kept");
  });
});
