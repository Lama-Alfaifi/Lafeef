import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { parseClampedInt } from "@/lib/ai/config";

export interface NotificationInput {
  type: string;
  title: string;
  body: string;
  link?: string;
}

export type OutboxStatus = "pending" | "processing" | "delivered" | "dead";

export interface OutboxEntry extends NotificationInput {
  id: string;
  userId: string;
  dedupeKey: string;
  status: OutboxStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: number;
  createdAt: number;
  updatedAt: number;
  deliveredAt?: number;
  deadAt?: number;
  lastErrorCode?: string;
  lockToken?: string | null;
  lockExpiresAt?: number | null;
}

export interface NotificationConfig {
  maxAttempts: number;
  retryBaseMs: number;
  retryMaxMs: number;
  batchSize: number;
  retentionDays: number;
}

export function resolveNotificationConfig(
  source: Record<string, string | undefined> = process.env,
): NotificationConfig {
  return {
    maxAttempts: parseClampedInt(source.NOTIFICATION_MAX_ATTEMPTS, 5, 1, 10),
    retryBaseMs: parseClampedInt(source.NOTIFICATION_RETRY_BASE_MS, 60_000, 1_000, 3_600_000),
    retryMaxMs: parseClampedInt(source.NOTIFICATION_RETRY_MAX_MS, 3_600_000, 60_000, 86_400_000),
    batchSize: parseClampedInt(source.NOTIFICATION_BATCH_SIZE, 100, 1, 500),
    retentionDays: parseClampedInt(source.NOTIFICATION_OUTBOX_RETENTION_DAYS, 30, 7, 365),
  };
}

const safeId = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, "_");

/** Deterministic id: one outbox entry and one notification per dedupe key + recipient. */
export function notificationDocId(dedupeKey: string, userId: string): string {
  const legacy = `${safeId(dedupeKey)}_${safeId(userId)}`;
  if (legacy.length <= 180) return legacy;
  return `n_${createHash("sha256").update(`${dedupeKey}\0${userId}`).digest("hex").slice(0, 48)}`;
}

export interface QueueOptions {
  dedupeKey: string;
  now?: number;
  maxAttempts?: number;
}

/**
 * Queue notifications inside the caller's transaction, so the core write and
 * its notifications commit or roll back together. Call after the caller's
 * reads and before its other writes (Firestore reads-before-writes rule).
 * Existing entries (pending, delivered or dead) are never reset.
 */
export async function queueNotificationsTx(
  tx: Transaction,
  db: Firestore,
  userIds: string | string[],
  input: NotificationInput,
  options: QueueOptions,
): Promise<string[]> {
  const ids = [...new Set(Array.isArray(userIds) ? userIds : [userIds])].filter(Boolean);
  const now = options.now ?? Date.now();
  const refs = ids.map((userId) => db.doc(`notification_outbox/${notificationDocId(options.dedupeKey, userId)}`));
  const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
  snaps.forEach((snap, index) => {
    if (snap.exists) return;
    tx.set(refs[index]!, {
      userId: ids[index],
      dedupeKey: options.dedupeKey,
      ...input,
      status: "pending",
      attempts: 0,
      maxAttempts: options.maxAttempts ?? resolveNotificationConfig().maxAttempts,
      nextAttemptAt: now,
      createdAt: now,
      updatedAt: now,
      lockToken: null,
      lockExpiresAt: null,
    });
  });
  return refs.map((ref) => ref.id);
}

/** Enqueue outside a core transaction (still deduped and durable). */
export async function enqueueNotifications(
  db: Firestore,
  userIds: string | string[],
  input: NotificationInput,
  options: QueueOptions,
): Promise<string[]> {
  const ids = [...new Set(Array.isArray(userIds) ? userIds : [userIds])].filter(Boolean);
  const queued: string[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    queued.push(...await db.runTransaction((tx) => queueNotificationsTx(tx, db, chunk, input, options)));
  }
  return queued;
}

export interface ProcessOptions {
  now?: number;
  limit?: number;
  config?: Partial<NotificationConfig>;
  random?: () => number;
  /** Test seam replacing the notification write. */
  deliver?: (entry: OutboxEntry) => Promise<void>;
  cleanup?: boolean;
}

export interface ProcessSummary {
  claimed: number;
  delivered: number;
  retried: number;
  dead: number;
  skipped: number;
  cleaned: number;
}

const LOCK_TTL_MS = 2 * 60_000;

function errorCode(error: unknown): string {
  if (error && typeof error === "object") {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code.length <= 80) return code;
    if (error instanceof Error && error.name) return error.name.slice(0, 80);
  }
  return "delivery_failed";
}

async function defaultDeliver(db: Firestore, entry: OutboxEntry, now: number): Promise<void> {
  const ref = db.doc(`notifications/${entry.id}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      tx.set(ref, {
        userId: entry.userId, type: entry.type, title: entry.title, body: entry.body,
        ...(entry.link ? { link: entry.link } : {}),
        read: false, createdAt: entry.createdAt ?? now,
      });
    }
  });
}

type ClaimResult =
  | { outcome: "claimed"; entry: OutboxEntry; token: string }
  | { outcome: "skipped" | "dead" };

async function claimEntry(db: Firestore, id: string, now: number): Promise<ClaimResult> {
  const ref = db.doc(`notification_outbox/${id}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { outcome: "skipped" } as const;
    const data = snap.data() as Omit<OutboxEntry, "id">;
    const due = (data.status === "pending" && data.nextAttemptAt <= now)
      || (data.status === "processing" && (data.lockExpiresAt ?? 0) <= now);
    if (!due) return { outcome: "skipped" } as const;
    if (data.attempts >= data.maxAttempts) {
      tx.update(ref, { status: "dead", deadAt: now, lockToken: null, lockExpiresAt: null, updatedAt: now });
      return { outcome: "dead" } as const;
    }
    const token = randomUUID();
    const entry: OutboxEntry = {
      ...data, id, status: "processing", attempts: data.attempts + 1,
      lockToken: token, lockExpiresAt: now + LOCK_TTL_MS, updatedAt: now,
    };
    tx.update(ref, {
      status: "processing", attempts: entry.attempts, lockToken: token,
      lockExpiresAt: entry.lockExpiresAt, updatedAt: now,
    });
    return { outcome: "claimed", entry, token } as const;
  });
}

async function finishEntry(
  db: Firestore,
  entry: OutboxEntry,
  token: string,
  result: { ok: true } | { ok: false; error: unknown },
  now: number,
  config: NotificationConfig,
  random: () => number,
): Promise<"delivered" | "retried" | "dead" | "skipped"> {
  const ref = db.doc(`notification_outbox/${entry.id}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.lockToken !== token) return "skipped" as const;
    if (result.ok) {
      tx.update(ref, {
        status: "delivered", deliveredAt: now, lockToken: null, lockExpiresAt: null, updatedAt: now,
      });
      return "delivered" as const;
    }
    if (entry.attempts >= entry.maxAttempts) {
      tx.update(ref, {
        status: "dead", deadAt: now, lastErrorCode: errorCode(result.error),
        lockToken: null, lockExpiresAt: null, updatedAt: now,
      });
      return "dead" as const;
    }
    const cap = Math.min(config.retryMaxMs, config.retryBaseMs * 2 ** Math.max(0, entry.attempts - 1));
    const delay = Math.floor(Math.min(1, Math.max(0, random())) * cap);
    tx.update(ref, {
      status: "pending", nextAttemptAt: now + delay, lastErrorCode: errorCode(result.error),
      lockToken: null, lockExpiresAt: null, updatedAt: now,
    });
    return "retried" as const;
  });
}

async function processEntries(db: Firestore, ids: string[], options: ProcessOptions): Promise<ProcessSummary> {
  const config = { ...resolveNotificationConfig(), ...options.config };
  const now = options.now ?? Date.now();
  const random = options.random ?? Math.random;
  const summary: ProcessSummary = { claimed: 0, delivered: 0, retried: 0, dead: 0, skipped: 0, cleaned: 0 };
  const queue = [...new Set(ids)];
  const workers = Array.from({ length: Math.min(5, queue.length) }, async () => {
    for (;;) {
      const id = queue.shift();
      if (!id) return;
      let claim: ClaimResult;
      try {
        claim = await claimEntry(db, id, now);
      } catch (error) {
        // One entry's storage failure never stops the batch.
        console.error("notification outbox claim failed", { id, error });
        summary.skipped++;
        continue;
      }
      if (claim.outcome !== "claimed") {
        summary[claim.outcome === "dead" ? "dead" : "skipped"]++;
        continue;
      }
      summary.claimed++;
      let outcome: "delivered" | "retried" | "dead" | "skipped";
      try {
        if (options.deliver) await options.deliver(claim.entry);
        else await defaultDeliver(db, claim.entry, now);
        outcome = await finishEntry(db, claim.entry, claim.token, { ok: true }, now, config, random);
      } catch (error) {
        outcome = await finishEntry(db, claim.entry, claim.token, { ok: false, error }, now, config, random);
      }
      summary[outcome]++;
    }
  });
  await Promise.all(workers);
  return summary;
}

/** Attempt delivery of specific entries now (best-effort fast path after enqueue). */
export async function processOutboxEntries(
  db: Firestore,
  ids: string[],
  options: ProcessOptions = {},
): Promise<ProcessSummary> {
  return processEntries(db, ids, options);
}

/**
 * Processor: claim due pending entries and expired processing locks, deliver
 * with backoff/dead-letter, and clean delivered entries past retention.
 * One entry failing never stops the batch.
 */
export async function processNotificationOutbox(
  db: Firestore,
  options: ProcessOptions = {},
): Promise<ProcessSummary> {
  const config = { ...resolveNotificationConfig(), ...options.config };
  const now = options.now ?? Date.now();
  const limit = options.limit ?? config.batchSize;
  const [pending, expired] = await Promise.all([
    db.collection("notification_outbox").where("status", "==", "pending")
      .where("nextAttemptAt", "<=", now).orderBy("nextAttemptAt").limit(limit).get(),
    db.collection("notification_outbox").where("status", "==", "processing")
      .where("lockExpiresAt", "<=", now).orderBy("lockExpiresAt").limit(limit).get(),
  ]);
  const ids = [...new Set([...pending.docs, ...expired.docs].map((d) => d.id))].slice(0, limit);
  const summary = await processEntries(db, ids, options);

  if (options.cleanup !== false) {
    const cutoff = now - config.retentionDays * 86_400_000;
    const old = await db.collection("notification_outbox").where("status", "==", "delivered")
      .where("deliveredAt", "<=", cutoff).orderBy("deliveredAt").limit(200).get();
    if (!old.empty) {
      const batch = db.batch();
      old.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
      summary.cleaned = old.size;
    }
  }
  return summary;
}
