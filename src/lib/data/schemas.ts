import { z } from "zod";
import { isoWeekMonday } from "@/utils/dates";

/**
 * Runtime schemas for Firestore documents. Reads that fail validation are
 * skipped and logged (collection + id + issue paths, never values), so one
 * invalid legacy document cannot crash a page or the weekly pipeline.
 * Unknown extra fields pass through for forward compatibility.
 */

const id = z.string().min(1).max(256);
const millis = z.number().finite().min(0);
const text = (max: number) => z.string().max(max);
const weekId = z.string().refine((w) => isoWeekMonday(w) !== null, "invalid ISO week id");
const metricKey = z.string().regex(/^[a-z][a-z0-9_]{2,40}$/);
const score = z.number().finite().min(0).max(5);
const count = z.number().int().min(0);
const optionalNullable = <T extends z.ZodTypeAny>(schema: T) =>
  schema.nullable().optional().transform((v) => v ?? undefined);

export const userSchema = z.object({
  uid: id,
  name: text(200),
  email: text(320),
  universityId: optionalNullable(text(64)),
  photoURL: optionalNullable(text(1000)),
  interests: z.array(text(100)).max(50).default([]),
  role: z.enum(["admin", "president", "student"]),
  createdAt: millis,
}).passthrough();

export const categorySchema = z.object({
  id, name: text(200).min(1), createdAt: millis,
}).passthrough();

export const clubSchema = z.object({
  id,
  name: text(200).min(1),
  categoryId: id,
  description: text(4000).default(""),
  mission: text(2000).default(""),
  goals: z.array(text(500)).max(50).default([]),
  logoUrl: optionalNullable(text(1000)),
  coverUrl: optionalNullable(text(1000)),
  contact: z.object({
    email: optionalNullable(text(320)),
    phone: optionalNullable(text(64)),
  }).passthrough().default({}),
  socialLinks: z.array(z.object({ platform: text(100), url: text(1000) }).passthrough())
    .max(20).default([]),
  location: optionalNullable(text(500)),
  status: z.enum(["active", "inactive"]),
  presidentId: id.nullable().default(null),
  createdAt: millis,
  updatedAt: millis.default(0),
  language: z.enum(["en", "ar"]).optional(),
}).passthrough();

export const assignmentSchema = z.object({
  id, clubId: id, userId: id, assignedBy: id,
  status: z.enum(["pending", "accepted", "declined", "cancelled", "expired"]),
  createdAt: millis,
  expiresAt: optionalNullable(millis),
  respondedAt: optionalNullable(millis),
}).passthrough();

export const membershipSchema = z.object({
  id, clubId: id, userId: id,
  role: z.literal("member").default("member"),
  status: z.enum(["pending", "approved", "rejected", "removed"]),
  requestedAt: millis,
  approvedAt: optionalNullable(millis),
  approvedBy: optionalNullable(id),
}).passthrough();

export const eventSchema = z.object({
  id, clubId: id, title: text(300).min(1), description: text(4000).default(""),
  startsAt: millis, location: optionalNullable(text(500)), createdBy: id,
  hours: optionalNullable(z.number().finite().positive().max(24)),
  archivedAt: optionalNullable(millis),
  archivedBy: optionalNullable(id),
}).passthrough();

export const activitySchema = z.object({
  id, clubId: id, title: text(300).min(1), description: text(4000).default(""),
  occurredAt: millis, createdBy: id,
}).passthrough();

export const questionSchema = z.object({
  id,
  type: z.enum(["rating", "multiple_choice", "short_answer"]),
  text: text(500).min(1),
  metricKey: optionalNullable(metricKey),
  newMetricReason: optionalNullable(text(500)),
  options: z.array(text(200)).max(12).optional(),
  required: z.boolean().default(false),
}).passthrough();

export const assessmentSchema = z.object({
  id, clubId: id, weekId,
  questions: z.array(questionSchema).max(50),
  status: z.enum(["draft", "open", "closed"]),
  createdAt: millis,
  eligibleMembersSnapshot: optionalNullable(count),
  eligibleSnapshotAt: optionalNullable(millis),
  eligibleSnapshotSource: z.enum([
    "at_open", "at_close_legacy", "legacy_analytics", "legacy_analysis_estimate",
  ]).optional(),
}).passthrough();

export const responseSchema = z.object({
  id, assessmentId: id, clubId: id, userId: id,
  answers: z.record(z.string(), z.union([z.string().max(2000), z.number().finite()])),
  submittedAt: millis,
}).passthrough();

const metricValueSchema = z.object({
  metricKey: z.string().min(1).max(128),
  label: text(500),
  average: score,
  responseCount: count,
  distribution: z.record(z.string(), count).default({}),
}).passthrough();

const choiceResultSchema = z.object({
  questionId: id,
  metricKey: optionalNullable(metricKey),
  label: text(500),
  responseCount: count,
  options: z.array(z.object({
    option: text(200).nullable(),
    count,
    percent: z.number().finite().min(0).max(100),
    suppressedOptions: count.optional(),
  }).passthrough()).max(12),
}).passthrough();

export const analyticsSchema = z.object({
  id, clubId: id, weekId,
  responseCount: count,
  eligibleMembers: count,
  responseRate: z.number().finite().min(0),
  overallSatisfaction: score.nullable(),
  overallResponseCount: count.optional(),
  metrics: z.array(metricValueSchema).max(50).default([]),
  choiceResults: z.array(choiceResultSchema).max(20).default([]),
  trends: z.record(z.string(), z.object({
    change: z.number().finite(),
    direction: z.enum(["improving", "stable", "declining"]),
    previousWeekId: weekId.optional(),
    gapWeeks: z.number().int().min(1).optional(),
  }).passthrough()).default({}),
  belowThreshold: z.boolean(),
  privacyThreshold: z.number().int().min(1).optional(),
  denominatorSource: z.enum([
    "at_open", "at_close_legacy", "legacy_analytics", "legacy_analysis_estimate",
  ]).optional(),
  denominatorSnapshotAt: optionalNullable(millis),
  methodologyVersion: z.number().int().min(1).optional(),
  computedAt: millis,
  report: z.object({
    executiveSummary: text(2000),
    themes: z.array(z.object({
      theme: text(300),
      sentiment: z.enum(["positive", "negative", "mixed"]),
      mentions: count,
    }).passthrough()).max(20),
  }).passthrough().nullable().optional(),
}).passthrough();

export const insightSchema = z.object({
  id, clubId: id, weekId,
  kind: z.enum(["strength", "area_for_improvement"]),
  title: text(500), description: text(2000),
  supportingMetrics: z.array(z.object({
    metricKey: z.string().min(1).max(128), value: score,
  }).passthrough()).max(10).default([]),
  evidenceType: z.enum(["low_score", "declining_trend", "repeated_feedback"])
    .nullable().optional().transform((v) => v ?? undefined),
  createdAt: millis,
}).passthrough();

export const recommendationSchema = z.object({
  id, clubId: id, insightId: id,
  metricKey: optionalNullable(z.string().min(1).max(128)),
  problem: text(2000), evidence: text(2000),
  recommendation: text(2000), expectedGoal: text(2000),
  status: z.enum(["not_started", "in_progress", "completed", "dismissed"]),
  baselineValue: score.nullable().optional(),
  baselineWeekId: weekId.optional(),
  targetValue: score.nullable().optional(),
  measurementWeekId: weekId.optional(),
  measurementDeadlineWeekId: weekId.optional(),
  measurementStatus: z.enum(["pending", "measured", "expired", "not_applicable"]).optional(),
  measuredValue: score.optional(),
  measuredWeekId: weekId.optional(),
  measuredChange: z.number().finite().optional(),
  measuredDirection: z.enum(["improving", "stable", "declining"]).optional(),
  valueAtCompletion: score.optional(),
  valueAtCompletionWeekId: weekId.optional(),
  completedWeekId: weekId.optional(),
  measuredNotifiedAt: optionalNullable(millis),
  createdAt: millis, updatedAt: millis,
  completedAt: optionalNullable(millis),
}).passthrough();

export const notificationSchema = z.object({
  id, userId: id, type: text(100), title: text(500), body: text(2000),
  link: optionalNullable(text(1000)),
  read: z.boolean().default(false),
  createdAt: millis,
}).passthrough();

export const attendanceSchema = z.object({
  id: id.optional(),
  eventId: id, clubId: id, userId: id,
  checkedInAt: millis, checkedInBy: id,
  hoursAwarded: optionalNullable(z.number().finite().min(0).max(24)),
  hoursSource: z.enum(["checkin_snapshot", "legacy_event_snapshot"]).optional(),
}).passthrough();

export const announcementSchema = z.object({
  id, clubId: id, title: text(500), body: text(5000),
  pinned: z.boolean().default(false),
  createdBy: id, createdAt: millis,
}).passthrough();

export const COLLECTION_SCHEMAS = {
  users: userSchema,
  categories: categorySchema,
  clubs: clubSchema,
  president_assignments: assignmentSchema,
  club_memberships: membershipSchema,
  events: eventSchema,
  activities: activitySchema,
  assessments: assessmentSchema,
  assessment_responses: responseSchema,
  analytics: analyticsSchema,
  insights: insightSchema,
  recommendations: recommendationSchema,
  notifications: notificationSchema,
  event_attendance: attendanceSchema,
  announcements: announcementSchema,
} as const;

export type CoreCollection = keyof typeof COLLECTION_SCHEMAS;

function logInvalid(collection: string, docId: string, error: z.ZodError): void {
  console.warn(JSON.stringify({
    event: "invalid_firestore_doc",
    collection,
    id: docId,
    issues: error.issues.map((i) => i.path.join(".")),
  }));
}

/** Parse one document; invalid legacy data returns null instead of crashing. */
export function parseFirestoreDoc<T>(
  collection: string,
  schema: z.ZodTypeAny,
  docId: string,
  data: unknown,
): T | null {
  if (data === null || typeof data !== "object") return null;
  const result = schema.safeParse({ ...(data as Record<string, unknown>), id: docId });
  if (!result.success) {
    logInvalid(collection, docId, result.error);
    return null;
  }
  return result.data as T;
}

/** Parse a list, skipping (quarantining) invalid documents. */
export function parseFirestoreDocs<T>(
  collection: string,
  schema: z.ZodTypeAny,
  docs: readonly { id: string; data: unknown }[],
): T[] {
  return docs.flatMap((d) => {
    const parsed = parseFirestoreDoc<T>(collection, schema, d.id, d.data);
    return parsed === null ? [] : [parsed];
  });
}

/** Validate a document about to be written; throws on invalid internal data. */
export function assertValidDoc(
  collection: string,
  schema: z.ZodTypeAny,
  docId: string,
  data: Record<string, unknown>,
): void {
  const result = schema.safeParse({ ...data, id: docId });
  if (!result.success) {
    throw new Error(
      `Invalid ${collection} document: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    );
  }
}
