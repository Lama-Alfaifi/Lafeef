import type { Club } from "@/types";

export type ClubSort = "name" | "newest";

export interface ClubFilter { query: string; categoryId: string; sort: ClubSort }

/** Search (name, description, category name), filter by category, then sort. Pure, so it is unit-tested. */
export function filterClubs(clubs: readonly Club[], filter: ClubFilter, categoryNames: ReadonlyMap<string, string>): Club[] {
  const term = filter.query.trim().toLowerCase();
  const matches = clubs.filter((c) => {
    if (filter.categoryId && c.categoryId !== filter.categoryId) return false;
    if (!term) return true;
    return `${c.name} ${c.description} ${categoryNames.get(c.categoryId) ?? ""}`.toLowerCase().includes(term);
  });
  return [...matches].sort((a, b) => (filter.sort === "newest" ? b.createdAt - a.createdAt : a.name.localeCompare(b.name)));
}