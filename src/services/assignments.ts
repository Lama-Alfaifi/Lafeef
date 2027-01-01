import { collection, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { collectDocs, listDocsPage } from "@/lib/firebase/helpers";
import type { PageRequest } from "@/lib/pagination";
import { apiPost } from "@/lib/api";
import type { PresidentAssignment } from "@/types";

const SORT = [{ field: "createdAt", direction: "desc" as const }];

export async function listMyPendingAssignments(uid: string): Promise<PresidentAssignment[]> {
  const items = await collectDocs<PresidentAssignment>(
    query(collection(db, "president_assignments"), where("userId", "==", uid), where("status", "==", "pending")),
    "president_assignments", SORT,
  );
  const now = Date.now();
  return items.filter((a) => (a.expiresAt ?? a.createdAt + 7 * 24 * 60 * 60_000) > now);
}
/** Admin: assignments page (rules allow admin to read everything). */
export const listAllAssignmentsPage = (req: PageRequest = {}) =>
  listDocsPage<PresidentAssignment>(collection(db, "president_assignments"), "president_assignments", SORT, req);
export const listAllAssignments = () =>
  collectDocs<PresidentAssignment>(collection(db, "president_assignments"), "president_assignments", SORT);

export const assignPresident = (clubId: string, userId: string) => apiPost("/api/admin/assign-president", { clubId, userId });
export const respondToAssignment = (assignmentId: string, accept: boolean) =>
  apiPost("/api/president/respond", { assignmentId, accept });
