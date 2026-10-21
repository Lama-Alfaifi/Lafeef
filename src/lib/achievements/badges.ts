export type BadgeFamily = "events" | "clubs" | "feedback" | "hours";

export interface BadgeStats {
  eventsAttended: number;
  clubsJoined: number;
  assessmentsSubmitted: number;
  hours: number;
}

export const BADGES = [
  { id: "first_event", family: "events", target: 1 },
  { id: "regular", family: "events", target: 5 },
  { id: "champion", family: "events", target: 15 },
  { id: "explorer", family: "clubs", target: 3 },
  { id: "voice", family: "feedback", target: 3 },
  { id: "loud_voice", family: "feedback", target: 10 },
  { id: "volunteer_10", family: "hours", target: 10 },
  { id: "volunteer_25", family: "hours", target: 25 },
  { id: "volunteer_50", family: "hours", target: 50 },
] as const;

export type BadgeId = (typeof BADGES)[number]["id"];

export interface BadgeProgress {
  id: BadgeId;
  family: BadgeFamily;
  target: number;
  value: number;
  earned: boolean;
  /** 0..1 */
  ratio: number;
}

const VALUE: Record<BadgeFamily, (s: BadgeStats) => number> = {
  events: (s) => s.eventsAttended,
  clubs: (s) => s.clubsJoined,
  feedback: (s) => s.assessmentsSubmitted,
  hours: (s) => s.hours,
};

/** Deterministic: a badge is earned exactly when a stored count reaches its threshold. */
export function evaluateBadges(stats: BadgeStats): BadgeProgress[] {
  return BADGES.map((b) => {
    const value = VALUE[b.family](stats);
    return { id: b.id, family: b.family, target: b.target, value, earned: value >= b.target, ratio: Math.min(1, value / b.target) };
  });
}