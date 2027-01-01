import { z } from "zod";
import { idSchema } from "@/lib/ids";

/** Shared API schemas and DTOs. Business rules belong in server domain modules. */
export { idSchema };
export const eventIdSchema = idSchema;

export const membershipRequestBody = z.object({ clubId: idSchema }).strict();
export const membershipDecisionBody = z.object({
  clubId: idSchema,
  userId: idSchema,
  decision: z.enum(["approved", "rejected", "removed"]),
}).strict();

export const assignPresidentBody = z.object({ clubId: idSchema, userId: idSchema }).strict();
export const respondPresidentBody = z.object({ assignmentId: idSchema, accept: z.boolean() }).strict();

export const rsvpBody = z.object({ eventId: eventIdSchema, going: z.boolean() }).strict();
export const eventPassBody = z.object({ eventId: eventIdSchema }).strict();
export const checkInBody = z.object({
  eventId: eventIdSchema,
  token: z.string().min(1).max(2048),
}).strict();
export const eventHoursBody = z.object({
  eventId: eventIdSchema,
  hours: z.number().finite().positive().max(24).nullable(),
}).strict();
export const archiveEventBody = z.object({ eventId: eventIdSchema }).strict();

export const generateAssessmentBody = z.object({ clubId: idSchema }).strict();
export const runAnalysisBody = z.object({
  clubId: idSchema,
  weekId: z.string().regex(/^\d{4}-W\d{2}$/),
  /** Required only for an admin closing the current/future week early. */
  reason: z.string().trim().min(3).max(500).optional(),
}).strict();

export interface MyEventStatusDto {
  rsvps: string[];
  attended: string[];
}

export interface RsvpResultDto { ok: true; going: boolean }
export interface CheckInResultDto { ok: true; alreadyCheckedIn: boolean; studentName: string }
export interface ArchiveEventResultDto { ok: true; archived: boolean }

export const assessmentResponseBody = z.object({
  assessmentId: idSchema,
  answers: z.record(
    z.string().min(1).max(128),
    z.union([z.string().max(500), z.number().finite()]),
  ).refine((a) => Object.keys(a).length <= 50, "Too many answers"),
}).strict();

export const recommendationStatusBody = z.object({
  recommendationId: idSchema,
  status: z.enum(["not_started", "in_progress", "completed", "dismissed"]),
}).strict();
