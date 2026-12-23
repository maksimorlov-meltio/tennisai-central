// "String at X instead of Y" on the tournament's conditions panel: the numbers
// are the server's, the sentence is in the reader's language, and what is
// missing is said rather than filled in.
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import type { StringAdvice, VenueAdvice } from "@/api/endpoints/stringAdvice";
import { TournamentConditionsPanel } from "@/components/tournaments/TournamentConditionsPanel";
import { VenueStringAdvice } from "@/components/tournaments/VenueStringAdvice";
import { LocaleProvider } from "@/lib/i18n";
import en from "@/locales/en.json";

const { advice, conditions, auth } = vi.hoisted(() => ({
  advice: { forTournament: vi.fn() },
  conditions: { get: vi.fn(), setBall: vi.fn(), matchPrep: vi.fn() },
  auth: { user: { id: "p1", role: "player" } },
}));
vi.mock("@/api/endpoints/stringAdvice", () => ({ stringAdviceApi: advice }));
vi.mock("@/api/endpoints/conditions", () => ({ conditionsApi: conditions }));
vi.mock("@/api/endpoints/aiAdvice", () => ({ aiAdviceApi: { status: vi.fn().mockResolvedValue({ configured: false, provider: null }), usage: vi.fn() } }));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));

const reason = (code: string, params = {}) => ({ code, params, textEn: `server text for ${code}` });
function answer(venue: Partial<VenueAdvice> = {}, over: Partial<StringAdvice> = {}): StringAdvice {
  return {
    racketItemId: "eq-1",
    racketName: "Wilson Blade 98",
    reasons: [],
    cautions: [],
    venue: {
      tournament: "Clay Cup", headline: "change", eventKg: 24.5, insteadOfKg: 25, comparedWith: "last_job", deltaKg: -0.5,
      basis: "typical", basedOnYears: 5, confidence: "low", reasons: [reason("surface_clay_slower", { absKg: 0.5, deltaKg: -0.5 })], ...venue,
    },
    ...over,
  };
}

const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocaleProvider>{ui}</LocaleProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
const mount = (props: Partial<React.ComponentProps<typeof VenueStringAdvice>> = {}) =>
  wrap(<VenueStringAdvice tournamentId="t1" playerId="p1" isSelf {...props} />);

beforeEach(() => {
  localStorage.setItem("tennisai_locale", "en");
  advice.forTournament.mockReset();
  auth.user = { id: "p1", role: "player" };
});
afterEach(cleanup);

describe("VenueStringAdvice", () => {
  it("says what to string at, instead of what, why, and that the average is not a forecast", async () => {
    advice.forTournament.mockResolvedValue(answer());
    mount();
    expect(await screen.findByTestId("venue-strings-headline")).toHaveTextContent(
      "For this event, string at 24.5 kg · 54 lb instead of your usual 25 kg · 55 lb.",
    );
    expect(advice.forTournament).toHaveBeenCalledWith("p1", "t1");
    expect(screen.getByText(/a reason for about 0.5 kg less/)).toBeInTheDocument();
    expect(screen.getByTestId("venue-strings-basis")).toHaveTextContent(/too early for a forecast.*5 previous years/);
    expect(screen.queryByTestId("venue-strings-others")).toBeNull();
  });

  it("speaks Spanish to a Spanish reader, reasons included", async () => {
    localStorage.setItem("tennisai_locale", "es");
    advice.forTournament.mockResolvedValue(answer());
    mount();
    expect(await screen.findByTestId("venue-strings-headline")).toHaveTextContent(/encorda a 24,5 kg .* en lugar de tu tensión habitual de 25 kg/);
    expect(screen.getByText(/La tierra batida frena la bola/)).toBeInTheDocument();
  });

  it("keeps the usual tension when nothing changes, and says when there is no weather data", async () => {
    advice.forTournament.mockResolvedValue(answer({ headline: "keep", eventKg: 25, deltaKg: 0, basis: null, reasons: [reason("conditions_unavailable")] }));
    mount();
    expect(await screen.findByTestId("venue-strings-headline")).toHaveTextContent("keep your usual 25 kg · 55 lb");
    expect(screen.getByTestId("venue-strings-basis")).toHaveTextContent("no weather data is available");
  });

  it("does not credit the event with what is general advice", async () => {
    advice.forTournament.mockResolvedValue(
      answer({ eventKg: 24, deltaKg: -0.5 }, { reasons: [reason("tension_softer"), reason("profile_level", { level: "advanced" })] }),
    );
    mount();
    const others = await screen.findByTestId("venue-strings-others");
    expect(others).toHaveTextContent("Half a kilo lower for a softer string bed.");
    expect(others).not.toHaveTextContent("profile_level");
  });

  it("falls back to the server's sentence for a reason this build does not know", async () => {
    advice.forTournament.mockResolvedValue(answer({ reasons: [reason("future_rule")] }));
    mount();
    expect(await screen.findByText("server text for future_rule")).toBeInTheDocument();
  });

  it("passes the assessment caution on", async () => {
    advice.forTournament.mockResolvedValue(answer({}, { cautions: [{ code: "seek_qualified_assessment", textEn: "x" }] }));
    mount();
    expect(await screen.findByText(/assessed by a qualified professional/)).toBeInTheDocument();
  });

  it("with no racket, says so and links to where to add one", async () => {
    advice.forTournament.mockRejectedValue(new ApiError(404, "Add a racket"));
    mount();
    expect(await screen.findByRole("link", { name: "Add a racket" })).toHaveAttribute("href", "/equipment");
  });

  it("offers a retry on failure and shows no number", async () => {
    advice.forTournament.mockRejectedValueOnce(new ApiError(403, "no"));
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.queryByTestId("venue-strings-headline")).toBeNull();
    await waitFor(() => expect(advice.forTournament).toHaveBeenCalledTimes(2));
  });

  it("asks a coach to choose a player first and fetches nothing until then", () => {
    mount({ playerId: null, isSelf: false });
    expect(screen.getByText(/Choose a player below/)).toBeInTheDocument();
    expect(advice.forTournament).not.toHaveBeenCalled();
  });

  it("has a translation for every venue reason the server can emit", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../../../server/src/recommend/venue.ts"), "utf8");
    const codes = [...src.matchAll(/"((?:conditions|surface|venue)_[a-z_]+)"/g)].map((m) => m[1]);
    expect(codes.length).toBeGreaterThan(12);
    const known = Object.keys(en.stringVenue.reason);
    expect(codes.filter((c) => !known.includes(c))).toEqual([]);
  });
});

describe("inside the conditions panel", () => {
  const event = (endDate: string) => ({
    tournament: { id: "t1", name: "Clay Cup", city: "V", country: "Spain", surface: "Clay", indoorOutdoor: "outdoor", ballBrand: null, startDate: endDate, endDate },
    altitudeM: 10, altitudeSource: "catalog", altitudeAssumed: false, weather: null, weatherError: null, physics: null, physicsBasis: "outdoor",
  });
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

  it("appears for the player on an upcoming event, for that event", async () => {
    conditions.get.mockResolvedValue(event(inDays(90)));
    advice.forTournament.mockResolvedValue(answer());
    wrap(<TournamentConditionsPanel tournamentId="t1" />);
    expect(await screen.findByTestId("venue-strings-headline")).toBeInTheDocument();
  });

  it("is absent once the event is over", async () => {
    conditions.get.mockResolvedValue(event(inDays(-10)));
    wrap(<TournamentConditionsPanel tournamentId="t1" />);
    await screen.findByTestId("conditions-panel");
    expect(screen.queryByTestId("venue-strings")).toBeNull();
    expect(advice.forTournament).not.toHaveBeenCalled();
  });

  it("answers for a coach's one entered player, in the third person", async () => {
    auth.user = { id: "c1", role: "coach" };
    conditions.get.mockResolvedValue(event(inDays(20)));
    advice.forTournament.mockResolvedValue(answer());
    wrap(<TournamentConditionsPanel tournamentId="t1" candidates={[{ id: "p7", name: "Sam" }]} />);
    expect(await screen.findByTestId("venue-strings-headline")).toHaveTextContent("instead of the usual 25 kg");
    expect(advice.forTournament).toHaveBeenCalledWith("p7", "t1");
    expect(screen.getByText(/Strings for this event — Sam/)).toBeInTheDocument();
  });
});
