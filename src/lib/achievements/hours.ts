export const MAX_EVENT_HOURS = 24;

export function validHours(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 && n <= MAX_EVENT_HOURS;
}

export function roundHours(n: number): number {
  return Math.round(n * 100) / 100;
}

export type ParsedHours = { ok: true; value: number | null } | { ok: false };

/** Accepts Latin, Arabic-Indic and Persian digits and "," "،" "٫" as decimal marks. Empty means "no hours". */
export function parseHours(raw: string): ParsedHours {
  const s = raw
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[,،٫]/g, ".");
  if (s === "") return { ok: true, value: null };
  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false };
  const n = Number(s);
  return validHours(n) ? { ok: true, value: roundHours(n) } : { ok: false };
}

/** Hours from events the student really checked in to. Events without hours (or deleted ones) add nothing. */
export function sumAttendedHours(attendedEventIds: Iterable<string>, events: readonly { id: string; hours?: number }[]): number {
  const attended = new Set(attendedEventIds);
  let total = 0;
  for (const e of events) if (attended.has(e.id) && validHours(e.hours)) total += e.hours;
  return roundHours(total);
}