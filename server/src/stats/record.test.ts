// The record and the score rules behind it: true from one match, silent about
// what the score does not say.
import { describe, expect, it } from "vitest";
import { computeAggregateStats, type StatsMatchRow } from "./compute";
import { computeRecord, type RecordRow } from "./record";
import { effectiveResult, readScoreSets, resultFromSets } from "./setRules";

const sets = (score: string) =>
  score === ""
    ? []
    : score.split(" ").map((s) => {
        const [player, opponent] = s.split("-").map(Number);
        return { player, opponent };
      });

describe("resultFromSets — same table as the client's setScores.test.ts", () => {
  it.each([
    ["6-4 6-3", "win"],
    ["6-4 3-6 10-8", "win"],
    ["6-4 3-6 0-1", "loss"],
    ["6-7 5-7", "loss"],
    ["4-1 4-2", "win"],
    ["8-5", "win"],
    ["7-9", "loss"],
  ])("reads %s as a %s", (score, expected) => expect(resultFromSets(sets(score))).toBe(expected));

  it.each(["", "6-4 4-6", "3-2", "5-4", "6-5", "5-2", "6-6", "1-0", "6-4 2-1"])("does not guess from '%s'", (score) =>
    expect(resultFromSets(sets(score))).toBeNull(),
  );
});

describe("effectiveResult", () => {
  it("keeps a recorded result even against the score, and marks one read from it", () => {
    expect(effectiveResult({ result: "loss", scoreSets: sets("6-4 6-4") })).toEqual({ result: "loss", fromScore: false });
    expect(effectiveResult({ result: null, scoreSets: sets("6-4 6-4") })).toEqual({ result: "win", fromScore: true });
    expect(effectiveResult({ result: null, scoreSets: sets("6-4 1-0") })).toEqual({ result: null, fromScore: false });
    expect(effectiveResult({})).toEqual({ result: null, fromScore: false });
  });
});

describe("readScoreSets", () => {
  it("skips anything that is not a set", () => {
    expect(readScoreSets([{ player: 6, opponent: 4, tiebreak: 7 }, null, "6-4", { player: "6", opponent: 4 }])).toEqual([
      { player: 6, opponent: 4 },
    ]);
    expect(readScoreSets("nope")).toEqual([]);
  });
});

describe("computeRecord", () => {
  let day = 0;
  const match = (score: string, extra: Partial<RecordRow> = {}): RecordRow => ({
    date: new Date(Date.UTC(2026, 0, (day += 1))),
    scoreSets: sets(score),
    ...extra,
  });
  const none = { won: 0, total: 0, matches: 0 };

  it("is all zero with no matches", () => {
    expect(computeRecord([])).toEqual({
      sets: none, games: none, tieBreaks: none, decidingSets: none, resultsFromScore: 0, opponents: [],
    });
  });

  it("is complete from one match", () => {
    expect(computeRecord([match("7-6 3-6 6-4")])).toMatchObject({
      sets: { won: 2, total: 3, matches: 1 },
      games: { won: 16, total: 32, matches: 1 },
      tieBreaks: { won: 1, total: 1, matches: 1 },
      decidingSets: { won: 1, total: 1, matches: 1 },
      resultsFromScore: 1,
    });
  });

  it("counts a match tie-break as a set, a tie-break and a decider, never as games", () => {
    for (const decider of ["8-10", "0-1"]) {
      expect(computeRecord([match(`6-4 3-6 ${decider}`)])).toMatchObject({
        sets: { won: 1, total: 3 },
        games: { won: 9, total: 19 },
        tieBreaks: { won: 0, total: 1 },
        decidingSets: { won: 0, total: 1 },
      });
    }
  });

  it("counts a retirement's games but not its unfinished set, and never a decider", () => {
    expect(computeRecord([match("6-4 4-6 2-1", { result: "win" })])).toMatchObject({
      sets: { won: 1, total: 2 },
      games: { won: 12, total: 23 },
      decidingSets: none,
      resultsFromScore: 0,
    });
  });

  it("does not call a straight-sets or single-set match decided in the last set", () => {
    expect(computeRecord([match("6-4 6-4"), match("8-5"), match("6-1 6-1 6-1")]).decidingSets).toEqual(none);
  });

  it("does not count a set still on 6-6 as a tie-break", () => {
    expect(computeRecord([match("6-6")])).toMatchObject({ sets: none, tieBreaks: none, games: { won: 6, total: 12 } });
  });

  it("lists opponents by last played, with only known results counted", () => {
    const ana = { opponentId: "o1", opponentName: "Ana" };
    const { opponents } = computeRecord([
      match("6-4 6-4", ana),
      match("6-4 6-4", { opponentId: "o2", opponentName: "Bea" }),
      match("6-4 3-3", ana),
      match("6-0 6-0"),
    ]);
    expect(opponents.map((o) => [o.name, o.matches, o.resultsRecorded, o.wins])).toEqual([["Ana", 2, 1, 1], ["Bea", 1, 1, 1]]);
  });
});

describe("computeAggregateStats with results read from the score", () => {
  const row = (id: string, score: string, result: string | null = null): StatsMatchRow => ({
    id, date: "2026-05-01T00:00:00.000Z", surface: "clay", result, scoreSets: sets(score),
  });

  it("counts them everywhere, marks them, and leaves an unfinished score out", () => {
    const stats = computeAggregateStats([row("a", "6-4 6-3"), row("b", "4-6 2-6"), row("c", "6-4 2-2"), row("d", "6-0 6-0", "loss")]);
    expect(stats).toMatchObject({ matchesPlayed: 4, resultsRecorded: 3, wins: 1, losses: 2 });
    expect(stats.record.resultsFromScore).toBe(2);
    expect(stats.surfaces[0]).toMatchObject({ resultsRecorded: 3, wins: 1 });
    expect(stats.recentForm.matches.map((m) => [m.id, m.result, m.fromScore])).toEqual([
      ["a", "win", true], ["b", "loss", true], ["c", null, false], ["d", "loss", false],
    ]);
    expect(stats.minimum).toEqual({ results: 5, points: 40, matches: 2 });
  });
});
