/** "2026-W40" → "W40". Keeps week axes readable on phones; tooltips still show the full id. */
export function shortWeek(weekId: string): string {
  const m = /W(\d{1,2})$/.exec(weekId);
  return m ? `W${Number(m[1])}` : weekId;
}

/** Shortens long names for chart axes. The full name stays available through the tooltip. */
export function truncateLabel(text: string, max = 16): string {
  const t = text.trim();
  return t.length <= max ? t : `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}