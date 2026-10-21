import { checkInState } from "@/lib/checkin/window";

export interface EventAttendanceCount {
  rsvps: number;
  attended: number;
}

export interface AttendanceSummary {
  /** Finished events that had at least one RSVP. */
  eventsMeasured: number;
  rsvps: number;
  attended: number;
  /** attended / rsvps in 0..1, or null when nothing can be measured (no invented numbers). */
  rate: number | null;
}

/**
 * Actual attendance across FINISHED events only (check-in window closed), so an event
 * that is still running can't drag the rate down. Events with no RSVPs are ignored.
 */
export function summarizeAttendance(
  events: { id: string; startsAt: number }[],
  stats: Record<string, EventAttendanceCount>,
  now: number = Date.now(),
): AttendanceSummary {
  let rsvps = 0;
  let attended = 0;
  let eventsMeasured = 0;
  for (const e of events) {
    const s = stats[e.id];
    if (!s || s.rsvps <= 0) continue;
    if (checkInState(e.startsAt, now) !== "closed") continue;
    rsvps += s.rsvps;
    attended += Math.min(s.attended, s.rsvps);
    eventsMeasured += 1;
  }
  return {
    eventsMeasured,
    rsvps,
    attended,
    rate: rsvps > 0 ? Math.round((attended / rsvps) * 10000) / 10000 : null,
  };
}