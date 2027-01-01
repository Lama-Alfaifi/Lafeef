import type { WeeklyAnalytics } from "@/types";
import { sanitizeAnalytics } from "@/lib/privacy/policy";

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export interface UniversityWeek {
  weekId: string;
  /** Clubs whose results are privacy-visible and therefore included. */
  clubs: number;
  responses: number;
  eligibleMembers: number;
  /** Respondent-weighted satisfaction (each club weighted by overallResponseCount). */
  avgSatisfaction: number | null;
  /** Member-weighted participation: total responses / total eligible members. */
  avgResponseRate: number;
}

/**
 * University-wide weekly aggregate (deterministic, weighted).
 *
 * Privacy: clubs below the threshold contribute nothing at all — not even to
 * response/eligible totals — so a sparse club cannot be recovered by
 * differencing the university total against the visible clubs. Residual
 * risk: when a club crosses the threshold its own (already visible) values
 * enter the aggregate, and an observer comparing weeks can see that entry;
 * no below-threshold value is ever included. See ARCHITECTURE.md.
 */
export function aggregateByWeek(all: WeeklyAnalytics[], threshold?: number): UniversityWeek[] {
  const byWeek = new Map<string, WeeklyAnalytics[]>();
  for (const raw of all) {
    const a = sanitizeAnalytics(raw, threshold);
    if (a.belowThreshold) continue;
    byWeek.set(a.weekId, [...(byWeek.get(a.weekId) ?? []), a]);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekId, items]) => {
      const responses = items.reduce((s, i) => s + i.responseCount, 0);
      const eligibleMembers = items.reduce((s, i) => s + i.eligibleMembers, 0);
      const satWeight = items.reduce(
        (s, i) => s + (i.overallSatisfaction !== null ? (i.overallResponseCount ?? i.responseCount) : 0),
        0,
      );
      const satSum = items.reduce(
        (s, i) => s + (i.overallSatisfaction !== null
          ? i.overallSatisfaction * (i.overallResponseCount ?? i.responseCount)
          : 0),
        0,
      );
      return {
        weekId,
        clubs: items.length,
        responses,
        eligibleMembers,
        avgSatisfaction: satWeight ? round(satSum / satWeight) : null,
        avgResponseRate: eligibleMembers ? round(responses / eligibleMembers, 4) : 0,
      };
    });
}

/** Most recent privacy-visible analytics per club (check weekId for staleness). */
export function latestPerClub(all: WeeklyAnalytics[], threshold?: number): Map<string, WeeklyAnalytics> {
  const out = new Map<string, WeeklyAnalytics>();
  for (const raw of [...all].sort((x, y) => x.weekId.localeCompare(y.weekId))) {
    const a = sanitizeAnalytics(raw, threshold);
    if (!a.belowThreshold) out.set(a.clubId, a);
  }
  return out;
}
