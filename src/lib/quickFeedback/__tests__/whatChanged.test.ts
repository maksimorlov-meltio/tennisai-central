import { describe, it, expect } from "vitest";
import { checkInChanges, expenseChanges, matchChanges, nextTournament, stringChanges, trainingChanges, weekStreak } from "../whatChanged";
import type { FinanceEntry, FinanceSummary, Match, PlayerTournament, StringSetup, TrainingSession } from "@/types";

const now = new Date("2026-03-18T12:00:00"); // a Wednesday
const codes = (lines: Array<{ code: string }>) => lines.map((l) => l.code);

const match = (id: string, date: string, result?: "win" | "loss") => ({ id, date, surface: "clay", result }) as Match;
const entry = (id: string, o: Partial<FinanceEntry> = {}) =>
  ({ id, kind: "expense", category: "travel", amount: 10, currency: "EUR", date: "2026-03-02", ...o }) as FinanceEntry;
const setup = (id: string, strungAt: string, retiredAt?: string) =>
  ({ id, racketItemId: "r1", strungAt, retiredAt }) as StringSetup;
const session = (id: string, date: string, o: Partial<TrainingSession> = {}) =>
  ({ id, playerIds: ["p1"], startDate: `${date}T10:00:00`, endDate: `${date}T12:00:00`, ...o }) as TrainingSession;

describe("streak and next tournament", () => {
  it("counts consecutive weeks ending with this one, and nothing after a gap", () => {
    const d = (s: string) => new Date(`${s}T00:00:00`);
    expect(weekStreak([d("2026-03-16"), d("2026-03-10"), d("2026-02-20")], now)).toBe(2);
    expect(weekStreak([d("2026-03-01")], now)).toBe(0);
  });

  it("names the nearest tournament still ahead", () => {
    const t = (name: string, startDate: string, status = "registered") =>
      ({ status, tournament: { name, startDate } }) as PlayerTournament;
    expect(nextTournament([t("Past", "2026-03-01"), t("Late", "2026-04-01"), t("Soon", "2026-03-19")], now)).toEqual({
      code: "tournamentTomorrow",
      vars: { name: "Soon", days: 1 },
    });
    expect(nextTournament([t("No", "2026-03-20", "withdrawn")], now)).toBeNull();
  });
});

describe("match", () => {
  it("says what the second one unlocks on the first", () => {
    expect(codes(matchChanges({ now, saved: match("a", "2026-03-18"), matches: [] }))).toEqual(["matchFirst"]);
  });

  it("gives the surface record and streak from stored matches, not counting the saved one twice", () => {
    const saved = match("b", "2026-03-18", "loss");
    const lines = matchChanges({ now, saved, matches: [match("a", "2026-03-11", "win"), saved] });
    expect(lines).toEqual([
      { code: "matchCount", vars: { count: 2 } },
      { code: "surfaceRecord", vars: { surface: "clay", total: 2, wins: 1 } },
      { code: "matchStreak", vars: { weeks: 2 } },
    ]);
  });

  it("says nothing about history that did not load", () => {
    expect(matchChanges({ now, saved: match("a", "2026-03-18") })).toEqual([]);
  });
});

describe("expense", () => {
  it("totals the month in the saved currency only, and quotes the planned line", () => {
    const summary = {
      budget: { currency: "EUR", progress: [{ category: "travel", planned: 500, spent: 120 }] },
    } as unknown as FinanceSummary;
    const lines = expenseChanges({
      now,
      saved: entry("c", { amount: 5.5 }),
      entries: [entry("a"), entry("b", { currency: "USD" }), entry("x", { kind: "income" }), entry("y", { date: "2026-02-01" })],
      summary,
    });
    expect(lines[0]).toEqual({ code: "thisMonth", vars: { month: "2026-03" }, money: { total: { amount: 15.5, currency: "EUR" } } });
    expect(lines[1]).toMatchObject({ code: "budgetLine", money: { spent: { amount: 120 }, planned: { amount: 500 } } });
  });

  it("points at the budget when none is set, and says 'first' only when it knows", () => {
    expect(codes(expenseChanges({ now, saved: entry("a"), entries: [], summary: { budget: null } as FinanceSummary }))).toEqual([
      "expenseFirst",
      "noBudget",
    ]);
    expect(expenseChanges({ now, saved: entry("a") })).toEqual([]);
  });
});

describe("string job", () => {
  const saved = setup("new", "2026-03-18");
  const previous = setup("prev", "2026-03-04");
  const history = [setup("a", "2026-01-01", "2026-01-11"), setup("b", "2026-02-01", "2026-02-21"), previous];

  it("marks the first job on a racket", () => {
    expect(codes(stringChanges({ now, playerId: "p1", saved, previous: null, setups: [] }))).toEqual(["stringFirst"]);
  });

  it("says what is needed before a usual life can be quoted", () => {
    const lines = stringChanges({ now, playerId: "p1", saved, previous, setups: [history[0], previous] });
    expect(lines).toEqual([{ code: "lifeUnlock", vars: { days: 14, more: 1 } }]);
  });

  it("compares days when there is no training on file", () => {
    const lines = stringChanges({ now, playerId: "p1", saved, previous, setups: history, trainings: [] });
    expect(lines).toEqual([{ code: "lifeDays", vars: { days: 14, usual: 15 } }]);
  });

  it("compares training hours, leaving out cancelled and missed sessions", () => {
    const lines = stringChanges({
      now,
      playerId: "p1",
      saved,
      previous,
      setups: history,
      trainings: [
        session("1", "2026-01-05"),
        session("2", "2026-02-05"),
        session("3", "2026-02-06"),
        session("4", "2026-03-06"),
        session("5", "2026-03-07", { status: "cancelled" }),
        session("6", "2026-03-08", { attendance: [{ playerId: "p1", status: "absent" }] }),
      ],
    });
    expect(lines).toEqual([{ code: "lifeHours", vars: { hours: 2, usual: 3 } }]);
  });
});

describe("coach's session", () => {
  it("counts this week's sessions with that player", () => {
    const lines = trainingChanges({
      now,
      saved: session("c", "2026-03-18"),
      name: "A",
      trainings: [session("a", "2026-03-16"), session("b", "2026-03-10"), session("z", "2026-03-17", { playerIds: ["p9"] })],
    });
    expect(lines).toEqual([
      { code: "sessionsThisWeek", vars: { name: "A", count: 2 } },
      { code: "sessionStreak", vars: { name: "A", weeks: 2 } },
    ]);
  });
});

describe("check-in", () => {
  const said = (energyLevel: number, submittedBy = "p1") => ({
    sessionCheckIns: [{ feeling: "okay" as const, energyLevel, tags: [], submittedAt: "2026-03-01T00:00:00Z", submittedBy }],
  });

  it("counts this week's sessions and says what a second check-in adds", () => {
    const saved = session("a", "2026-03-17", said(2));
    const trainings = [saved, session("b", "2026-03-16"), session("x", "2026-03-16", { status: "cancelled" })];
    expect(checkInChanges({ now, playerId: "p1", saved, trainings })).toEqual([
      { code: "mySessionsThisWeek", vars: { count: 2 } },
      { code: "checkInFirst" },
    ]);
  });

  it("lists the player's own last five energy values, oldest first, and the weeks in a row", () => {
    const saved = session("new", "2026-03-18", { startDate: "2026-03-18T09:00:00", ...said(1) });
    const trainings = [
      session("f", "2026-02-02", said(5)),
      session("e", "2026-02-09", said(4)),
      session("d", "2026-02-16", said(3)),
      session("c", "2026-02-23", said(2)),
      session("b", "2026-03-09", said(5)),
      // A team-mate's answer is not this player's history.
      session("g", "2026-03-10", { playerIds: ["p1", "p2"], ...said(4, "p2") }),
    ];
    const lines = checkInChanges({ now, playerId: "p1", saved, trainings });
    expect(lines).toContainEqual({ code: "checkInEnergy", vars: { count: 5, levels: "4 · 3 · 2 · 5 · 1" } });
    expect(lines).toContainEqual({ code: "checkInStreak", vars: { weeks: 2 } });
  });

  it("says nothing about history that did not load", () => {
    expect(checkInChanges({ now, playerId: "p1", saved: session("a", "2026-03-17", said(2)) })).toEqual([]);
  });
});
