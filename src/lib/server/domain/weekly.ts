import "server-only";
import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import type { Role } from "@/types";
import { getIsoWeekId } from "@/utils/dates";
import { HttpError } from "../http";

export type WeeklyOperation = "generation" | "analysis";
export type WeeklyOperationStatus = "idle" | "running" | "completed" | "failed" | "skipped";

export const weeklyOperationId = (clubId: string, weekId: string) => `${clubId}_${weekId}`;
export const deterministicAssessmentId = weeklyOperationId;
export const deterministicInsightId = (clubId: string, weekId: string, kind: string, index: number) =>
  `${clubId}_${weekId}_${kind}_${index}`;
export const deterministicRecommendationId = (clubId: string, weekId: string, index: number) =>
  `${clubId}_${weekId}_recommendation_${index}`;

/** True only for a real ISO week (rejects e.g. 2026-W99 and 2021-W53). */
export function isValidIsoWeekId(weekId: string): boolean {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekId);
  if (!match) return false;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) return false;
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mondayOffset = (jan4.getUTCDay() + 6) % 7;
  const thursday = new Date(jan4.getTime() + ((week - 1) * 7 - mondayOffset + 3) * 86_400_000);
  return getIsoWeekId(thursday) === weekId;
}

export function assertCanCloseWeek(input: {
  weekId: string;
  currentWeekId?: string;
  actorRole: Role | "system";
  reason?: string;
}): void {
  if (!isValidIsoWeekId(input.weekId)) throw new HttpError(400, "Invalid week");
  const current = input.currentWeekId ?? getIsoWeekId();
  if (input.weekId < current) return;
  if (input.actorRole === "admin" && input.reason && input.reason.trim().length >= 3) return;
  throw new HttpError(409, "The current or a future week can only be closed early by an admin with a reason");
}

interface OperationFields {
  status: WeeklyOperationStatus;
  lockToken?: string | null;
  lockExpiresAt?: number | null;
  cooldownUntil?: number | null;
  attempts?: number;
  lastAttemptAt?: number;
  completedAt?: number;
  outcome?: string;
  [key: string]: unknown;
}

export type AcquireResult =
  | { acquired: true; token: string; state: Record<string, unknown> }
  | { acquired: false; reason: "in_progress" | "cooldown" | "completed"; retryAfterMs: number; state: Record<string, unknown> };

const fieldsFor = (state: Record<string, unknown>, operation: WeeklyOperation): OperationFields => ({
  status: (state[`${operation}Status`] as WeeklyOperationStatus | undefined) ?? "idle",
  lockToken: state[`${operation}LockToken`] as string | null | undefined,
  lockExpiresAt: state[`${operation}LockExpiresAt`] as number | null | undefined,
  cooldownUntil: state[`${operation}CooldownUntil`] as number | null | undefined,
  attempts: state[`${operation}Attempts`] as number | undefined,
  outcome: state[`${operation}Outcome`] as string | undefined,
});

/** Acquire the shared weekly-operation lock for cron and manual runs. */
export async function acquireWeeklyOperation(
  db: Firestore,
  input: { clubId: string; weekId: string; operation: WeeklyOperation; now?: number; lockTtlMs?: number },
): Promise<AcquireResult> {
  const now = input.now ?? Date.now();
  const ref = db.doc(`weekly_operations/${weeklyOperationId(input.clubId, input.weekId)}`);
  const prefix = input.operation;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const state = (snap.data() ?? {}) as Record<string, unknown>;
    const fields = fieldsFor(state, input.operation);
    if (fields.status === "completed") {
      return { acquired: false, reason: "completed", retryAfterMs: 0, state } as const;
    }
    if (fields.lockToken && (fields.lockExpiresAt ?? 0) > now) {
      return { acquired: false, reason: "in_progress", retryAfterMs: (fields.lockExpiresAt ?? now) - now, state } as const;
    }
    if ((fields.cooldownUntil ?? 0) > now) {
      return { acquired: false, reason: "cooldown", retryAfterMs: (fields.cooldownUntil ?? now) - now, state } as const;
    }
    const token = randomUUID();
    const lockTtlMs = input.lockTtlMs ?? 5 * 60_000;
    const next = {
      clubId: input.clubId,
      weekId: input.weekId,
      [`${prefix}Status`]: "running",
      [`${prefix}LockToken`]: token,
      [`${prefix}LockExpiresAt`]: now + lockTtlMs,
      [`${prefix}LockTtlMs`]: lockTtlMs,
      [`${prefix}CooldownUntil`]: null,
      [`${prefix}Attempts`]: (fields.attempts ?? 0) + 1,
      [`${prefix}LastAttemptAt`]: now,
      [`${prefix}HeartbeatAt`]: now,
      [`${prefix}Checkpoint`]: "acquired",
      [`${prefix}CheckpointAt`]: now,
      updatedAt: now,
    };
    tx.set(ref, next, { merge: true });
    return { acquired: true, token, state: { ...state, ...next } } as const;
  });
}

async function finishWeeklyOperation(
  db: Firestore,
  input: {
    clubId: string; weekId: string; operation: WeeklyOperation; token: string;
    status: Exclude<WeeklyOperationStatus, "running" | "idle">;
    outcome?: string; cooldownMs?: number; now?: number; extra?: Record<string, unknown>;
  },
): Promise<boolean> {
  const now = input.now ?? Date.now();
  const ref = db.doc(`weekly_operations/${weeklyOperationId(input.clubId, input.weekId)}`);
  const prefix = input.operation;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const state = (snap.data() ?? {}) as Record<string, unknown>;
    if (state[`${prefix}LockToken`] !== input.token) return false;
    // Failed work backs off exponentially (1m, 2m, 4m, ... capped at 6h) so
    // hourly cron resumes cannot repeatedly recall the LLM during an outage.
    const attempts = Number(state[`${prefix}Attempts`] ?? 1);
    const cooldownMs = input.cooldownMs
      ?? (input.status === "failed" ? Math.min(6 * 3_600_000, 60_000 * 2 ** Math.max(0, attempts - 1)) : 0);
    tx.set(ref, {
      clubId: input.clubId,
      weekId: input.weekId,
      [`${prefix}Status`]: input.status,
      [`${prefix}LockToken`]: null,
      [`${prefix}LockExpiresAt`]: null,
      [`${prefix}CooldownUntil`]: cooldownMs ? now + cooldownMs : null,
      ...(input.status === "completed" ? { [`${prefix}CompletedAt`]: now } : {}),
      ...(input.outcome ? { [`${prefix}Outcome`]: input.outcome } : {}),
      [`${prefix}Checkpoint`]: input.status,
      [`${prefix}CheckpointAt`]: now,
      [`${prefix}HeartbeatAt`]: now,
      ...(input.extra ?? {}),
      updatedAt: now,
    }, { merge: true });
    return true;
  });
}

export const completeWeeklyOperation = (
  db: Firestore,
  input: { clubId: string; weekId: string; operation: WeeklyOperation; token: string; outcome: string; now?: number; extra?: Record<string, unknown> },
) => finishWeeklyOperation(db, { ...input, status: "completed" });

export const failWeeklyOperation = (
  db: Firestore,
  input: { clubId: string; weekId: string; operation: WeeklyOperation; token: string; outcome: string; cooldownMs?: number; now?: number; extra?: Record<string, unknown> },
) => finishWeeklyOperation(db, { ...input, status: "failed" });

export const skipWeeklyOperation = (
  db: Firestore,
  input: { clubId: string; weekId: string; operation: WeeklyOperation; token: string; outcome: string; cooldownMs?: number; now?: number },
) => finishWeeklyOperation(db, { ...input, status: "skipped", cooldownMs: input.cooldownMs ?? 60_000 });

export interface WeeklyLockRef {
  clubId: string;
  weekId: string;
  operation: WeeklyOperation;
  token: string;
}

/**
 * Extend a running operation's lock and record a checkpoint. Only the lock
 * owner can heartbeat; returns false when ownership was lost.
 */
export async function heartbeatWeeklyOperation(
  db: Firestore,
  input: WeeklyLockRef & { now?: number; lockTtlMs?: number; checkpoint?: string },
): Promise<boolean> {
  const now = input.now ?? Date.now();
  const prefix = input.operation;
  const ref = db.doc(`weekly_operations/${weeklyOperationId(input.clubId, input.weekId)}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const state = (snap.data() ?? {}) as Record<string, unknown>;
    if (state[`${prefix}LockToken`] !== input.token || state[`${prefix}Status`] !== "running") return false;
    const lockTtlMs = input.lockTtlMs ?? Number(state[`${prefix}LockTtlMs`] ?? 5 * 60_000);
    tx.set(ref, {
      [`${prefix}LockExpiresAt`]: now + lockTtlMs,
      [`${prefix}LockTtlMs`]: lockTtlMs,
      [`${prefix}HeartbeatAt`]: now,
      ...(input.checkpoint ? { [`${prefix}Checkpoint`]: input.checkpoint, [`${prefix}CheckpointAt`]: now } : {}),
      updatedAt: now,
    }, { merge: true });
    return true;
  });
}

/**
 * Run long work (an LLM call) while heartbeating the weekly lock, so the
 * lock cannot expire underneath it. Heartbeat failures are logged, never
 * thrown into the work; ownership is rechecked before committing results.
 */
export async function withLockHeartbeat<T>(
  db: Firestore,
  lock: WeeklyLockRef & { lockTtlMs?: number },
  fn: () => Promise<T>,
  options: {
    intervalMs?: number;
    now?: () => number;
    setIntervalFn?: typeof setInterval;
    clearIntervalFn?: typeof clearInterval;
  } = {},
): Promise<T> {
  const setIntervalFn = options.setIntervalFn ?? setInterval;
  const clearIntervalFn = options.clearIntervalFn ?? clearInterval;
  const now = options.now ?? Date.now;
  let inFlight = false;
  const timer = setIntervalFn(() => {
    if (inFlight) return;
    inFlight = true;
    heartbeatWeeklyOperation(db, { ...lock, now: now(), checkpoint: "ai_running" })
      .catch((error) => console.error("weekly lock heartbeat failed", {
        clubId: lock.clubId, weekId: lock.weekId, operation: lock.operation, error,
      }))
      .finally(() => { inFlight = false; });
  }, options.intervalMs ?? 60_000);
  (timer as { unref?: () => void }).unref?.();
  try {
    return await fn();
  } finally {
    clearIntervalFn(timer);
  }
}

/** Record the latest cron stage outcome on the per-club/week state document. */
export async function recordCronCheckpoint(
  db: Firestore,
  input: { clubId: string; weekId: string; runId: string; stage: string; outcome: string; now?: number },
): Promise<void> {
  const now = input.now ?? Date.now();
  await db.doc(`weekly_operations/${weeklyOperationId(input.clubId, input.weekId)}`).set({
    clubId: input.clubId,
    weekId: input.weekId,
    lastCronRunId: input.runId,
    lastCronStage: input.stage,
    lastCronOutcome: input.outcome,
    lastCronAt: now,
    updatedAt: now,
  }, { merge: true });
}
