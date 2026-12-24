// ============================================================
// TennisAI — Derived match statistics (PURE module, no I/O)
//
// The schema stores RAW COUNTS ONLY; every percentage is computed here on
// read and never persisted (see the `Match` model comment in schema.prisma).
//
// Hard rules this module obeys — a fabricated "67% win rate" once shipped in
// this product, so the honesty contract is enforced in code:
//   1. Never invent a number. A metric is `null` when the counts that feed
//      it were not entered, NOT 0 and never NaN/Infinity.
//   2. Every ratio is divide-by-zero safe: a zero denominator yields `null`.
//   3. Pooled percentages only accept a match when BOTH the numerator and
//      the denominator were recorded for that match, so the two sides of the
//      fraction always describe the same sample.
//   4. Every metric carries `sample` — how many matches actually contributed
//      — so the UI can say "from 4 matches" instead of implying a season.
// ============================================================

import { computeRecord, gamesOf, type MatchRecord } from "./record";
import { effectiveResult, type SetScore } from "./setRules";

/** Numeric raw-count columns this module reads. */
export type CountKey =
  | "firstServeAttempts"
  | "firstServesIn"
  | "firstServePointsWon"
  | "secondServePlayed"
  | "secondServePointsWon"
  | "aces"
  | "doubleFaults"
  | "returnPointsPlayed"
  | "returnPointsWon"
  | "winners"
  | "forcedErrors"
  | "unforcedErrors"
  | "breakPointsCreated"
  | "breakPointsConverted"
  | "breakPointsFaced"
  | "breakPointsSaved"
  | "netApproaches"
  | "netPointsWon";

/**
 * The shape the aggregate reads. A Prisma `Match` row structurally satisfies
 * it; declaring it locally keeps this module pure, dependency-free and unit
 * testable without a database.
 */
export type StatsMatchRow = {
  id: string;
  date: Date | string;
  surface: string;
  result?: string | null;
  /** Read for the record, and for the result when none was recorded. */
  scoreSets?: readonly SetScore[];
  opponentId?: string | null;
  opponentName?: string | null;
  // ── racket + the string setup in force that day (resolved by the caller) ──
  // All optional: a match logged without a racket is still a match. The route
  // fills these from the player's EquipmentItem / StringSetup rows; this module
  // only groups by them and never guesses a tension that was not recorded.
  racketItemId?: string | null;
  racketName?: string | null;
  tensionMainsKg?: number | null;
  tensionCrossesKg?: number | null;
} & { [K in CountKey]?: number | null };

/** A computed value plus the number of matches that contributed to it. */
export interface Metric {
  /** `null` when the underlying counts were never entered. Never 0-as-unknown. */
  value: number | null;
  /** Matches whose counts fed this value. 0 ⇒ `value` is necessarily null. */
  sample: number;
  /** Percentages only: the two counts behind `value`, so the UI can show "34 of 55". */
  won?: number;
  total?: number;
}

export interface SurfaceSplit {
  surface: string;
  matches: number;
  resultsRecorded: number;
  wins: number | null;
  losses: number | null;
  winRatePct: number | null;
}

/**
 * One racket at one string tension. The same frame restrung from 24 kg to
 * 22 kg is TWO rows — that difference is exactly what a player changing
 * tension wants to see. Tension is kilograms (the stored unit); a row whose
 * matches had no stringing recorded for the day carries `null` tension and
 * is still grouped under the frame, labelled as unknown by the UI.
 */
export interface RacquetSplit {
  racketItemId: string;
  racketName: string;
  tensionMainsKg: number | null;
  tensionCrossesKg: number | null;
  matches: number;
  resultsRecorded: number;
  wins: number | null;
  losses: number | null;
  winRatePct: number | null;
  /** The two figures tension most directly moves: control and depth. */
  firstServePct: Metric;
  unforcedErrors: Metric;
  winnerToUnforcedRatio: Metric;
}

export interface RecentFormMatch {
  id: string;
  date: string | null;
  surface: string;
  result: "win" | "loss" | null;
  /** True when nobody picked the result and the finished score says it. */
  fromScore: boolean;
}

export interface RecentForm {
  /** Matches inspected (≤ the requested window). */
  sampleSize: number;
  wins: number | null;
  losses: number | null;
  winRatePct: number | null;
  /** Newest first. */
  matches: RecentFormMatch[];
}

export interface AggregateMatchStats {
  matchesPlayed: number;
  /** Matches with a win/loss, recorded or read from the score. All W-L is scoped to these. */
  resultsRecorded: number;
  wins: number | null;
  losses: number | null;
  winRatePct: number | null;
  firstMatchDate: string | null;
  lastMatchDate: string | null;
  /** What a figure needs before the UI may print it as a percentage. */
  minimum: { results: number; points: number; matches: number };
  /** Counts from the set scores: true from the first match. */
  record: MatchRecord;
  surfaces: SurfaceSplit[];
  /** Per racket-and-tension splits, biggest sample first. */
  racquets: RacquetSplit[];
  /** Matches logged with no racket — so the UI can say what the split omits. */
  matchesWithoutRacquet: number;
  serve: {
    firstServePct: Metric;
    firstServeWonPct: Metric;
    secondServeWonPct: Metric;
    aces: Metric;
    doubleFaults: Metric;
  };
  returnGame: {
    returnPointsWonPct: Metric;
  };
  breakPoints: {
    conversionPct: Metric;
    savePct: Metric;
  };
  rally: {
    winners: Metric;
    forcedErrors: Metric;
    unforcedErrors: Metric;
    winnerToUnforcedRatio: Metric;
    netPointsWonPct: Metric;
  };
  recentForm: RecentForm;
}

/** Percentages derived for a SINGLE match — mirrors the client's
 *  `MatchComputedStats`. Fields are omitted (undefined) when uncomputable. */
export interface MatchComputedStats {
  firstServePct?: number;
  firstServeWonPct?: number;
  secondServeWonPct?: number;
  returnPointsWonPct?: number;
  breakPointConversionPct?: number;
  breakPointSavePct?: number;
  netPointsWonPct?: number;
  totalWinners?: number;
  totalErrors?: number;
  winnerToUnforcedRatio?: number;
}

/** Default recent-form window. */
export const DEFAULT_RECENT_COUNT = 5;

const PCT_DP = 1;
const RATIO_DP = 2;

/** A fresh "nothing was entered" metric (never a shared mutable object). */
const noData = (): Metric => ({ value: null, sample: 0 });

function round(n: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

/** A usable count: a finite, non-negative number. Anything else is "missing". */
function isCount(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/** Percentage for one pair of counts. `null` when missing or divide-by-zero. */
function pctOf(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (!isCount(numerator) || !isCount(denominator) || denominator === 0) return null;
  return round((numerator / denominator) * 100, PCT_DP);
}

/** Ratio for one pair of counts. `null` when missing or divide-by-zero. */
function ratioOf(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (!isCount(numerator) || !isCount(denominator) || denominator === 0) return null;
  return round(numerator / denominator, RATIO_DP);
}

/** `null` → `undefined`, so JSON responses omit uncomputable fields. */
function orUndef(v: number | null): number | undefined {
  return v === null ? undefined : v;
}

/**
 * Pool a percentage across matches. A match contributes only when both counts
 * are present AND its denominator is > 0 — so "0 break points faced" is not
 * mistaken for "0% saved".
 */
function pooledPct(rows: readonly StatsMatchRow[], numKey: CountKey, denKey: CountKey): Metric {
  let numerator = 0;
  let denominator = 0;
  let sample = 0;
  for (const row of rows) {
    const n = row[numKey];
    const d = row[denKey];
    if (!isCount(n) || !isCount(d) || d === 0) continue;
    numerator += n;
    denominator += d;
    sample += 1;
  }
  if (sample === 0 || denominator === 0) return noData();
  return { value: round((numerator / denominator) * 100, PCT_DP), sample, won: numerator, total: denominator };
}

/** Pool a ratio (e.g. winners : unforced errors) the same way. */
function pooledRatio(rows: readonly StatsMatchRow[], numKey: CountKey, denKey: CountKey): Metric {
  let numerator = 0;
  let denominator = 0;
  let sample = 0;
  for (const row of rows) {
    const n = row[numKey];
    const d = row[denKey];
    if (!isCount(n) || !isCount(d) || d === 0) continue;
    numerator += n;
    denominator += d;
    sample += 1;
  }
  if (sample === 0 || denominator === 0) return noData();
  return { value: round(numerator / denominator, RATIO_DP), sample };
}

/** Total a count across matches. `null` when no match recorded it. */
function pooledSum(rows: readonly StatsMatchRow[], key: CountKey): Metric {
  let total = 0;
  let sample = 0;
  for (const row of rows) {
    const v = row[key];
    if (!isCount(v)) continue;
    total += v;
    sample += 1;
  }
  return sample === 0 ? noData() : { value: total, sample };
}

function toMillis(date: Date | string): number {
  const ms = date instanceof Date ? date.getTime() : Date.parse(date);
  return Number.isFinite(ms) ? ms : Number.NaN;
}

function toIso(date: Date | string): string | null {
  const ms = toMillis(date);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** Win/loss tallies for a set of rows — all `null` when nothing is recorded. */
function winLoss(rows: readonly StatsMatchRow[]): {
  resultsRecorded: number;
  wins: number | null;
  losses: number | null;
  winRatePct: number | null;
} {
  let wins = 0;
  let losses = 0;
  for (const row of rows) {
    const r = effectiveResult(row).result;
    if (r === "win") wins += 1;
    else if (r === "loss") losses += 1;
  }
  const resultsRecorded = wins + losses;
  if (resultsRecorded === 0) {
    return { resultsRecorded: 0, wins: null, losses: null, winRatePct: null };
  }
  return {
    resultsRecorded,
    wins,
    losses,
    winRatePct: round((wins / resultsRecorded) * 100, PCT_DP),
  };
}

function hasRacket(row: StatsMatchRow): row is StatsMatchRow & { racketItemId: string } {
  return typeof row.racketItemId === "string" && row.racketItemId.length > 0;
}

/** A recorded tension, or null. Anything non-finite is "not recorded". */
function tensionOf(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Group matches by racket AND tension. Crosses default to the mains value
 * when the stringing was a single-tension job (the API stores that as null),
 * so "24 kg" and "24/24 kg" are one row, not two.
 */
function racquetSplits(rows: readonly StatsMatchRow[]): RacquetSplit[] {
  const groups = new Map<string, { rows: StatsMatchRow[]; first: StatsMatchRow & { racketItemId: string } }>();
  for (const row of rows) {
    if (!hasRacket(row)) continue;
    const mains = tensionOf(row.tensionMainsKg);
    const crosses = mains === null ? null : (tensionOf(row.tensionCrossesKg) ?? mains);
    const key = `${row.racketItemId}|${mains ?? "?"}|${crosses ?? "?"}`;
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { rows: [row], first: row });
  }
  return [...groups.values()]
    .map(({ rows: groupRows, first }) => {
      const wl = winLoss(groupRows);
      const mains = tensionOf(first.tensionMainsKg);
      return {
        racketItemId: first.racketItemId,
        racketName: typeof first.racketName === "string" && first.racketName ? first.racketName : first.racketItemId,
        tensionMainsKg: mains,
        tensionCrossesKg: mains === null ? null : (tensionOf(first.tensionCrossesKg) ?? mains),
        matches: groupRows.length,
        resultsRecorded: wl.resultsRecorded,
        wins: wl.wins,
        losses: wl.losses,
        winRatePct: wl.winRatePct,
        firstServePct: pooledPct(groupRows, "firstServesIn", "firstServeAttempts"),
        unforcedErrors: pooledSum(groupRows, "unforcedErrors"),
        winnerToUnforcedRatio: pooledRatio(groupRows, "winners", "unforcedErrors"),
      };
    })
    .sort(
      (a, b) =>
        b.matches - a.matches ||
        a.racketName.localeCompare(b.racketName) ||
        (a.tensionMainsKg ?? Number.POSITIVE_INFINITY) - (b.tensionMainsKg ?? Number.POSITIVE_INFINITY),
    );
}

/**
 * Percentages for a single match. Every field is omitted when its inputs are
 * missing — the UI then renders "—" rather than a zero.
 */
export function computeMatchStats(row: StatsMatchRow): MatchComputedStats {
  const winners = row.winners;
  const forced = row.forcedErrors;
  const unforced = row.unforcedErrors;

  // A "total" needs BOTH halves. Adding only the counted half would imply the
  // other half was zero — exactly the kind of quiet fabrication banned here.
  const totalErrors = isCount(forced) && isCount(unforced) ? forced + unforced : null;

  return {
    firstServePct: orUndef(pctOf(row.firstServesIn, row.firstServeAttempts)),
    firstServeWonPct: orUndef(pctOf(row.firstServePointsWon, row.firstServesIn)),
    secondServeWonPct: orUndef(pctOf(row.secondServePointsWon, row.secondServePlayed)),
    returnPointsWonPct: orUndef(pctOf(row.returnPointsWon, row.returnPointsPlayed)),
    breakPointConversionPct: orUndef(pctOf(row.breakPointsConverted, row.breakPointsCreated)),
    breakPointSavePct: orUndef(pctOf(row.breakPointsSaved, row.breakPointsFaced)),
    netPointsWonPct: orUndef(pctOf(row.netPointsWon, row.netApproaches)),
    totalWinners: isCount(winners) ? winners : undefined,
    totalErrors: totalErrors === null ? undefined : totalErrors,
    winnerToUnforcedRatio: orUndef(ratioOf(winners, unforced)),
  };
}

/**
 * Aggregate a player's matches. Callers pass only rows they are authorized to
 * read — this module performs no authorization and no I/O.
 */
export function computeAggregateStats(
  rows: readonly StatsMatchRow[],
  options: { recentCount?: number } = {},
): AggregateMatchStats {
  const recentCount =
    isCount(options.recentCount) && options.recentCount > 0
      ? Math.floor(options.recentCount)
      : DEFAULT_RECENT_COUNT;

  const overall = winLoss(rows);

  // ── date range (rows with an unparseable date are simply not dated) ──
  const times = rows.map((r) => toMillis(r.date)).filter((ms) => Number.isFinite(ms));
  const firstMatchDate = times.length ? new Date(Math.min(...times)).toISOString() : null;
  const lastMatchDate = times.length ? new Date(Math.max(...times)).toISOString() : null;

  // ── per-surface splits, biggest sample first ──
  const bySurface = new Map<string, StatsMatchRow[]>();
  for (const row of rows) {
    const key = row.surface;
    const bucket = bySurface.get(key);
    if (bucket) bucket.push(row);
    else bySurface.set(key, [row]);
  }
  const surfaces: SurfaceSplit[] = [...bySurface.entries()]
    .map(([surface, surfaceRows]) => {
      const wl = winLoss(surfaceRows);
      return {
        surface,
        matches: surfaceRows.length,
        resultsRecorded: wl.resultsRecorded,
        wins: wl.wins,
        losses: wl.losses,
        winRatePct: wl.winRatePct,
      };
    })
    .sort((a, b) => b.matches - a.matches || a.surface.localeCompare(b.surface));

  // ── per racket-and-tension splits, biggest sample first ──
  const racquets = racquetSplits(rows);
  const matchesWithoutRacquet = rows.filter((r) => !hasRacket(r)).length;

  // ── recent form: newest first, undated rows last ──
  const sorted = [...rows].sort((a, b) => {
    const at = toMillis(a.date);
    const bt = toMillis(b.date);
    if (!Number.isFinite(at) && !Number.isFinite(bt)) return 0;
    if (!Number.isFinite(at)) return 1;
    if (!Number.isFinite(bt)) return -1;
    return bt - at;
  });
  const recentRows = sorted.slice(0, recentCount);
  const recentWl = winLoss(recentRows);
  const recentForm: RecentForm = {
    sampleSize: recentRows.length,
    wins: recentWl.wins,
    losses: recentWl.losses,
    winRatePct: recentWl.winRatePct,
    matches: recentRows.map((row) => ({
      id: row.id,
      date: toIso(row.date),
      surface: row.surface,
      ...effectiveResult(row),
    })),
  };

  return {
    matchesPlayed: rows.length,
    resultsRecorded: overall.resultsRecorded,
    wins: overall.wins,
    losses: overall.losses,
    winRatePct: overall.winRatePct,
    firstMatchDate,
    lastMatchDate,
    minimum: { results: TREND_MIN_RESULTS, points: TREND_MIN_POINTS, matches: TREND_MIN_MATCHES },
    record: computeRecord(rows),
    surfaces,
    racquets,
    matchesWithoutRacquet,
    serve: {
      firstServePct: pooledPct(rows, "firstServesIn", "firstServeAttempts"),
      firstServeWonPct: pooledPct(rows, "firstServePointsWon", "firstServesIn"),
      secondServeWonPct: pooledPct(rows, "secondServePointsWon", "secondServePlayed"),
      aces: pooledSum(rows, "aces"),
      doubleFaults: pooledSum(rows, "doubleFaults"),
    },
    returnGame: {
      returnPointsWonPct: pooledPct(rows, "returnPointsWon", "returnPointsPlayed"),
    },
    breakPoints: {
      conversionPct: pooledPct(rows, "breakPointsConverted", "breakPointsCreated"),
      savePct: pooledPct(rows, "breakPointsSaved", "breakPointsFaced"),
    },
    rally: {
      winners: pooledSum(rows, "winners"),
      forcedErrors: pooledSum(rows, "forcedErrors"),
      unforcedErrors: pooledSum(rows, "unforcedErrors"),
      winnerToUnforcedRatio: pooledRatio(rows, "winners", "unforcedErrors"),
      netPointsWonPct: pooledPct(rows, "netPointsWon", "netApproaches"),
    },
    recentForm,
  };
}

/** The honest zero-state: shape-complete, every metric null. */
export function emptyAggregateStats(): AggregateMatchStats {
  return computeAggregateStats([]);
}

// ── Trends: the same pooled figures, bucketed over calendar time ───────────
//
// A bucket's percentage is stated only when the bucket holds enough to state
// one; otherwise `value` is null and the counts say why. A run of buckets is a
// trend only when TREND_MIN_BUCKETS of them qualify. Each metric picks its own
// bucket size: months when enough months qualify, otherwise quarters.

export type TrendMetricId =
  | "winRatePct"
  | "gamesWonPct"
  | "firstServePct"
  | "firstServeWonPct"
  | "secondServeWonPct"
  | "returnPointsWonPct";

/** Win rate: matches with a recorded win or loss a bucket needs. */
export const TREND_MIN_RESULTS = 5;
/** Every other figure: games or points a bucket needs … */
export const TREND_MIN_POINTS = 40;
/** … from at least this many matches, so one long match is not "a month". */
export const TREND_MIN_MATCHES = 2;
/** Buckets with a stated value needed before the run is called a trend. */
export const TREND_MIN_BUCKETS = 3;

export type TrendGranularity = "month" | "quarter";
/** Longest run returned, counted back from the last bucket that has data. */
const TREND_SPAN: Record<TrendGranularity, number> = { month: 12, quarter: 8 };
const MONTHS_IN: Record<TrendGranularity, number> = { month: 1, quarter: 3 };

export interface TrendBucket {
  /** First day of the bucket, "yyyy-MM-dd". */
  start: string;
  /** Percentage, or null when the bucket is empty or below the minimum. */
  value: number | null;
  /** Matches that contributed. */
  matches: number;
  /** The two sides of the percentage: matches, games or points. */
  won: number;
  total: number;
}

export interface TrendSeries {
  metric: TrendMetricId;
  granularity: TrendGranularity;
  /** True when at least TREND_MIN_BUCKETS buckets have a value. */
  enough: boolean;
  /** Matches with the counts for this metric, whatever their date bucket. */
  matches: number;
  /** Oldest first, gaps included. Empty when the counts were never entered. */
  buckets: TrendBucket[];
}

export interface MatchTrends {
  minimum: { results: number; points: number; matches: number; buckets: number };
  series: TrendSeries[];
}

const fromCounts = (numKey: CountKey, denKey: CountKey) => (row: StatsMatchRow): [number, number] | null => {
  const n = row[numKey];
  const d = row[denKey];
  return isCount(n) && isCount(d) && d > 0 ? [n, d] : null;
};

/** One match's [won, total] for a metric, or null when it was not recorded. */
const TREND_READERS: Record<TrendMetricId, (row: StatsMatchRow) => [number, number] | null> = {
  winRatePct: (row) => {
    const r = effectiveResult(row).result;
    return r === null ? null : [r === "win" ? 1 : 0, 1];
  },
  gamesWonPct: (row) => {
    const games = gamesOf(row);
    return games && [games.won, games.total];
  },
  firstServePct: fromCounts("firstServesIn", "firstServeAttempts"),
  firstServeWonPct: fromCounts("firstServePointsWon", "firstServesIn"),
  secondServeWonPct: fromCounts("secondServePointsWon", "secondServePlayed"),
  returnPointsWonPct: fromCounts("returnPointsWon", "returnPointsPlayed"),
};

interface TrendEntry {
  /** Months since year 0, UTC — match dates are stored as UTC midnight. */
  month: number;
  won: number;
  total: number;
}

function bucketize(metric: TrendMetricId, entries: readonly TrendEntry[], granularity: TrendGranularity): TrendBucket[] {
  if (entries.length === 0) return [];
  const size = MONTHS_IN[granularity];
  const groups = new Map<number, { matches: number; won: number; total: number }>();
  for (const e of entries) {
    const key = Math.floor(e.month / size);
    const g = groups.get(key) ?? { matches: 0, won: 0, total: 0 };
    groups.set(key, { matches: g.matches + 1, won: g.won + e.won, total: g.total + e.total });
  }
  const last = Math.max(...groups.keys());
  const first = Math.max(Math.min(...groups.keys()), last - TREND_SPAN[granularity] + 1);
  const buckets: TrendBucket[] = [];
  for (let key = first; key <= last; key += 1) {
    const g = groups.get(key) ?? { matches: 0, won: 0, total: 0 };
    const enough =
      metric === "winRatePct"
        ? g.total >= TREND_MIN_RESULTS
        : g.total >= TREND_MIN_POINTS && g.matches >= TREND_MIN_MATCHES;
    const month = key * size;
    buckets.push({
      start: new Date(Date.UTC(Math.floor(month / 12), month % 12, 1)).toISOString().slice(0, 10),
      value: enough ? pctOf(g.won, g.total) : null,
      ...g,
    });
  }
  return buckets;
}

/**
 * Bucket a player's matches over time. Undated matches and matches dated after
 * tomorrow (a mistyped year would otherwise move the whole window) are left out.
 */
export function computeMatchTrends(rows: readonly StatsMatchRow[], now: Date): MatchTrends {
  const latest = now.getTime() + 24 * 60 * 60 * 1000;
  const dated = rows.filter((r) => toMillis(r.date) <= latest); // NaN compares false

  const series = (Object.keys(TREND_READERS) as TrendMetricId[]).map((metric): TrendSeries => {
    const entries: TrendEntry[] = [];
    for (const row of dated) {
      const pair = TREND_READERS[metric](row);
      if (!pair) continue;
      const d = new Date(row.date);
      entries.push({ month: d.getUTCFullYear() * 12 + d.getUTCMonth(), won: pair[0], total: pair[1] });
    }
    const enough = (b: TrendBucket[]) => b.filter((x) => x.value !== null).length >= TREND_MIN_BUCKETS;
    const months = bucketize(metric, entries, "month");
    const byMonth = enough(months);
    const buckets = byMonth ? months : bucketize(metric, entries, "quarter");
    return {
      metric,
      granularity: byMonth ? "month" : "quarter",
      enough: byMonth || enough(buckets),
      matches: entries.length,
      buckets,
    };
  });

  return {
    minimum: {
      results: TREND_MIN_RESULTS,
      points: TREND_MIN_POINTS,
      matches: TREND_MIN_MATCHES,
      buckets: TREND_MIN_BUCKETS,
    },
    series,
  };
}
