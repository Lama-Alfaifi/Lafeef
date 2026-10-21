export interface DayCell { date: Date; key: string; inMonth: boolean }

const pad = (n: number) => String(n).padStart(2, "0");

/** Local-time day key, e.g. "2026-10-05" (the user's own calendar day, not UTC). */
export function dayKey(input: number | Date): string {
  const d = typeof input === "number" ? new Date(input) : input;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Weeks (Sunday first) covering the month; days outside it are included so every row has 7 cells. */
export function monthGrid(year: number, month: number): DayCell[][] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const weeks: DayCell[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: DayCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
      week.push({ date, key: dayKey(date), inMonth: date.getMonth() === month });
    }
    if (w >= 4 && week.every((c) => !c.inMonth)) break; // skip a fully empty trailing row
    weeks.push(week);
  }
  return weeks;
}

/** Items grouped by local calendar day. */
export function groupByDay<T>(items: readonly T[], getMs: (item: T) => number): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const key = dayKey(getMs(item));
    out.set(key, [...(out.get(key) ?? []), item]);
  }
  return out;
}

/** Upcoming (soonest first) and past (most recent first), split at `now`. An item starting exactly now is upcoming. */
export function partitionByTime<T>(items: readonly T[], getMs: (item: T) => number, now: number): { upcoming: T[]; past: T[] } {
  const upcoming = items.filter((i) => getMs(i) >= now).sort((a, b) => getMs(a) - getMs(b));
  const past = items.filter((i) => getMs(i) < now).sort((a, b) => getMs(b) - getMs(a));
  return { upcoming, past };
}