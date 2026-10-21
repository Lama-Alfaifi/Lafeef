import { collection, doc, onSnapshot, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { withId } from "@/lib/firebase/helpers";
import type { AppNotification } from "@/types";

/** Live subscription; returns the unsubscribe function. Sorted newest first. */
export function subscribeNotifications(uid: string, cb: (items: AppNotification[]) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    query(collection(db, "notifications"), where("userId", "==", uid)),
    (snap) => cb(snap.docs.map((d) => withId<AppNotification>(d)).sort((a, b) => b.createdAt - a.createdAt)),
    (e) => onError?.(e),
  );
}
export const markRead = (id: string) => updateDoc(doc(db, "notifications", id), { read: true });
export async function markAllRead(items: AppNotification[]) {
  const unread = items.filter((n) => !n.read);
  const batch = writeBatch(db);
  unread.forEach((n) => batch.update(doc(db, "notifications", n.id), { read: true }));
  await batch.commit();
}
