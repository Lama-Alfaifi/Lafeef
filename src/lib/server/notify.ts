import "server-only";
import { adminDb } from "@/lib/firebase/admin";

export interface NotificationInput { type: string; title: string; body: string; link?: string }

/** Writes one notification per recipient (server-only; clients cannot create notifications). */
export async function notify(userIds: string | string[], n: NotificationInput) {
  const ids = [...new Set(Array.isArray(userIds) ? userIds : [userIds])].filter(Boolean);
  const db = adminDb();
  for (let i = 0; i < ids.length; i += 400) {
    const batch = db.batch();
    for (const userId of ids.slice(i, i + 400)) {
      batch.set(db.collection("notifications").doc(), { userId, ...n, read: false, createdAt: Date.now() });
    }
    await batch.commit();
  }
}

export async function adminUserIds(): Promise<string[]> {
  const snap = await adminDb().collection("users").where("role", "==", "admin").get();
  return snap.docs.map((d) => d.id);
}
