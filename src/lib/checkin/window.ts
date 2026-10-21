const HOUR = 3_600_000;

export type CheckInState = "early" | "open" | "closed";

/**
 * Check-in opens 2h before the event starts and closes 2h after it ends
 * (3h after start when the event has no end time, which is the case today).
 */
export function checkInWindow(
  startsAt: number,
  endsAt: number | null = null,
): { opensAt: number; closesAt: number } {
  const end = endsAt ?? startsAt + 3 * HOUR;
  return { opensAt: startsAt - 2 * HOUR, closesAt: end + 2 * HOUR };
}

export function checkInState(
  startsAt: number,
  now: number = Date.now(),
  endsAt: number | null = null,
): CheckInState {
  const { opensAt, closesAt } = checkInWindow(startsAt, endsAt);
  if (now < opensAt) return "early";
  if (now > closesAt) return "closed";
  return "open";
}