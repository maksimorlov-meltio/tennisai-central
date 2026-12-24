import { describe, it, expect } from "vitest";
import {
  computeAggregateStats,
  computeMatchStats,
  computeMatchTrends,
  emptyAggregateStats,
  DEFAULT_RECENT_COUNT,
  type StatsMatchRow,
  type TrendMetricId,
} from "./compute";

/** Minimal row factory — only what a test cares about is overridden. */
function row(overrides: Partial<StatsMatchRow> & { id: string }): StatsMatchRow {
  return {
    date: "2026-01-01T00:00:00.000Z",
    surface: "hard",
    ...overrides,
  };
}

// ── Empty input ──────────────────────────────────────────────────────────────
describe("computeAggregateStats — empty input", () => {
  const stats = computeAggregateStats([]);

  it("reports zero matches without inventing results", () => {
    expect(stats.matchesPlayed).toBe(0);
    expect(stats.resultsRecorded).toBe(0);
    expect(stats.wins).toBeNull();
    expect(stats.losses).toBeNull();
    expect(stats.winRatePct).toBeNull();
  });

  it("returns null (not 0) for every derived metric", () => {
    expect(stats.serve.firstServePct.value).toBeNull();
    expect(stats.serve.firstServeWonPct.value).toBeNull();
    expect(stats.serve.secondServeWonPct.value).toBeNull();
    expect(stats.serve.aces.value).toBeNull();
    expect(stats.serve.doubleFaults.value).toBeNull();
    expect(stats.returnGame.returnPointsWonPct.value).toBeNull();
    expect(stats.breakPoints.conversionPct.value).toBeNull();
    expect(stats.breakPoints.savePct.value).toBeNull();
    expect(stats.rally.winners.value).toBeNull();
    expect(stats.rally.unforcedErrors.value).toBeNull();
    expect(stats.rally.winnerToUnforcedRatio.value).toBeNull();
    expect(stats.rally.netPointsWonPct.value).toBeNull();
  });

  it("has no surfaces, no racquets, no dates and an empty recent form", () => {
    expect(stats.surfaces).toEqual([]);
    expect(stats.racquets).toEqual([]);
    expect(stats.matchesWithoutRacquet).toBe(0);
    expect(stats.firstMatchDate).toBeNull();
    expect(stats.lastMatchDate).toBeNull();
    expect(stats.recentForm).toEqual({
      sampleSize: 0,
      wins: null,
      losses: null,
      winRatePct: null,
      matches: [],
    });
  });

  it("emptyAggregateStats() is the same honest zero-state", () => {
    expect(emptyAggregateStats()).toEqual(stats);
  });
});

// ── Missing counts must stay null, never 0 / NaN ─────────────────────────────
describe("computeAggregateStats — missing counts", () => {
  it("keeps every serve/return metric null when only the result was logged", () => {
    const stats = computeAggregateStats([
      row({ id: "m1", result: "win" }),
      row({ id: "m2", result: "loss" }),
    ]);

    // Win/loss IS real data — it was entered.
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(1);
    expect(stats.winRatePct).toBe(50);

    // …but nothing else was, so nothing else may show a number.
    expect(stats.serve.firstServePct).toEqual({ value: null, sample: 0 });
    expect(stats.serve.aces).toEqual({ value: null, sample: 0 });
    expect(stats.returnGame.returnPointsWonPct.value).toBeNull();
    expect(stats.rally.winnerToUnforcedRatio.value).toBeNull();
  });

  it("treats null and undefined counts identically as 'not entered'", () => {
    const stats = computeAggregateStats([
      row({ id: "m1", firstServeAttempts: null, firstServesIn: undefined }),
    ]);
    expect(stats.serve.firstServePct.value).toBeNull();
    expect(stats.serve.firstServePct.sample).toBe(0);
  });

  it("ignores a half-recorded pair (numerator without denominator)", () => {
    const stats = computeAggregateStats([row({ id: "m1", firstServesIn: 30 })]);
    expect(stats.serve.firstServePct.value).toBeNull();
    // The raw total is still honest — 30 first serves in WAS entered.
    expect(stats.rally.winners.value).toBeNull();
  });

  it("never divides by zero: 0 break points faced ⇒ null, not 0%", () => {
    const stats = computeAggregateStats([
      row({ id: "m1", breakPointsFaced: 0, breakPointsSaved: 0 }),
    ]);
    expect(stats.breakPoints.savePct.value).toBeNull();
    expect(stats.breakPoints.savePct.sample).toBe(0);
    expect(Number.isNaN(stats.breakPoints.savePct.value as unknown as number)).toBe(false);
  });

  it("never yields Infinity: winners with zero unforced errors ⇒ null ratio", () => {
    const stats = computeAggregateStats([
      row({ id: "m1", winners: 12, unforcedErrors: 0 }),
    ]);
    expect(stats.rally.winnerToUnforcedRatio.value).toBeNull();
    // The underlying counts are still reported as entered.
    expect(stats.rally.winners.value).toBe(12);
    expect(stats.rally.unforcedErrors.value).toBe(0);
  });

  it("rejects negative / non-finite counts as missing rather than trusting them", () => {
    const stats = computeAggregateStats([
      row({ id: "m1", aces: -3, doubleFaults: Number.NaN }),
    ]);
    expect(stats.serve.aces.value).toBeNull();
    expect(stats.serve.doubleFaults.value).toBeNull();
  });

  it("reports wins/losses as null when no result was recorded at all", () => {
    const stats = computeAggregateStats([
      row({ id: "m1" }),
      row({ id: "m2", result: null }),
      row({ id: "m3", result: "retired" }), // not win|loss ⇒ not counted
    ]);
    expect(stats.matchesPlayed).toBe(3);
    expect(stats.resultsRecorded).toBe(0);
    expect(stats.wins).toBeNull();
    expect(stats.losses).toBeNull();
    expect(stats.winRatePct).toBeNull();
  });
});

// ── Known numbers ────────────────────────────────────────────────────────────
describe("computeAggregateStats — known numbers", () => {
  const rows: StatsMatchRow[] = [
    row({
      id: "m1",
      date: "2026-03-01T10:00:00.000Z",
      surface: "clay",
      result: "win",
      firstServeAttempts: 60,
      firstServesIn: 36,
      firstServePointsWon: 27,
      secondServePlayed: 24,
      secondServePointsWon: 12,
      aces: 4,
      doubleFaults: 3,
      returnPointsPlayed: 50,
      returnPointsWon: 20,
      winners: 20,
      forcedErrors: 8,
      unforcedErrors: 10,
      breakPointsCreated: 8,
      breakPointsConverted: 3,
      breakPointsFaced: 6,
      breakPointsSaved: 4,
      netApproaches: 10,
      netPointsWon: 7,
    }),
    row({
      id: "m2",
      date: "2026-03-08T10:00:00.000Z",
      surface: "clay",
      result: "loss",
      firstServeAttempts: 40,
      firstServesIn: 24,
      firstServePointsWon: 15,
      secondServePlayed: 16,
      secondServePointsWon: 6,
      aces: 2,
      doubleFaults: 5,
      returnPointsPlayed: 50,
      returnPointsWon: 15,
      winners: 10,
      forcedErrors: 4,
      unforcedErrors: 15,
      breakPointsCreated: 4,
      breakPointsConverted: 0,
      breakPointsFaced: 4,
      breakPointsSaved: 1,
      netApproaches: 6,
      netPointsWon: 2,
    }),
  ];
  const stats = computeAggregateStats(rows);

  it("counts matches and W-L from the recorded results", () => {
    expect(stats.matchesPlayed).toBe(2);
    expect(stats.resultsRecorded).toBe(2);
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(1);
    expect(stats.winRatePct).toBe(50);
  });

  it("pools serve percentages over summed counts", () => {
    // (36 + 24) / (60 + 40) = 60%
    expect(stats.serve.firstServePct).toEqual({ value: 60, sample: 2, won: 60, total: 100 });
    // (27 + 15) / (36 + 24) = 70%
    expect(stats.serve.firstServeWonPct).toMatchObject({ value: 70, sample: 2 });
    // (12 + 6) / (24 + 16) = 45%
    expect(stats.serve.secondServeWonPct).toMatchObject({ value: 45, sample: 2 });
    expect(stats.serve.aces).toEqual({ value: 6, sample: 2 });
    expect(stats.serve.doubleFaults).toEqual({ value: 8, sample: 2 });
  });

  it("pools return, break-point and rally metrics", () => {
    // (20 + 15) / (50 + 50) = 35%
    expect(stats.returnGame.returnPointsWonPct).toMatchObject({ value: 35, sample: 2 });
    // (3 + 0) / (8 + 4) = 25%
    expect(stats.breakPoints.conversionPct).toMatchObject({ value: 25, sample: 2 });
    // (4 + 1) / (6 + 4) = 50%
    expect(stats.breakPoints.savePct).toMatchObject({ value: 50, sample: 2 });
    expect(stats.rally.winners).toEqual({ value: 30, sample: 2 });
    expect(stats.rally.forcedErrors).toEqual({ value: 12, sample: 2 });
    expect(stats.rally.unforcedErrors).toEqual({ value: 25, sample: 2 });
    // 30 / 25 = 1.2
    expect(stats.rally.winnerToUnforcedRatio).toEqual({ value: 1.2, sample: 2 });
    // (7 + 2) / (10 + 6) = 56.25 → 56.3 (1 dp)
    expect(stats.rally.netPointsWonPct).toMatchObject({ value: 56.3, sample: 2 });
  });

  it("rounds percentages to one decimal and ratios to two", () => {
    // 1 first serve in of 3 attempts = 33.333… → 33.3
    const odd = computeAggregateStats([
      row({ id: "x", firstServeAttempts: 3, firstServesIn: 1, winners: 10, unforcedErrors: 3 }),
    ]);
    expect(odd.serve.firstServePct.value).toBe(33.3);
    // 10 / 3 = 3.333… → 3.33
    expect(odd.rally.winnerToUnforcedRatio.value).toBe(3.33);
  });

  it("only pools matches that recorded both sides of the fraction", () => {
    const mixed = computeAggregateStats([
      rows[0],
      row({ id: "m3", surface: "clay", result: "win" }), // no counts at all
    ]);
    // Unchanged from the single populated match: 36/60 = 60%
    expect(mixed.serve.firstServePct).toMatchObject({ value: 60, sample: 1 });
    expect(mixed.matchesPlayed).toBe(2);
  });

  it("exposes the match date range", () => {
    expect(stats.firstMatchDate).toBe("2026-03-01T10:00:00.000Z");
    expect(stats.lastMatchDate).toBe("2026-03-08T10:00:00.000Z");
  });
});

// ── Surface splits ───────────────────────────────────────────────────────────
describe("computeAggregateStats — surface splits", () => {
  const stats = computeAggregateStats([
    row({ id: "c1", surface: "clay", result: "win" }),
    row({ id: "c2", surface: "clay", result: "win" }),
    row({ id: "c3", surface: "clay", result: "loss" }),
    row({ id: "h1", surface: "hard", result: "loss" }),
    row({ id: "g1", surface: "grass" }), // played, result not recorded
  ]);

  it("splits per surface, largest sample first", () => {
    expect(stats.surfaces.map((s) => s.surface)).toEqual(["clay", "grass", "hard"]);
    expect(stats.surfaces[0]).toEqual({
      surface: "clay",
      matches: 3,
      resultsRecorded: 3,
      wins: 2,
      losses: 1,
      winRatePct: 66.7,
    });
  });

  it("does not invent a win rate for a surface with no recorded result", () => {
    const grass = stats.surfaces.find((s) => s.surface === "grass");
    expect(grass).toEqual({
      surface: "grass",
      matches: 1,
      resultsRecorded: 0,
      wins: null,
      losses: null,
      winRatePct: null,
    });
  });

  it("keeps surface tallies consistent with the overall totals", () => {
    const summedMatches = stats.surfaces.reduce((acc, s) => acc + s.matches, 0);
    expect(summedMatches).toBe(stats.matchesPlayed);
    expect(stats.resultsRecorded).toBe(4);
    expect(stats.wins).toBe(2);
    expect(stats.losses).toBe(2);
    expect(stats.winRatePct).toBe(50);
  });
});

// ── Racket + tension splits ─────────────────────────────────────────────────
describe("computeAggregateStats — racquet splits", () => {
  const PRO_STAFF = { racketItemId: "eq-ps", racketName: "Pro Staff 97" };
  const PURE_DRIVE = { racketItemId: "eq-pd", racketName: "Pure Drive" };
  const stats = computeAggregateStats([
    // Pro Staff at 24 kg: two matches, one with serve counts.
    row({ id: "a", ...PRO_STAFF, tensionMainsKg: 24, result: "win", firstServeAttempts: 50, firstServesIn: 30 }),
    row({ id: "b", ...PRO_STAFF, tensionMainsKg: 24, tensionCrossesKg: 24, result: "loss" }),
    // Same frame restrung to 22 kg — a different row.
    row({ id: "c", ...PRO_STAFF, tensionMainsKg: 22, result: "win", winners: 10, unforcedErrors: 5 }),
    // Same frame, a match before any stringing was recorded.
    row({ id: "d", ...PRO_STAFF, tensionMainsKg: null }),
    // A second frame.
    row({ id: "e", ...PURE_DRIVE, tensionMainsKg: 25, tensionCrossesKg: 23, result: "loss" }),
    // No racket recorded at all.
    row({ id: "f", result: "win" }),
  ]);

  it("groups by racket AND tension, biggest sample first", () => {
    expect(stats.racquets.map((r) => [r.racketName, r.tensionMainsKg, r.matches])).toEqual([
      ["Pro Staff 97", 24, 2],
      ["Pro Staff 97", 22, 1],
      ["Pro Staff 97", null, 1],
      ["Pure Drive", 25, 1],
    ]);
  });

  it("treats a single-tension job and an explicit equal crosses tension as one setup", () => {
    const at24 = stats.racquets[0];
    expect(at24.tensionCrossesKg).toBe(24);
    expect(at24.matches).toBe(2);
    expect(at24.resultsRecorded).toBe(2);
    expect(at24.wins).toBe(1);
    expect(at24.losses).toBe(1);
    expect(at24.winRatePct).toBe(50);
  });

  it("pools only the counts that were entered, and says how many matches fed each", () => {
    const at24 = stats.racquets[0];
    expect(at24.firstServePct).toMatchObject({ value: 60, sample: 1 });
    expect(at24.unforcedErrors).toEqual({ value: null, sample: 0 });
    const at22 = stats.racquets[1];
    expect(at22.winnerToUnforcedRatio).toEqual({ value: 2, sample: 1 });
    expect(at22.unforcedErrors).toEqual({ value: 5, sample: 1 });
  });

  it("keeps an unknown-tension match under its frame rather than inventing a tension", () => {
    const unknown = stats.racquets[2];
    expect(unknown.tensionMainsKg).toBeNull();
    expect(unknown.tensionCrossesKg).toBeNull();
    expect(unknown.wins).toBeNull();
    expect(unknown.winRatePct).toBeNull();
  });

  it("carries crosses separately when they differ from the mains", () => {
    const pureDrive = stats.racquets[3];
    expect(pureDrive.tensionMainsKg).toBe(25);
    expect(pureDrive.tensionCrossesKg).toBe(23);
  });

  it("counts the matches the split leaves out", () => {
    expect(stats.matchesWithoutRacquet).toBe(1);
    const inSplit = stats.racquets.reduce((acc, r) => acc + r.matches, 0);
    expect(inSplit + stats.matchesWithoutRacquet).toBe(stats.matchesPlayed);
  });
});

// ── Recent form ──────────────────────────────────────────────────────────────
describe("computeAggregateStats — recent form", () => {
  const many: StatsMatchRow[] = [
    row({ id: "a", date: "2026-01-01T00:00:00.000Z", result: "loss" }),
    row({ id: "b", date: "2026-02-01T00:00:00.000Z", result: "loss" }),
    row({ id: "c", date: "2026-03-01T00:00:00.000Z", result: "win" }),
    row({ id: "d", date: "2026-04-01T00:00:00.000Z", result: "win" }),
    row({ id: "e", date: "2026-05-01T00:00:00.000Z", result: "win" }),
    row({ id: "f", date: "2026-06-01T00:00:00.000Z", result: "win" }),
  ];

  it("takes the last N matches, newest first", () => {
    const stats = computeAggregateStats(many);
    expect(stats.recentForm.sampleSize).toBe(DEFAULT_RECENT_COUNT);
    expect(stats.recentForm.matches.map((m) => m.id)).toEqual(["f", "e", "d", "c", "b"]);
    expect(stats.recentForm.wins).toBe(4);
    expect(stats.recentForm.losses).toBe(1);
    expect(stats.recentForm.winRatePct).toBe(80);
  });

  it("honours a custom window", () => {
    const stats = computeAggregateStats(many, { recentCount: 2 });
    expect(stats.recentForm.matches.map((m) => m.id)).toEqual(["f", "e"]);
    expect(stats.recentForm.winRatePct).toBe(100);
  });

  it("accepts Date objects as well as ISO strings", () => {
    const stats = computeAggregateStats([
      row({ id: "old", date: new Date("2026-01-01T00:00:00.000Z"), result: "loss" }),
      row({ id: "new", date: new Date("2026-07-01T00:00:00.000Z"), result: "win" }),
    ]);
    expect(stats.recentForm.matches[0].id).toBe("new");
    expect(stats.recentForm.matches[0].date).toBe("2026-07-01T00:00:00.000Z");
  });

  it("does not fabricate form when results were not recorded", () => {
    const stats = computeAggregateStats([row({ id: "a" }), row({ id: "b" })]);
    expect(stats.recentForm.sampleSize).toBe(2);
    expect(stats.recentForm.wins).toBeNull();
    expect(stats.recentForm.winRatePct).toBeNull();
    expect(stats.recentForm.matches.every((m) => m.result === null)).toBe(true);
  });
});

// ── Per-match computed stats ─────────────────────────────────────────────────
describe("computeMatchStats", () => {
  it("computes every percentage from the entered counts", () => {
    const computed = computeMatchStats(
      row({
        id: "m1",
        firstServeAttempts: 50,
        firstServesIn: 30,
        firstServePointsWon: 21,
        secondServePlayed: 20,
        secondServePointsWon: 9,
        returnPointsPlayed: 40,
        returnPointsWon: 18,
        breakPointsCreated: 5,
        breakPointsConverted: 2,
        breakPointsFaced: 4,
        breakPointsSaved: 3,
        netApproaches: 8,
        netPointsWon: 6,
        winners: 15,
        forcedErrors: 5,
        unforcedErrors: 12,
      }),
    );
    expect(computed.firstServePct).toBe(60);
    expect(computed.firstServeWonPct).toBe(70);
    expect(computed.secondServeWonPct).toBe(45);
    expect(computed.returnPointsWonPct).toBe(45);
    expect(computed.breakPointConversionPct).toBe(40);
    expect(computed.breakPointSavePct).toBe(75);
    expect(computed.netPointsWonPct).toBe(75);
    expect(computed.totalWinners).toBe(15);
    expect(computed.totalErrors).toBe(17);
    expect(computed.winnerToUnforcedRatio).toBe(1.25);
  });

  it("omits every field when no counts were entered", () => {
    expect(computeMatchStats(row({ id: "bare" }))).toEqual({});
  });

  it("omits only the uncomputable fields for a partially-filled match", () => {
    const computed = computeMatchStats(row({ id: "m", aces: 3, winners: 9, unforcedErrors: 3 }));
    expect(computed).toEqual({ totalWinners: 9, winnerToUnforcedRatio: 3 });
    expect(computed.firstServePct).toBeUndefined();
  });

  it("does not report a total error count when only one half was counted", () => {
    // Unforced errors counted, forced errors not — a "total" would imply 0 forced.
    expect(computeMatchStats(row({ id: "m", unforcedErrors: 12 })).totalErrors).toBeUndefined();
    expect(computeMatchStats(row({ id: "m", forcedErrors: 4, unforcedErrors: 12 })).totalErrors).toBe(16);
  });
});

// ── Trends over time ─────────────────────────────────────────────────────────
describe("computeMatchTrends", () => {
  const NOW = new Date("2026-12-23T12:00:00.000Z");
  let n = 0;
  /** `count` matches in a month, the first `wins` of them won. */
  const inMonth = (month: string, count: number, wins = 0, extra: Partial<StatsMatchRow> = {}): StatsMatchRow[] =>
    Array.from({ length: count }, (_, i) => ({
      ...row({ id: `t${(n += 1)}`, date: `${month}-${String(i + 1).padStart(2, "0")}T00:00:00.000Z` }),
      result: i < wins ? "win" : "loss",
      ...extra,
    }));
  const of = (rows: StatsMatchRow[], metric: TrendMetricId) =>
    computeMatchTrends(rows, NOW).series.find((s) => s.metric === metric)!;

  it("has no buckets and claims no trend when nothing was logged", () => {
    const { series } = computeMatchTrends([], NOW);
    expect(series).toHaveLength(6);
    for (const s of series) expect(s).toMatchObject({ enough: false, matches: 0, buckets: [] });
  });

  it("uses months when three of them reach the minimum, and keeps an empty month as null", () => {
    const s = of([...inMonth("2026-01", 5, 1), ...inMonth("2026-02", 5, 3), ...inMonth("2026-04", 6, 4)], "winRatePct");
    expect(s).toMatchObject({ granularity: "month", enough: true, matches: 16 });
    expect(s.buckets).toEqual([
      { start: "2026-01-01", value: 20, matches: 5, won: 1, total: 5 },
      { start: "2026-02-01", value: 60, matches: 5, won: 3, total: 5 },
      { start: "2026-03-01", value: null, matches: 0, won: 0, total: 0 },
      { start: "2026-04-01", value: 66.7, matches: 6, won: 4, total: 6 },
    ]);
  });

  it("states no percentage one result short of the minimum, but keeps the counts", () => {
    const s = of([...inMonth("2026-01", 5), ...inMonth("2026-02", 5), ...inMonth("2026-03", 5), ...inMonth("2026-04", 4, 4)], "winRatePct");
    expect(s.buckets[3]).toEqual({ start: "2026-04-01", value: null, matches: 4, won: 4, total: 4 });
    // A real 0% is a value, not a gap.
    expect(s.buckets[0].value).toBe(0);
  });

  it("falls back to quarters, across a year boundary", () => {
    const s = of(
      ["2025-11", "2025-12", "2026-01", "2026-02", "2026-04", "2026-06"].flatMap((m) => inMonth(m, 3, 2)),
      "winRatePct",
    );
    expect(s).toMatchObject({ granularity: "quarter", enough: true });
    expect(s.buckets.map((b) => [b.start, b.value, b.total])).toEqual([
      ["2025-10-01", 66.7, 6],
      ["2026-01-01", 66.7, 6],
      ["2026-04-01", 66.7, 6],
    ]);
  });

  it("does not call two good buckets a trend", () => {
    expect(of([...inMonth("2026-01", 9), ...inMonth("2026-04", 9)], "winRatePct").enough).toBe(false);
  });

  it("pools counts, and ignores a zero denominator or half-entered counts", () => {
    const serve = (firstServesIn: number | null, firstServeAttempts: number | null) =>
      inMonth("2026-05", 1, 0, { firstServesIn, firstServeAttempts });
    const s = of([...serve(10, 20), ...serve(30, 40), ...serve(0, 0), ...serve(5, null)], "firstServePct");
    expect(s.buckets).toEqual([{ start: "2026-04-01", value: 66.7, matches: 2, won: 40, total: 60 }]);
  });

  it("needs two matches and 40 points for a points figure", () => {
    const one = of(inMonth("2026-05", 1, 0, { firstServesIn: 60, firstServeAttempts: 100 }), "firstServePct");
    const few = of(inMonth("2026-05", 3, 0, { firstServesIn: 6, firstServeAttempts: 13 }), "firstServePct");
    const just = of(inMonth("2026-05", 2, 0, { firstServesIn: 10, firstServeAttempts: 20 }), "firstServePct");
    expect([one, few, just].map((s) => s.buckets[0].value)).toEqual([null, null, 50]);
  });

  it("counts games from the set scores and leaves a match tie-break out", () => {
    const scoreSets = [{ player: 6, opponent: 4 }, { player: 4, opponent: 6 }, { player: 10, opponent: 8 }];
    const s = of(inMonth("2026-05", 2, 0, { scoreSets }), "gamesWonPct");
    expect(s.buckets[0]).toMatchObject({ value: 50, won: 20, total: 40, matches: 2 });
    expect(of(inMonth("2026-05", 2, 0, { scoreSets: [] }), "gamesWonPct").buckets).toEqual([]);
  });

  it("leaves out undated and future-dated matches", () => {
    const s = of([...inMonth("2026-05", 5), row({ id: "x", date: "nope", result: "win" }), ...inMonth("2062-05", 5)], "winRatePct");
    expect(s.matches).toBe(5);
    expect(s.buckets).toHaveLength(1);
  });

  it("returns at most a year of months, ending at the last month with data", () => {
    const months = Array.from({ length: 15 }, (_, i) => new Date(Date.UTC(2025, 6 + i, 1)).toISOString().slice(0, 7));
    const s = of(months.flatMap((m) => inMonth(m, 5)), "winRatePct");
    expect(s.buckets).toHaveLength(12);
    expect(s.buckets[11].start).toBe("2026-09-01");
    expect(s.matches).toBe(75);
  });
});
