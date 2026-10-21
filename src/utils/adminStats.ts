import type { Category, Club, WeeklyAnalytics } from "@/types";

/** A club whose weekly response rate is below this needs attention (deterministic rule, not AI). */
export const LOW_PARTICIPATION_RATE = 0.3;

export interface CategoryCount { name: string; clubs: number; members: number }

/** Clubs and approved members per category. Categories without clubs are left out of the chart. */
export function categoryBreakdown(clubs: readonly Club[], categories: readonly Category[], memberCount: ReadonlyMap<string, number>): CategoryCount[] {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const totals = new Map<string, CategoryCount>();
  for (const club of clubs) {
    const name = names.get(club.categoryId) ?? "Uncategorised";
    const row = totals.get(name) ?? { name, clubs: 0, members: 0 };
    row.clubs += 1;
    row.members += memberCount.get(club.id) ?? 0;
    totals.set(name, row);
  }
  return [...totals.values()].sort((a, b) => b.members - a.members || a.name.localeCompare(b.name));
}

export type AttentionReason = "no_president" | "nomination_pending" | "no_members" | "low_participation";

export interface AttentionItem { clubId: string; clubName: string; reasons: AttentionReason[] }

/**
 * Active clubs an administrator should look at. Every reason is a plain, checkable fact:
 * no president (or a nomination still waiting), no approved members, or last visible weekly response rate under the limit.
 */
export function clubsNeedingAttention(
  clubs: readonly Club[],
  pendingNominationClubIds: ReadonlySet<string>,
  memberCount: ReadonlyMap<string, number>,
  latestAnalytics: ReadonlyMap<string, WeeklyAnalytics>,
): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const club of clubs) {
    if (club.status !== "active") continue;
    const reasons: AttentionReason[] = [];
    if (!club.presidentId) reasons.push(pendingNominationClubIds.has(club.id) ? "nomination_pending" : "no_president");
    if ((memberCount.get(club.id) ?? 0) === 0) reasons.push("no_members");
    const latest = latestAnalytics.get(club.id);
    if (latest && latest.responseRate < LOW_PARTICIPATION_RATE) reasons.push("low_participation");
    if (reasons.length) out.push({ clubId: club.id, clubName: club.name, reasons });
  }
  return out.sort((a, b) => b.reasons.length - a.reasons.length || a.clubName.localeCompare(b.clubName));
}

export const ATTENTION_LABEL: Record<AttentionReason, string> = {
  no_president: "No president",
  nomination_pending: "Nomination pending",
  no_members: "No members",
  low_participation: "Low participation",
};