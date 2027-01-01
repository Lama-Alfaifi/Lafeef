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

export interface AttendedHoursLike { eventId: string; hoursAwarded?: number }

/** Prefer the check-in hours snapshot; fall back to event hours for legacy records. */
export function sumAttendedHours(
  attended: Iterable<string | AttendedHoursLike>,
  events: readonly { id: string; hours?: number }[],
): number {
  const eventHours = new Map(events.flatMap((e) => (validHours(e.hours) ? [[e.id, e.hours] as const] : [])));
  const seen = new Set<string>();
  let total = 0;
  for (const item of attended) {
    const eventId = typeof item === "string" ? item : item.eventId;
    if (seen.has(eventId)) continue;
    seen.add(eventId);
    const snapshot = typeof item === "string" ? undefined : item.hoursAwarded;
    if (typeof snapshot === "number" && Number.isFinite(snapshot) && snapshot >= 0 && snapshot <= MAX_EVENT_HOURS) total += snapshot;
    else total += eventHours.get(eventId) ?? 0;
  }
  return roundHours(total);
}