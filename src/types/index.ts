export type Role = "admin" | "president" | "student";

export type MembershipStatus = "pending" | "approved" | "rejected" | "removed";
export type AssignmentStatus = "pending" | "accepted" | "declined" | "cancelled";
export type ClubStatus = "active" | "inactive";
export type RecommendationStatus = "not_started" | "in_progress" | "completed" | "dismissed";
export type AssessmentStatus = "draft" | "open" | "closed";
export type QuestionType = "rating" | "multiple_choice" | "short_answer";
export type TrendDirection = "improving" | "stable" | "declining";

/** Firestore timestamps are stored as epoch milliseconds for simple serialization. */
export type Millis = number;

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  universityId?: string;
  photoURL?: string;
  interests: string[];
  role: Role;
  createdAt: Millis;
}

export interface Category {
  id: string;
  name: string;
  createdAt: Millis;
}

export interface Club {
  id: string;
  name: string;
  categoryId: string;
  description: string;
  mission: string;
  goals: string[];
  logoUrl?: string;
  coverUrl?: string;
  contact: { email?: string; phone?: string };
  socialLinks: { platform: string; url: string }[];
  location?: string;
  status: ClubStatus;
  presidentId: string | null;
  createdAt: Millis;
  updatedAt: Millis;
  language?: "en" | "ar";
}

export interface PresidentAssignment {
  id: string;
  clubId: string;
  userId: string;
  assignedBy: string;
  status: AssignmentStatus | "expired";
  createdAt: Millis;
  expiresAt?: Millis;
  respondedAt?: Millis;
}

export interface ClubMembership {
  id: string; // `${clubId}_${userId}`
  clubId: string;
  userId: string;
  role: "member";
  status: MembershipStatus;
  requestedAt: Millis;
  approvedAt?: Millis;
  approvedBy?: string;
}

export interface ClubEvent {
  id: string;
  clubId: string;
  title: string;
  description: string;
  startsAt: Millis;
  location?: string;
  createdBy: string;
  hours?: number;
  archivedAt?: Millis;
  archivedBy?: string;
}

export interface ClubActivity {
  id: string;
  clubId: string;
  title: string;
  description: string;
  occurredAt: Millis;
  createdBy: string;
}

export interface AssessmentQuestion {
  id: string;
  type: QuestionType;
  text: string;
  /** Stable key used to track the same metric across weeks (e.g. "hands_on_activities"). */
  metricKey?: string;
  options?: string[];
  required: boolean;
}

export interface Assessment {
  id: string;
  clubId: string;
  weekId: string; // ISO week, e.g. "2026-W40"
  questions: AssessmentQuestion[];
  status: AssessmentStatus;
  createdAt: Millis;
}

export interface AssessmentResponse {
  id: string; // `${assessmentId}_${userId}`
  assessmentId: string;
  clubId: string;
  userId: string;
  answers: Record<string, string | number>;
  submittedAt: Millis;
}

export interface MetricValue {
  metricKey: string;
  label: string;
  average: number;
  responseCount: number;
  distribution: Record<string, number>;
}

export interface WeeklyAnalytics {
  id: string; // `${clubId}_${weekId}`
  clubId: string;
  weekId: string;
  responseCount: number;
  eligibleMembers: number;
  responseRate: number;
  overallSatisfaction: number | null;
  metrics: MetricValue[];
  trends: Record<string, { change: number; direction: TrendDirection }>;
  belowThreshold: boolean;
  /** Threshold applied when computed; display/export re-apply the current policy. */
  privacyThreshold?: number;
  computedAt: Millis;
  /** AI-written narrative; numbers above are always deterministic. */
  report?: {
    executiveSummary: string;
    themes: { theme: string; sentiment: "positive" | "negative" | "mixed"; mentions: number }[];
  } | null;
}

export interface Insight {
  id: string;
  clubId: string;
  weekId: string;
  kind: "strength" | "area_for_improvement";
  title: string;
  description: string;
  supportingMetrics: { metricKey: string; value: number }[];
  evidenceType?: "low_score" | "declining_trend" | "repeated_feedback";
  createdAt: Millis;
}

export interface Recommendation {
  id: string;
  clubId: string;
  insightId: string;
  metricKey?: string;
  problem: string;
  evidence: string;
  recommendation: string;
  expectedGoal: string;
  status: RecommendationStatus;
  /** Metric average when the recommendation was generated (server-written). */
  baselineValue?: number;
  /** Latest stored metric average when the president marked it completed. */
  valueAtCompletion?: number;
  completedWeekId?: string;
    /** Set by the server once the president was told how the metric moved after completion. */
  measuredNotifiedAt?: Millis;
  createdAt: Millis;
  updatedAt: Millis;
  completedAt?: Millis;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: Millis;
}
