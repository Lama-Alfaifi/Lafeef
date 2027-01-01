import {
  collection, doc, getCountFromServer, limit, onSnapshot, orderBy, query, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { withId } from "@/lib/firebase/helpers";
import { chunk, clampLimit } from "@/lib/pagination";
import type { AppNotification } from "@/types";

/** Firestore write batches are capped at 500; stay safely below. */
export const MARK_ALL_READ_CHUNK = 400;

/**
 * Live subscription to the newest notifications (bounded; raise `maxItems`
 * for load-more). Returns the unsubscribe function. Sorted newest first.
 */
export function subscribeNotifications(
  uid: string,
  cb: (items: AppNotification[]) => void,
  onError?: (e: Error) => void,
  maxItems = 100,
) {
  return onSnapshot(
    query(
      collection(db, "notifications"),
      where("userId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(clampLimit(maxItems, 100, 500)),
    ),
    (snap) => cb(snap.docs.flatMap((d) => {
      const n = withId<AppNotification>(d, "notifications");
      return n ? [n] : [];
    })),
    (e) => onError?.(e),
  );
}

/** Exact unread count via aggregation, refreshed whenever unread rows change. */
export function subscribeUnreadCount(uid: string, cb: (count: number) => void, onError?: (e: Error) => void) {
  const unread = query(
    collection(db, "notifications"), where("userId", "==", uid), where("read", "==", false),
  );
  return onSnapshot(
    query(unread, limit(1)),
    () => {
      getCountFromServer(unread)
        .then((snap) => cb(snap.data().count))
        .catch((e: Error) => onError?.(e));
    },
    (e) => onError?.(e),
  );
}

export const markRead = (id: string) => updateDoc(doc(db, "notifications", id), { read: true });

/** Marks every given unread notification read, in batch-limit-safe chunks. */
export async function markAllRead(items: AppNotification[]) {
  const unread = items.filter((n) => !n.read);
  for (const group of chunk(unread, MARK_ALL_READ_CHUNK)) {
    const batch = writeBatch(db);
    group.forEach((n) => batch.update(doc(db, "notifications", n.id), { read: true }));
    await batch.commit();
  }
}
