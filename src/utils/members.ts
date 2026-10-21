import type { MemberRow } from "@/services/memberships";

/** Search by name or university ID (case-insensitive). */
export function filterMembers(rows: readonly MemberRow[], query: string): MemberRow[] {
  const term = query.trim().toLowerCase();
  if (!term) return [...rows];
  return rows.filter((m) => `${m.name} ${m.universityId ?? ""}`.toLowerCase().includes(term));
}

export type MemberSort = "joined" | "name";

/** "joined": most recently approved first (members without a date last). "name": A–Z. Does not mutate the input. */
export function sortMembers(rows: readonly MemberRow[], sort: MemberSort): MemberRow[] {
  const copy = [...rows];
  if (sort === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy.sort((a, b) => (b.approvedAt ?? -1) - (a.approvedAt ?? -1) || a.name.localeCompare(b.name));
}