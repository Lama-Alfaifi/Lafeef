export const RATING_MIN = 1;
export const RATING_MAX = 5;

/** Change in average score (on a 1–5 scale) needed to call a trend. */
export const TREND_DELTA = 0.3;

/** A metric at or below this average is a "low score" area. */
export const LOW_SCORE_THRESHOLD = 3.0;
/** A metric at or above this average is a strength. */
export const HIGH_SCORE_THRESHOLD = 4.0;

export const ASSESSMENT_MIN_QUESTIONS = 5;
export const ASSESSMENT_MAX_QUESTIONS = 8;

export const ROLE_HOME: Record<"admin" | "president" | "student", string> = {
  admin: "/admin/dashboard",
  president: "/president/dashboard",
  student: "/home",
};
