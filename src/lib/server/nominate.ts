import "server-only";
import type { Firestore, WriteBatch } from "firebase-admin/firestore";
import { HttpError } from "./http";

/**
 * Validates a president nomination and queues its writes on `batch` (the caller commits, so a nomination can be
 * part of a larger atomic change such as creating a club). Nothing changes for the user until they accept.
 */
export async function queueNomination(
  db: Firestore,
  batch: WriteBatch,
  a: { clubId: string; currentPresidentId: string | null; userId: string; adminUid: string; replacePending: boolean },
): Promise<string> {
  const target = await db.doc(`users/${a.userId}`).get();
  if (!target.exists) throw new HttpError(404, "User not found");
  if (target.data()!.role !== "student") throw new HttpError(409, "Only students can be assigned as president");
  if (a.currentPresidentId === a.userId) throw new HttpError(409, "This user is already the president");

  if (a.replacePending) {
    const pending = await db.collection("president_assignments").where("clubId", "==", a.clubId).where("status", "==", "pending").get();
    pending.docs.forEach((d) => batch.update(d.ref, { status: "cancelled", respondedAt: Date.now() }));
  }
  const ref = db.collection("president_assignments").doc();
  batch.set(ref, { clubId: a.clubId, userId: a.userId, assignedBy: a.adminUid, status: "pending", createdAt: Date.now() });
  return ref.id;
}