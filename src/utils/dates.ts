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

/** Monday (UTC) of an ISO week id, or null when the id is malformed. */
export function isoWeekMonday(weekId: string): Date | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekId);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mondayOffset = (jan4.getUTCDay() + 6) % 7;
  const monday = new Date(jan4.getTime() + ((week - 1) * 7 - mondayOffset) * 86_400_000);
  return getIsoWeekId(monday) === weekId ? monday : null;
}

/** Week id shifted by whole weeks (handles year boundaries). */
export function addWeeksToWeekId(weekId: string, deltaWeeks: number): string {
  const monday = isoWeekMonday(weekId);
  if (!monday) throw new Error(`Invalid week id: ${weekId}`);
  return getIsoWeekId(new Date(monday.getTime() + deltaWeeks * 7 * 86_400_000));
}

/** The `count` week ids ending at `endWeekId`, oldest first (catch-up window). */
export function weekIdsEndingAt(endWeekId: string, count: number): string[] {
  const total = Math.max(1, Math.floor(count));
  return Array.from({ length: total }, (_, i) => addWeeksToWeekId(endWeekId, i - (total - 1)));
}

/** Whole weeks from `fromWeekId` to `toWeekId`; null when either id is invalid. */
export function weekGap(fromWeekId: string, toWeekId: string): number | null {
  const from = isoWeekMonday(fromWeekId);
  const to = isoWeekMonday(toWeekId);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / (7 * 86_400_000));
}

export interface AnalyticsFreshness {
  weekId: string;
  currentWeekId: string;
  /** Weeks between the computed week and the current week. */
  weeksBehind: number;
  /** Stale once older than the last completed week (the newest analysable week). */
  stale: boolean;
}

/** Freshness of a stored analytics week relative to "now". */
export function analyticsFreshness(weekId: string, now: Date = new Date()): AnalyticsFreshness {
  const currentWeekId = getIsoWeekId(now);
  const gap = weekGap(weekId, currentWeekId);
  const weeksBehind = gap === null ? Number.POSITIVE_INFINITY : gap;
  return { weekId, currentWeekId, weeksBehind, stale: weeksBehind > 1 };
}
