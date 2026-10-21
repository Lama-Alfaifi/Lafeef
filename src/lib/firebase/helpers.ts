import { getDocs, type DocumentSnapshot, type Query } from "firebase/firestore";

export function withId<T>(snap: DocumentSnapshot): T {
  return { id: snap.id, ...snap.data() } as T;
}

export async function listDocs<T>(q: Query): Promise<T[]> {
  const snap = await getDocs(q);
  return snap.docs.map((d) => withId<T>(d));
}

/** Firestore rejects `undefined`; strip it so optional form fields can be passed straight through. */
export function clean<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}
