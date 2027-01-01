import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { incrementCounter, logEvent } from "../observability";

export const DEFAULT_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60_000;

/** Retention is at least the approved 30-day review period. */
export function parseRetentionDays(raw: string | undefined): number {
  const value = Number(raw);
  if (!raw || !Number.isInteger(value) || value < DEFAULT_RETENTION_DAYS) return DEFAULT_RETENTION_DAYS;
  return Math.min(value, 3650);
}

/** Parses configured semester end dates (YYYY-MM-DD, UTC end of day). */
export function parseSemesterEndDates(raw: string | undefined): number[] {
  if (!raw) return [];
  const dates: number[] = [];
  for (const part of raw.split(/[\s,;]+/).filter(Boolean)) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(part.trim());
    if (!match) continue;
    const [, y, m, d] = match;
    const end = Date.UTC(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999);
    const check = new Date(end);
    if (check.getUTCFullYear() !== Number(y) || check.getUTCMonth() !== Number(m) - 1 || check.getUTCDate() !== Number(d)) continue;
    dates.push(end);
  }
  return [...new Set(dates)].sort((a, b) => a - b);
}

/**
 * Latest semester end whose review period has elapsed. Responses submitted
 * on or before it are due; later responses belong to a later term.
 */
export function dueSemesterEnd(semesterEnds: number[], retentionDays: number, now: number): number | null {
  const due = semesterEnds.filter((end) => now >= end + retentionDays * DAY_MS);
  return due.length ? Math.max(...due) : null;
}

export interface RetentionResult {
  dryRun: boolean;
  configured: boolean;
  semesterEnd: number | null;
  retentionDays: number;
  matched: number;
  deleted: number;
}

/**
 * Deletes individual responses only. Analytics, insights and recommendations
 * (aggregates) are preserved. Audit entries record counts, never content.
 * Re-running is idempotent: a second run matches zero remaining responses.
 */
export async function deleteExpiredResponses(
  db: Firestore,
  input: {
    now?: number;
    dryRun?: boolean;
    semesterEnds: number[];
    retentionDays?: number;
    batchSize?: number;
    actor?: string;
  },
): Promise<RetentionResult> {
  const now = input.now ?? Date.now();
  const retentionDays = input.retentionDays ?? DEFAULT_RETENTION_DAYS;
  const semesterEnd = dueSemesterEnd(input.semesterEnds, retentionDays, now);
  const result: RetentionResult = {
    dryRun: input.dryRun ?? false,
    configured: input.semesterEnds.length > 0,
    semesterEnd,
    retentionDays,
    matched: 0,
    deleted: 0,
  };
  if (semesterEnd === null) return result;

  const query = db.collection("assessment_responses").where("submittedAt", "<=", semesterEnd);
  result.matched = (await query.count().get()).data().count;
  if (!result.dryRun && result.matched > 0) {
    const batchSize = Math.min(Math.max(input.batchSize ?? 400, 1), 500);
    for (;;) {
      const snap = await query.orderBy("submittedAt").limit(batchSize).get();
      if (snap.empty) break;
      const batch = db.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
      result.deleted += snap.size;
      if (snap.size < batchSize) break;
    }
  }
  incrementCounter("retention_runs");
  incrementCounter("retention_deleted", result.deleted);
  logEvent("retention_run", {
    dryRun: result.dryRun, matched: result.matched, deleted: result.deleted,
    semesterEnd: result.semesterEnd,
  });
  await db.collection("retention_runs").add({
    type: "assessment_response_retention",
    actor: input.actor ?? "system",
    dryRun: result.dryRun,
    semesterEnd,
    retentionDays,
    matched: result.matched,
    deleted: result.deleted,
    createdAt: now,
  });
  return result;
}

export function retentionConfigFromEnv(env: NodeJS.ProcessEnv = process.env) {
  return {
    semesterEnds: parseSemesterEndDates(env.SEMESTER_END_DATES),
    retentionDays: parseRetentionDays(env.RESPONSE_RETENTION_DAYS),
  };
}
