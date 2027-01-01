import { FieldPath } from "firebase-admin/firestore";

/** Full collection scan in bounded cursor chunks (never one unbounded read). */
export async function scanCollection(db, name, { chunkSize = 500, maxItems = 100_000 } = {}) {
  const docs = [];
  let last = null;
  for (;;) {
    let query = db.collection(name).orderBy(FieldPath.documentId()).limit(chunkSize);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    docs.push(...snap.docs);
    if (docs.length > maxItems) throw new Error(`${name} exceeds the ${maxItems}-document scan limit`);
    if (snap.size < chunkSize) return docs;
    last = snap.docs.at(-1).id;
  }
}
