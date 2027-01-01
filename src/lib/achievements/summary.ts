import type { BadgeStats } from "./badges";
import { roundHours, sumAttendedHours, validHours } from "./hours";

export interface AttendanceRecordLike { eventId: string; clubId: string; hoursAwarded?: number }
export interface EventHoursLike { id: string; hours?: number }
export interface ClubTotal { clubId: string; events: number; hours: number }

/** Per-club totals from check-in records. Each event counts once; events without hours add no hours. */
export function perClubTotals(attendance: readonly AttendanceRecordLike[], events: readonly EventHoursLike[]): ClubTotal[] {
  const hoursById = new Map(events.flatMap((e) => (validHours(e.hours) ? [[e.id, e.hours] as const] : [])));
  const seen = new Set<string>();
  const totals = new Map<string, ClubTotal>();
  for (const a of attendance) {
    if (seen.has(a.eventId)) continue;
    seen.add(a.eventId);
    const row = totals.get(a.clubId) ?? { clubId: a.clubId, events: 0, hours: 0 };
    row.events += 1;
    row.hours += typeof a.hoursAwarded === "number" && Number.isFinite(a.hoursAwarded) && a.hoursAwarded >= 0 ? a.hoursAwarded : hoursById.get(a.eventId) ?? 0;
    totals.set(a.clubId, row);
  }
  return [...totals.values()]
    .map((r) => ({ ...r, hours: roundHours(r.hours) }))
    .sort((a, b) => b.hours - a.hours || b.events - a.events || a.clubId.localeCompare(b.clubId));
}

export interface AchievementInput {
  attendance: readonly AttendanceRecordLike[];
  events: readonly EventHoursLike[];
  memberships: readonly { status: string }[];
  responses: readonly unknown[];
}

export function summarizeAchievements(input: AchievementInput): { stats: BadgeStats; perClub: ClubTotal[] } {
  const ids = input.attendance.map((a) => a.eventId);
  return {
    perClub: perClubTotals(input.attendance, input.events),
    stats: {
      eventsAttended: new Set(ids).size,
      clubsJoined: input.memberships.filter((m) => m.status === "approved").length,
      assessmentsSubmitted: input.responses.length,
      hours: sumAttendedHours(input.attendance, input.events),
    },
  };
}