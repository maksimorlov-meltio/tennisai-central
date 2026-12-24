import { describe, expect, it } from "vitest";
import { computeFocus, type FocusInput, type MatchFact, type SessionFact } from "./engine";

const NOW = new Date("2026-12-24T12:00:00.000Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

const match = (days: number, result: "win" | "loss" | null, tags: string[] = [], sets = 2): MatchFact => ({
  date: ago(days),
  createdAt: ago(days),
  result,
  format: "best_of_3",
  sets,
  issues: tags.map((tag) => ({ tag, createdAt: ago(days) })),
});

const session = (days: number, over: Partial<SessionFact> = {}): SessionFact => ({
  endDate: ago(days),
  visible: true,
  attendance: null,
  checkIn: null,
  ...over,
});
const checkIn = (energy: number, tags: string[] = []) => ({ energy, feeling: "okay", tags });

const set = (hours: number | null, retired?: string) => ({
  strungAt: ago(retired ? 100 : 5),
  retiredAt: retired ? ago(50) : null,
  retiredReason: retired ?? null,
  hoursPlayed: hours,
});
const dueRacket = (hours = 21) => ({ label: "Blade", history: [set(12, "broke"), set(12, "dead"), set(hours)] });

const input = (over: Partial<FocusInput> = {}): FocusInput => ({
  now: NOW,
  matches: [],
  sessions: [],
  rackets: [],
  nextTournamentStart: null,
  ...over,
});
const codes = (i: FocusInput, audience: "player" | "coach" = "player") => computeFocus(i, audience).items.map((x) => x.code);
const item = (i: FocusInput, code: string, audience: "player" | "coach" = "player") =>
  computeFocus(i, audience).items.find((x) => x.code === code);

describe("too little data", () => {
  it("says nothing, and names what to log next", () => {
    const out = computeFocus(input(), "player");
    expect(out.status).toBe("too_little_data");
    expect(out.items).toEqual([]);
    expect(out.missing.map((m) => m.code)).toEqual(["match_results", "sessions", "string_hours", "tournament"]);
  });

  it("two lost matches are not a pattern", () => {
    const out = computeFocus(input({ matches: [match(1, "loss", ["serve"]), match(2, "loss", ["serve"])] }), "player");
    expect(out.items).toEqual([]);
    expect(out.status).toBe("too_little_data");
  });

  it("enough data and nothing recurring is said as that, not filled", () => {
    const out = computeFocus(input({ matches: [match(1, "win"), match(2, "win"), match(3, "loss", ["net"])] }), "player");
    expect(out).toMatchObject({ status: "nothing_stands_out", items: [] });
  });

  it("asks for tags on untagged losses and for check-ins on unanswered sessions", () => {
    const out = computeFocus(
      input({ matches: [match(1, "loss"), match(2, "loss", ["net"]), match(3, "win")], sessions: [session(1), session(2), session(3)] }),
      "player",
    );
    expect(out.missing).toContainEqual({ code: "loss_tags", counts: { untagged: 1, of: 2 } });
    expect(out.missing).toContainEqual({ code: "checkins", counts: { done: 0, of: 3 } });
  });
});

describe("repeated_issue", () => {
  const losses = (tagged: number, of: number) =>
    input({ matches: Array.from({ length: of }, (_, i) => match(i + 1, "loss", i < tagged ? ["serve"] : [])) });

  it("counts the losses the tag was on, against all recent losses", () => {
    expect(item(losses(4, 6), "repeated_issue")).toEqual({
      code: "repeated_issue",
      tag: "serve",
      confidence: "medium",
      counts: { tagged: 4, of: 6 },
    });
  });

  it("needs three losses, three tags and half of the losses", () => {
    expect(codes(losses(2, 3))).not.toContain("repeated_issue");
    expect(item(losses(3, 3), "repeated_issue")?.confidence).toBe("low");
    expect(item(losses(5, 5), "repeated_issue")?.confidence).toBe("high");
    expect(codes(losses(3, 7))).toContain("repeated_issue"); // the newest six are read
  });

  it("ignores wins, old matches, future matches and unknown tags, and tags once per match", () => {
    const matches = [
      match(1, "win", ["serve"]),
      match(2, "win", ["serve"]),
      match(3, "win", ["serve"]),
      match(200, "loss", ["serve"]),
      match(-2, "loss", ["serve"]),
      match(4, "loss", ["knee", "serve", "serve"]),
      match(5, "loss", ["knee"]),
      match(6, "loss", ["knee"]),
    ];
    expect(codes(input({ matches }))).toEqual([]);
  });

  it("shows at most the two most frequent tags", () => {
    const matches = [1, 2, 3, 4].map((d) => match(d, "loss", ["net", "return", ...(d < 4 ? ["serve"] : [])]));
    expect(computeFocus(input({ matches }), "player").items.map((i) => i.tag)).toEqual(["return", "net"]);
  });
});

describe("deciding_sets_lost", () => {
  it("lost 3 of the last 4 deciding sets", () => {
    const matches = [match(1, "loss", [], 3), match(2, "win", [], 3), match(3, "loss", [], 3), match(4, "loss", [], 3), match(5, "loss", [], 3)];
    expect(item(input({ matches }), "deciding_sets_lost")).toMatchObject({ counts: { lost: 3, of: 4 }, confidence: "low" });
  });

  it("straight sets are not deciders, and two of three is not enough", () => {
    expect(codes(input({ matches: [1, 2, 3, 4].map((d) => match(d, "loss")) }))).not.toContain("deciding_sets_lost");
    const two = [match(1, "loss", [], 3), match(2, "loss", [], 3), match(3, "win", [], 3)];
    expect(codes(input({ matches: two }))).not.toContain("deciding_sets_lost");
  });
});

describe("check-in rules", () => {
  it("low_energy: three of the last five", () => {
    const sessions = [session(1, { checkIn: checkIn(2) }), session(2, { checkIn: checkIn(4, ["Felt tired"]) }), session(3, { checkIn: checkIn(4, ["Too hard"]) }), session(4, { checkIn: checkIn(5) })];
    expect(item(input({ sessions }), "low_energy")).toMatchObject({ counts: { low: 3, of: 4 }, confidence: "medium" });
  });

  it("low_energy: not from two, and not from check-ins older than 30 days", () => {
    expect(codes(input({ sessions: [1, 2].map((d) => session(d, { checkIn: checkIn(1) })) }))).toEqual([]);
    expect(codes(input({ sessions: [31, 32, 33].map((d) => session(d, { checkIn: checkIn(1) })) }))).not.toContain("low_energy");
  });

  it("session_unclear: two answers asking for another go", () => {
    const sessions = [session(1, { checkIn: checkIn(4, ["Felt confused"]) }), session(2, { checkIn: checkIn(4, ["Need more practice"]) })];
    expect(item(input({ sessions }), "session_unclear")).toMatchObject({ counts: { count: 2, of: 2 }, confidence: "low" });
  });

  it("reads nothing from a session this reader may not see", () => {
    const sessions = [1, 2, 3].map((d) => session(d, { visible: false, checkIn: checkIn(1, ["Felt confused"]), attendance: "absent" }));
    expect(codes(input({ sessions }), "coach")).toEqual([]);
  });
});

describe("missed_sessions", () => {
  const sessions = [session(1, { attendance: "absent" }), session(2, { attendance: "absent" }), session(3, { attendance: "present" }), session(4, { attendance: "excused" })];

  it("is told to the coach", () => {
    expect(item(input({ sessions }), "missed_sessions", "coach")).toMatchObject({ counts: { absent: 2, of: 3 }, confidence: "medium" });
  });

  it("is never told to the player", () => {
    expect(codes(input({ sessions }), "player")).not.toContain("missed_sessions");
  });

  it("needs three marked sessions", () => {
    expect(codes(input({ sessions: sessions.slice(0, 2) }), "coach")).not.toContain("missed_sessions");
  });
});

describe("restring_due", () => {
  it("counts the hours past when earlier sets ran out", () => {
    expect(item(input({ rackets: [dueRacket()] }), "restring_due")).toEqual({
      code: "restring_due",
      confidence: "low",
      counts: { hours: 21, dueAt: 12, over: 9, jobs: 2 },
      racket: "Blade",
    });
  });

  it("is silent when not due, without hours, or with one finished set", () => {
    expect(codes(input({ rackets: [dueRacket(11)] }))).toEqual([]);
    expect(codes(input({ rackets: [{ label: "B", history: [set(12, "broke"), set(12, "dead"), set(null)] }] }))).toEqual([]);
    expect(codes(input({ rackets: [{ label: "B", history: [set(12, "broke"), set(30)] }] }))).toEqual([]);
  });

  it("goes first when a tournament is within 14 days, after the match patterns otherwise", () => {
    const matches = [1, 2, 3].map((d) => match(d, "loss", ["serve"]));
    const soon = input({ matches, rackets: [dueRacket()], nextTournamentStart: ago(-6) });
    expect(codes(soon)).toEqual(["restring_due", "repeated_issue"]);
    expect(item(soon, "restring_due")?.counts.daysToTournament).toBe(6);
    expect(codes(input({ matches, rackets: [dueRacket()], nextTournamentStart: ago(-40) }))).toEqual(["repeated_issue", "restring_due"]);
  });
});

describe("session_gap", () => {
  it("days since the last session on record", () => {
    expect(item(input({ sessions: [session(12)] }), "session_gap")).toMatchObject({ counts: { days: 12 } });
  });

  it("is silent under ten days, with no history, and skips sessions marked absent", () => {
    expect(codes(input({ sessions: [session(9)] }))).toEqual([]);
    expect(codes(input())).toEqual([]);
    expect(item(input({ sessions: [session(1, { attendance: "absent" }), session(15)] }), "session_gap")?.counts.days).toBe(15);
  });
});

describe("the cap", () => {
  it("returns at most three, by priority", () => {
    const matches = [1, 2, 3].map((d) => match(d, "loss", ["serve", "return"], 3));
    const sessions = [1, 2, 3].map((d) => session(d, { checkIn: checkIn(1) }));
    expect(codes(input({ matches, sessions, rackets: [dueRacket()] }))).toEqual(["repeated_issue", "repeated_issue", "deciding_sets_lost"]);
  });
});
