import type { WeeklyAnalytics } from "@/types";

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export interface UniversityWeek { weekId: string; clubs: number; responses: number; avgSatisfaction: number | null; avgResponseRate: number }

/**
 * University-wide weekly aggregate (deterministic). Clubs below the privacy
 * threshold contribute to counts but never to satisfaction averages.
 */
export function aggregateByWeek(all: WeeklyAnalytics[]): UniversityWeek[] {
  const byWeek = new Map<string, WeeklyAnalytics[]>();
  for (const a of all) byWeek.set(a.weekId, [...(byWeek.get(a.weekId) ?? []), a]);
  return [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekId, items]) => {
      const sat = items.filter((i) => !i.belowThreshold && i.overallSatisfaction !== null).map((i) => i.overallSatisfaction as number);
      return {
        weekId,
        clubs: items.length,
        responses: items.reduce((s, i) => s + i.responseCount, 0),
        avgSatisfaction: sat.length ? round(sat.reduce((s, v) => s + v, 0) / sat.length) : null,
        avgResponseRate: round(items.reduce((s, i) => s + i.responseRate, 0) / items.length, 4),
      };
    });
}

/** Most recent non-hidden analytics per club. */
export function latestPerClub(all: WeeklyAnalytics[]): Map<string, WeeklyAnalytics> {
  const out = new Map<string, WeeklyAnalytics>();
  for (const a of [...all].sort((x, y) => x.weekId.localeCompare(y.weekId))) if (!a.belowThreshold) out.set(a.clubId, a);
  return out;
}
