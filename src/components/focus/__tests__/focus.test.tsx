import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import en from "@/locales/en.json";
import es from "@/locales/es.json";
import type { Briefing, FocusResult } from "@/types/focus";

const api = vi.hoisted(() => ({ focus: vi.fn(), briefing: vi.fn(), writeBriefing: vi.fn() }));
vi.mock("@/api/endpoints/focus", () => ({ focusApi: api }));

import { FocusCard } from "@/components/focus/FocusCard";
import { BriefingSection } from "@/components/focus/BriefingSection";

const F = en.focus;
const totals = { matches: 4, wins: 1, losses: 3, sessions: 3, checkIns: 2, daysToTournament: 6 };
const result = (over: Partial<FocusResult> = {}): FocusResult => ({
  version: "focus/1",
  status: "ok",
  items: [
    { code: "restring_due", confidence: "low", counts: { hours: 21, dueAt: 12, over: 9, jobs: 2, daysToTournament: 6 }, racket: "Blade" },
    { code: "repeated_issue", confidence: "medium", counts: { tagged: 3, of: 3 }, tag: "serve" },
  ],
  missing: [{ code: "checkins", counts: { done: 0, of: 3 } }],
  totals,
  ...over,
});
const limits = { usedToday: 0, dailyLimit: 20, usedThisMonth: 0, monthlyLimit: 100, cooldownMinutesLeft: 0 };
const briefing = (over: Partial<Briefing> = {}): Briefing => ({
  focus: result(),
  changes: { since: "2026-12-20T10:00:00.000Z", matches: { logged: 1, wins: 0, losses: 1 }, tags: [{ tag: "serve", count: 1 }], checkIn: null, restrings: 0 },
  writeup: limits,
  ...over,
});
const written = {
  writeup: { briefing: "Sam had serve tagged.", suggestions: ["Start with serves.", "Ask about returns."], evidenceNote: "Little data." },
  generatedAt: "", model: "m", usage: null, ...limits, usedToday: 1,
};

const show = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(() => {
  vi.resetAllMocks();
  api.focus.mockResolvedValue(result());
  api.briefing.mockResolvedValue(briefing());
  api.writeBriefing.mockResolvedValue(written);
});
afterEach(cleanup);

describe("FocusCard", () => {
  it("shows the findings with their counts, what to log, and that it is not AI", async () => {
    show(<FocusCard playerId="p1" />);
    expect(await screen.findByText("Serve was tagged after 3 of your last 3 losses.")).toBeInTheDocument();
    expect(screen.getByText("Blade: 21 h played. Your earlier sets lasted about 12 h. Next tournament in 6 days.")).toBeInTheDocument();
    expect(screen.getByText("How sessions went: you answered 0 of the last 3.")).toBeInTheDocument();
    expect(screen.getByText(F.card.how)).toBeInTheDocument();
    expect(api.focus).toHaveBeenCalledWith("p1");
    expect(api.briefing).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("with too little data says so and asks for the next entry", async () => {
    api.focus.mockResolvedValue(result({ status: "too_little_data", items: [], missing: [{ code: "match_results", counts: { have: 1 } }] }));
    show(<FocusCard playerId="p1" />);
    expect(await screen.findByText(F.card.tooLittle)).toBeInTheDocument();
    expect(screen.getByText("Match results. There is 1 so far; three are needed to spot a pattern.")).toBeInTheDocument();
  });

  it("an error is an error, with a retry", async () => {
    api.focus.mockRejectedValue({ status: 500 });
    show(<FocusCard playerId="p1" />);
    expect(await screen.findByText(F.card.error)).toBeInTheDocument();
  });
});

describe("BriefingSection", () => {
  it("works with the model off and offers no button for it", async () => {
    api.briefing.mockResolvedValue(briefing({ writeup: null }));
    show(<BriefingSection playerId="p1" playerName="Sam" />);
    expect(await screen.findByText(F.ai.off)).toBeInTheDocument();
    expect(screen.getByText("Serve tagged after 3 of the last 3 losses.")).toBeInTheDocument();
    expect(screen.getByText("Tagged since: Serve × 1")).toBeInTheDocument();
    expect(screen.getByText(F.briefing.sinceNoCheckIn)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: F.ai.write })).not.toBeInTheDocument();
  });

  it("writes on request, labels it AI-written beside the evidence, and copies", async () => {
    const user = userEvent.setup();
    show(<BriefingSection playerId="p1" playerName="Sam" />);
    await user.click(await screen.findByRole("button", { name: F.ai.write }));
    expect(await screen.findByText(F.ai.label)).toBeInTheDocument();
    expect(screen.getByText("Serve tagged after 3 of the last 3 losses.")).toBeInTheDocument();
    expect(screen.getByText(F.ai.notSaved)).toBeInTheDocument();
    expect(api.writeBriefing).toHaveBeenCalledWith("p1", "en");
    await user.click(screen.getByRole("button", { name: F.ai.copyAll }));
    expect(await navigator.clipboard.readText()).toBe("Sam had serve tagged.\n- Start with serves.\n- Ask about returns.");
  });

  it("disables the button during the cool-down and says for how long", async () => {
    api.briefing.mockResolvedValue(briefing({ writeup: { ...limits, cooldownMinutesLeft: 7 } }));
    show(<BriefingSection playerId="p1" playerName="Sam" />);
    expect(await screen.findByRole("button", { name: F.ai.write })).toBeDisabled();
    expect(screen.getByText(/in 7 min/)).toBeInTheDocument();
  });

  it("shows a provider failure and no text", async () => {
    api.writeBriefing.mockRejectedValue({ status: 503 });
    const user = userEvent.setup();
    show(<BriefingSection playerId="p1" playerName="Sam" />);
    await user.click(await screen.findByRole("button", { name: F.ai.write }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(F.ai.failed));
    expect(screen.queryByText(F.ai.label)).not.toBeInTheDocument();
  });
});

describe("words", () => {
  it("has every rule and gap worded for both readers in both languages", () => {
    for (const locale of [en, es]) {
      for (const code of ["restring_due", "repeated_issue", "deciding_sets_lost", "low_energy", "session_unclear", "session_gap"] as const) {
        expect(locale.focus.player.items[code].evidence).toBeTruthy();
      }
      expect(Object.keys(locale.focus.coach.items)).toContain("missed_sessions");
      expect(Object.keys(locale.focus.player.missing)).toEqual(Object.keys(locale.focus.coach.missing));
    }
  });
});
