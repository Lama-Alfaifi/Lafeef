/** ISO-8601 week id such as "2026-W40" (weeks start Monday, UTC-based). */
export function getIsoWeekId(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7; // Mon=1 ... Sun=7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Thursday of this week decides the year
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Week id of the week before the one containing `date`. */
export function getPreviousWeekId(date: Date = new Date()): string {
  return getIsoWeekId(new Date(date.getTime() - 7 * 86_400_000));
}

/** Sort comparator for week ids ("2026-W09" < "2026-W10"). */
export function compareWeekIds(a: string, b: string): number {
  return a.localeCompare(b);
}
