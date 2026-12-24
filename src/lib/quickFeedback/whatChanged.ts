// ============================================================================
// "What did that change?" — the lines shown after a quick save.
//
// Pure: no React, no fetch, no clock. Every line is derived from the player's
// (or coach's) own stored rows plus the row just saved. A list that could not
// be loaded is `undefined`, and nothing is said about it: an unknown history
// must never read as "your first".
//
// Wording rules for a 13-17 audience: state what is there, or what the next
// entry unlocks. A streak is mentioned when it exists and never when it broke.
// Nobody is compared with anybody else.
// ============================================================================
import { differenceInCalendarDays, differenceInCalendarWeeks, format } from "date-fns";
import { feedbackBy } from "@/lib/roster/playerFile";
import { attendedSessions } from "@/lib/sessionCheckIn";
import type {
  FinanceEntry,
  FinanceSummary,
  Match,
  PlayerTournament,
  StringSetup,
  TrainingSession,
} from "@/types";

/** How many finished sets are needed before "yours usually last" is said. */
export const MIN_FINISHED_SETS = 2;

export interface ChangeLine {
  /** Key under `quickSaved.msg`. */
  code: string;
  /** Plain ICU variables. `surface`, `category` and `month` are codes the view translates. */
  vars?: Record<string, string | number>;
  /** Amounts, formatted by the view in their own currency. Never converted. */
  money?: Record<string, { amount: number; currency: string }>;
}

/** The calendar day of a stored date, as local midnight. */
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);

const withSaved = <T extends { id?: string }>(rows: readonly T[], saved: T): T[] => [
  ...rows.filter((r) => !saved.id || r.id !== saved.id),
  saved,
];

/** Consecutive weeks (Monday start), ending with this one, that hold a date. */
export function weekStreak(dates: readonly Date[], now: Date): number {
  const weeks = new Set(dates.map((d) => differenceInCalendarWeeks(now, d, { weekStartsOn: 1 })));
  let n = 0;
  while (weeks.has(n)) n += 1;
  return n;
}

export function nextTournament(entries: readonly PlayerTournament[] | undefined, now: Date): ChangeLine | null {
  const next = (entries ?? [])
    .filter((e) => e.status !== "withdrawn" && e.status !== "played")
    .map((e) => ({ name: e.tournament.name, days: differenceInCalendarDays(day(e.tournament.startDate), now) }))
    .filter((e) => e.days >= 0)
    .sort((a, b) => a.days - b.days)[0];
  if (!next) return null;
  // Separate keys: the app's plural format cannot carry a name inside a branch.
  const code = next.days === 0 ? "tournamentToday" : next.days === 1 ? "tournamentTomorrow" : "tournamentDays";
  return { code, vars: { name: next.name, days: next.days } };
}

const compact = (lines: Array<ChangeLine | null>): ChangeLine[] => lines.filter((l): l is ChangeLine => l !== null);

export function matchChanges(input: {
  now: Date;
  saved: Match;
  matches?: readonly Match[];
  tournaments?: readonly PlayerTournament[];
}): ChangeLine[] {
  const { now, saved, matches, tournaments } = input;
  const lines: Array<ChangeLine | null> = [];
  if (matches) {
    const all = withSaved<Match>(matches, saved);
    const surface = saved.surface;
    if (all.length === 1) {
      lines.push({ code: "matchFirst", vars: { surface } });
    } else {
      lines.push({ code: "matchCount", vars: { count: all.length } });
      const decided = all.filter((m) => m.surface === surface && (m.result === "win" || m.result === "loss"));
      lines.push(
        decided.length >= 2
          ? {
              code: "surfaceRecord",
              vars: { surface, total: decided.length, wins: decided.filter((m) => m.result === "win").length },
            }
          : { code: "surfaceUnlock", vars: { surface, more: 2 - decided.length } },
      );
    }
    const weeks = weekStreak(all.map((m) => day(m.date)), now);
    if (weeks >= 2) lines.push({ code: "matchStreak", vars: { weeks } });
  }
  lines.push(nextTournament(tournaments, now));
  return compact(lines);
}

export function expenseChanges(input: {
  now: Date;
  saved: FinanceEntry;
  entries?: readonly FinanceEntry[];
  summary?: FinanceSummary;
  tournaments?: readonly PlayerTournament[];
}): ChangeLine[] {
  const { now, saved, entries, summary, tournaments } = input;
  const lines: Array<ChangeLine | null> = [];
  const currency = saved.currency;
  if (entries) {
    const spent = withSaved<FinanceEntry>(entries, saved).filter((e) => (e.kind ?? "expense") === "expense");
    const total = (rows: FinanceEntry[]) => Math.round(rows.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    const month = saved.date.slice(0, 7);
    const inMonth = spent.filter((e) => e.currency === currency && e.date.slice(0, 7) === month);
    if (spent.length === 1) {
      lines.push({ code: "expenseFirst" });
    } else {
      lines.push({
        code: month === format(now, "yyyy-MM") ? "thisMonth" : "otherMonth",
        vars: { month },
        money: { total: { amount: total(inMonth), currency } },
      });
    }
    if (saved.tournamentId) {
      const name = tournaments?.find((t) => t.tournamentId === saved.tournamentId)?.tournament.name;
      const rows = spent.filter((e) => e.currency === currency && e.tournamentId === saved.tournamentId);
      if (name) {
        lines.push({ code: "tournamentTotal", vars: { name }, money: { total: { amount: total(rows), currency } } });
      }
    }
  }
  if (summary) {
    const budget = summary.budget;
    if (!budget) {
      lines.push({ code: "noBudget" });
    } else if (budget.currency === currency) {
      // The server's season figures; a line is only quoted when the player planned it.
      const line = budget.progress.find((l) => l.category === saved.category);
      if (line && line.planned > 0) {
        lines.push({
          code: "budgetLine",
          vars: { category: saved.category },
          money: { spent: { amount: line.spent, currency }, planned: { amount: line.planned, currency } },
        });
      }
    }
  }
  lines.push(nextTournament(tournaments, now));
  return compact(lines);
}

/** Hours of the player's own scheduled training in [from, to). Cancelled and missed sessions do not count. */
export function trainingHoursBetween(
  trainings: readonly TrainingSession[],
  playerId: string,
  from: string,
  to: string,
  now: Date,
): number {
  const start = day(from);
  const end = day(to);
  const ms = trainings.reduce((sum, s) => {
    const begins = new Date(s.startDate);
    if (begins < start || begins >= end || begins > now || s.status === "cancelled") return sum;
    const mine = s.attendance?.find((a) => a.playerId === playerId)?.status;
    if (mine === "absent" || mine === "excused") return sum;
    return sum + Math.max(0, new Date(s.endDate).getTime() - begins.getTime());
  }, 0);
  return Math.round(ms / 3_600_000);
}

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
};

export function stringChanges(input: {
  now: Date;
  playerId: string;
  saved: StringSetup;
  /** The set this job took out of the frame, when there was one. */
  previous?: StringSetup | null;
  setups?: readonly StringSetup[];
  trainings?: readonly TrainingSession[];
  tournaments?: readonly PlayerTournament[];
}): ChangeLine[] {
  const { now, playerId, saved, previous, setups, trainings, tournaments } = input;
  const lines: Array<ChangeLine | null> = [];
  if (!previous) {
    if (setups && !setups.some((s) => s.id !== saved.id && s.racketItemId === saved.racketItemId)) {
      lines.push({ code: "stringFirst" });
    }
  } else {
    const out = saved.strungAt;
    const finished = (setups ?? []).filter(
      (s): s is StringSetup & { retiredAt: string } =>
        Boolean(s.retiredAt) && s.id !== previous.id && s.id !== saved.id,
    );
    const days = (from: string, to: string) => differenceInCalendarDays(day(to), day(from));
    const hours = trainings ? trainingHoursBetween(trainings, playerId, previous.strungAt, out, now) : 0;
    const pastHours = trainings
      ? finished.map((s) => trainingHoursBetween(trainings, playerId, s.strungAt, s.retiredAt, now)).filter((h) => h > 0)
      : [];
    if (hours > 0 && pastHours.length >= MIN_FINISHED_SETS) {
      lines.push({ code: "lifeHours", vars: { hours, usual: median(pastHours) } });
    } else if (setups) {
      const age = Math.max(0, days(previous.strungAt, out));
      const pastDays = finished.map((s) => days(s.strungAt, s.retiredAt)).filter((d) => d >= 0);
      lines.push(
        pastDays.length >= MIN_FINISHED_SETS
          ? { code: "lifeDays", vars: { days: age, usual: median(pastDays) } }
          : { code: "lifeUnlock", vars: { days: age, more: MIN_FINISHED_SETS - pastDays.length } },
      );
    }
  }
  lines.push(nextTournament(tournaments, now));
  return compact(lines);
}

/** The coach's quick session: what it did to the week with this player or team. */
export function trainingChanges(input: {
  now: Date;
  saved: TrainingSession;
  name: string;
  trainings?: readonly TrainingSession[];
}): ChangeLine[] {
  const { now, saved, name, trainings } = input;
  if (!trainings) return [];
  const who = new Set(saved.playerIds);
  const same = withSaved<TrainingSession>(trainings, saved).filter(
    (s) =>
      s.status !== "cancelled" &&
      (saved.teamId ? s.teamId === saved.teamId : !s.teamId && s.playerIds.some((id) => who.has(id))),
  );
  const thisWeek = same.filter((s) => differenceInCalendarWeeks(now, new Date(s.startDate), { weekStartsOn: 1 }) === 0);
  const lines: ChangeLine[] = [];
  if (same.length === 1) lines.push({ code: "sessionFirst", vars: { name } });
  else if (thisWeek.length > 0) lines.push({ code: "sessionsThisWeek", vars: { name, count: thisWeek.length } });
  const weeks = weekStreak(same.map((s) => new Date(s.startDate)).filter((d) => d <= now), now);
  if (weeks >= 2) lines.push({ code: "sessionStreak", vars: { name, weeks } });
  return lines;
}

/** How many of the player's own check-ins are set side by side. */
export const RECENT_CHECKINS = 5;

export function checkInChanges(input: {
  now: Date;
  playerId: string;
  saved: TrainingSession;
  trainings?: readonly TrainingSession[];
  tournaments?: readonly PlayerTournament[];
}): ChangeLine[] {
  const { now, playerId, saved, trainings, tournaments } = input;
  const lines: Array<ChangeLine | null> = [];
  if (trainings) {
    const mine = attendedSessions(playerId, withSaved<TrainingSession>(trainings, saved), now);
    const thisWeek = mine.filter(
      (s) => differenceInCalendarWeeks(now, new Date(s.startDate), { weekStartsOn: 1 }) === 0,
    ).length;
    if (thisWeek > 0) lines.push({ code: "mySessionsThisWeek", vars: { count: thisWeek } });
    // Newest first. Only check-ins signed by this player count as theirs.
    const checked = mine.filter((s) => feedbackBy(playerId, s));
    if (checked.length === 1) {
      lines.push({ code: "checkInFirst" });
    } else if (checked.length > 1) {
      const recent = checked.slice(0, RECENT_CHECKINS).reverse();
      const levels = recent.map((s) => feedbackBy(playerId, s)!.energyLevel).join(" · ");
      lines.push({ code: "checkInEnergy", vars: { count: recent.length, levels } });
    }
    const weeks = weekStreak(checked.map((s) => new Date(s.startDate)), now);
    if (weeks >= 2) lines.push({ code: "checkInStreak", vars: { weeks } });
  }
  lines.push(nextTournament(tournaments, now));
  return compact(lines);
}
