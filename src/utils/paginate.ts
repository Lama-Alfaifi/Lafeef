/** Items of a 1-based page. Out-of-range pages are clamped. */
export function paginate<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const size = Math.max(1, Math.floor(pageSize));
  const count = pageCountFor(items.length, size);
  const p = Math.min(Math.max(1, Math.floor(page)), count);
  return items.slice((p - 1) * size, p * size);
}

export function pageCountFor(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, Math.floor(pageSize))));
}

/**
 * Page buttons to render: always first and last, a window around the current page,
 * and `null` where a gap ("…") belongs. Example: [1, null, 4, 5, 6, null, 20].
 */
export function pageWindow(page: number, pageCount: number, radius = 1): (number | null)[] {
  const out: (number | null)[] = [];
  let last = 0;
  for (let p = 1; p <= pageCount; p++) {
    if (p === 1 || p === pageCount || Math.abs(p - page) <= radius) {
      if (last && p - last > 1) out.push(p - last === 2 ? last + 1 : null);
      out.push(p);
      last = p;
    }
  }
  return out;
}
