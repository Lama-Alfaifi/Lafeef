import { collection, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { listDocs } from "@/lib/firebase/helpers";
import { apiPost } from "@/lib/api";
import type { PresidentAssignment } from "@/types";

export async function listMyPendingAssignments(uid: string): Promise<PresidentAssignment[]> {
  const items = await listDocs<PresidentAssignment>(query(collection(db, "president_assignments"), where("userId", "==", uid)));
  const now = Date.now();
  return items.filter((a) => a.status === "pending" && (a.expiresAt ?? a.createdAt + 7 * 24 * 60 * 60_000) > now);
}
/** Admin: all assignments (rules allow admin to read everything). */
export const listAllAssignments = () => listDocs<PresidentAssignment>(collection(db, "president_assignments"));

export const assignPresident = (clubId: string, userId: string) => apiPost("/api/admin/assign-president", { clubId, userId });
export const respondToAssignment = (assignmentId: string, accept: boolean) =>
  apiPost("/api/president/respond", { assignmentId, accept });
