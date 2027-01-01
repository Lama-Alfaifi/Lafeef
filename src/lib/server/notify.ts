import "server-only";
import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import {
  enqueueNotifications, processNotificationOutbox, processOutboxEntries, resolveNotificationConfig,
  type NotificationInput, type ProcessOptions, type ProcessSummary,
} from "./domain/notificationOutbox";

export type { NotificationInput, ProcessSummary };
export { queueNotificationsTx } from "./domain/notificationOutbox";
import { scanAll } from "./pagination";
import { incrementCounter, logEvent, reportError } from "./observability";

export interface NotifyOptions {
  /** Stable key for an idempotent side effect; one notification per recipient per key. */
  dedupeKey?: string;
  db?: Firestore;
  now?: number;
}

/**
 * Enqueue into the durable outbox, then attempt immediate delivery.
 * Delivery failure leaves a pending entry for the processor; it never
 * duplicates (deterministic ids) and never fails the caller via safeNotify.
 */
export async function notify(
  userIds: string | string[],
  n: NotificationInput,
  options: NotifyOptions = {},
): Promise<ProcessSummary & { queued: number }> {
  const db = options.db ?? adminDb();
  const now = options.now ?? Date.now();
  const ids = await enqueueNotifications(db, userIds, n, {
    dedupeKey: options.dedupeKey ?? `auto-${randomUUID()}`,
    now,
  });
  // Immediate delivery is capped; the processor cron drains the rest.
  const summary = await processOutboxEntries(db, ids.slice(0, resolveNotificationConfig().batchSize), { now });
  return { ...summary, queued: ids.length };
}

/** Notification failures must not fail the committed core operation. */
export async function safeNotify(
  userIds: string | string[],
  n: NotificationInput,
  options: NotifyOptions = {},
): Promise<boolean> {
  try {
    const summary = await notify(userIds, n, options);
    incrementCounter("notifications_delivered", summary.delivered);
    incrementCounter("notifications_retried", summary.retried);
    incrementCounter("notifications_dead", summary.dead);
    if (summary.retried > 0 || summary.dead > 0) {
      logEvent("notification_delivery_deferred", {
        type: n.type, retried: summary.retried, dead: summary.dead,
      }, "warn");
    }
    return true;
  } catch (error) {
    reportError("notification_side_effect_failed", error, { fields: { type: n.type } });
    return false;
  }
}

/** Best-effort outbox processing; failures leave entries for the next run. */
export async function safeProcessNotifications(
  db: Firestore = adminDb(),
  options: ProcessOptions & { ids?: string[] } = {},
): Promise<ProcessSummary | null> {
  try {
    const { ids, ...processOptions } = options;
    return ids
      ? await processOutboxEntries(db, ids.slice(0, processOptions.limit ?? resolveNotificationConfig().batchSize), processOptions)
      : await processNotificationOutbox(db, processOptions);
  } catch (error) {
    reportError("notification_outbox_failed", error);
    return null;
  }
}

export async function adminUserIds(db: Firestore = adminDb()): Promise<string[]> {
  const docs = await scanAll(db.collection("users").where("role", "==", "admin"), [{ field: "createdAt" }]);
  return docs.map((d) => d.id);
}
