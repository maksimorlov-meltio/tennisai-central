/** Splits dated things into what is still to come (soonest first) and what is over (latest first). */
export function splitByTime<T extends { startDate: string; endDate: string }>(items: T[], now = new Date()) {
  const upcoming = items
    .filter((i) => new Date(i.endDate) >= now)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = items
    .filter((i) => new Date(i.endDate) < now)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  return { upcoming, past };
}

/** Anything that overlaps the seven days starting today. */
export function inNextWeek<T extends { startDate: string; endDate: string }>(items: T[], now = new Date()) {
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 7);
  return items
    .filter((i) => new Date(i.endDate) >= from && new Date(i.startDate) < to)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}
