// ============================================================
// TennisAI — The record: what a player has from the first match (PURE, no I/O)
//
// Plain counts read off the set scores: sets, games, tie-breaks, deciding sets,
// and who was played. No percentage is computed here, so there is no minimum:
// one match gives a true record of one match.
// ============================================================

import {
  decidingSet,
  effectiveResult,
  isFinishedSet,
  isMatchTieBreak,
  isTieBreakSet,
  type SetScore,
} from "./setRules";

/** Won out of total, and how many matches that came from. All 0 when none was played. */
export interface Tally {
  won: number;
  total: number;
  matches: number;
}

export interface OpponentRecord {
  opponentId: string;
  name: string;
  matches: number;
  /** Matches among them with a result, recorded or read from the score. */
  resultsRecorded: number;
  wins: number;
  /** ISO, or null when no date could be read. */
  lastPlayed: string | null;
}

export interface MatchRecord {
  /** Finished sets only; a match tie-break counts as the set it replaced. */
  sets: Tally;
  /** Every game on a scoreline, finished set or not. Match tie-breaks are not games. */
  games: Tally;
  tieBreaks: Tally;
  decidingSets: Tally;
  /** Results nobody picked, read from a finished score. */
  resultsFromScore: number;
  /** Most recently played first — never ranked. Matches with no opponent are left out. */
  opponents: OpponentRecord[];
}

export interface RecordRow {
  date: Date | string;
  result?: string | null;
  scoreSets?: readonly SetScore[];
  opponentId?: string | null;
  opponentName?: string | null;
}

const usable = (s: SetScore) =>
  Number.isFinite(s.player) && Number.isFinite(s.opponent) && s.player >= 0 && s.opponent >= 0;

/** Games won and played in one match, or null when the score holds none. */
export function gamesOf(row: Pick<RecordRow, "scoreSets">): { won: number; total: number } | null {
  let won = 0;
  let total = 0;
  (row.scoreSets ?? []).forEach((s, i) => {
    if (!usable(s) || isMatchTieBreak(s, i)) return;
    won += s.player;
    total += s.player + s.opponent;
  });
  return total > 0 ? { won, total } : null;
}

const countSets = (sets: readonly SetScore[]) => ({
  won: sets.filter((s) => s.player > s.opponent).length,
  total: sets.length,
});

function tally(rows: readonly RecordRow[], read: (row: RecordRow) => { won: number; total: number } | null): Tally {
  const out: Tally = { won: 0, total: 0, matches: 0 };
  for (const row of rows) {
    const one = read(row);
    if (!one || one.total === 0) continue;
    out.won += one.won;
    out.total += one.total;
    out.matches += 1;
  }
  return out;
}

function opponentsOf(rows: readonly RecordRow[]): OpponentRecord[] {
  const byId = new Map<string, OpponentRecord>();
  for (const row of rows) {
    if (!row.opponentId || !row.opponentName) continue;
    const entry = byId.get(row.opponentId) ?? {
      opponentId: row.opponentId,
      name: row.opponentName,
      matches: 0,
      resultsRecorded: 0,
      wins: 0,
      lastPlayed: null,
    };
    const { result } = effectiveResult(row);
    const ms = new Date(row.date).getTime();
    const iso = Number.isFinite(ms) ? new Date(ms).toISOString() : null;
    entry.matches += 1;
    if (result) entry.resultsRecorded += 1;
    if (result === "win") entry.wins += 1;
    if (iso && (!entry.lastPlayed || iso > entry.lastPlayed)) entry.lastPlayed = iso;
    byId.set(row.opponentId, entry);
  }
  return [...byId.values()].sort(
    (a, b) => (b.lastPlayed ?? "").localeCompare(a.lastPlayed ?? "") || a.name.localeCompare(b.name),
  );
}

export function computeRecord(rows: readonly RecordRow[]): MatchRecord {
  const setsOf = (row: RecordRow) => (row.scoreSets ?? []).filter(usable);
  return {
    sets: tally(rows, (row) => countSets(setsOf(row).filter(isFinishedSet))),
    games: tally(rows, gamesOf),
    tieBreaks: tally(rows, (row) => countSets(setsOf(row).filter(isTieBreakSet))),
    decidingSets: tally(rows, (row) => {
      const last = decidingSet(setsOf(row));
      return last ? countSets([last]) : null;
    }),
    resultsFromScore: rows.filter((row) => effectiveResult(row).fromScore).length,
    opponents: opponentsOf(rows),
  };
}
