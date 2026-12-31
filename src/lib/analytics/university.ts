import type { WeeklyAnalytics } from "@/types";
import { sanitizeAnalytics } from "@/lib/privacy/policy";

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export interface UniversityWeek { weekId: string; clubs: number; responses: number; avgSatisfaction: number | null; avgResponseRate: number }

/**
 * University-wide weekly aggregate (deterministic). Clubs below the privacy
 * threshold contribute to counts but never to satisfaction averages.
 */
export function aggregateByWeek(all: WeeklyAnalytics[], threshold?: number): UniversityWeek[] {
  const byWeek = new Map<string, WeeklyAnalytics[]>();
  for (const raw of all) { const a = sanitizeAnalytics(raw, threshold); byWeek.set(a.weekId, [...(byWeek.get(a.weekId) ?? []), a]); }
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
export function latestPerClub(all: WeeklyAnalytics[], threshold?: number): Map<string, WeeklyAnalytics> {
  const out = new Map<string, WeeklyAnalytics>();
  for (const raw of [...all].sort((x, y) => x.weekId.localeCompare(y.weekId))) {
    const a = sanitizeAnalytics(raw, threshold);
    if (!a.belowThreshold) out.set(a.clubId, a);
  }
  return out;
}
