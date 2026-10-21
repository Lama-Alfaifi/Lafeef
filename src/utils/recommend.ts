import type { Category, Club } from "@/types";

const tokens = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 2);

/**
 * Deterministic club recommendations: score = number of student interests that
 * match words in the club's name, category or description. No AI involved.
 */
export function recommendClubs(clubs: Club[], categories: Category[], interests: string[], excludeIds: Set<string>, limit = 3): Club[] {
  const wanted = interests.flatMap(tokens);
  if (wanted.length === 0) return [];
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  return clubs
    .filter((c) => c.status === "active" && !excludeIds.has(c.id))
    .map((c) => {
      const hay = new Set(tokens(`${c.name} ${catName.get(c.categoryId) ?? ""} ${c.description}`));
      return { c, score: wanted.filter((w) => hay.has(w)).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.c);
}
