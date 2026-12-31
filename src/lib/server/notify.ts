import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";

export interface NotificationInput { type: string; title: string; body: string; link?: string }
export interface NotifyOptions {
  /** Stable key for an idempotent side effect; one notification per recipient per key. */
  dedupeKey?: string;
  db?: Firestore;
  now?: number;
}

const safeId = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 180);

/** Writes one notification per recipient (server-only; clients cannot create notifications). */
export async function notify(userIds: string | string[], n: NotificationInput, options: NotifyOptions = {}) {
  const ids = [...new Set(Array.isArray(userIds) ? userIds : [userIds])].filter(Boolean);
  const db = options.db ?? adminDb();
  const now = options.now ?? Date.now();
  for (let i = 0; i < ids.length; i += 400) {
    const chunk = ids.slice(i, i + 400);
    if (options.dedupeKey) {
      const refs = chunk.map((userId) => db.doc(`notifications/${safeId(options.dedupeKey!)}_${safeId(userId)}`));
      await db.runTransaction(async (tx) => {
        const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
        snaps.forEach((snap, index) => {
          if (!snap.exists) tx.set(refs[index]!, { userId: chunk[index], ...n, read: false, createdAt: now });
        });
      });
    } else {
      const batch = db.batch();
      for (const userId of chunk) {
        batch.set(db.collection("notifications").doc(), { userId, ...n, read: false, createdAt: now });
      }
      await batch.commit();
    }
  }
}

/** Notification failures must not fail the committed core operation. */
export async function safeNotify(
  userIds: string | string[],
  n: NotificationInput,
  options: NotifyOptions = {},
): Promise<boolean> {
  try {
    await notify(userIds, n, options);
    return true;
  } catch (error) {
    console.error("notification side effect failed", { type: n.type, dedupeKey: options.dedupeKey, error });
    return false;
  }
}

export async function adminUserIds(db: Firestore = adminDb()): Promise<string[]> {
  const snap = await db.collection("users").where("role", "==", "admin").get();
  return snap.docs.map((d) => d.id);
}
