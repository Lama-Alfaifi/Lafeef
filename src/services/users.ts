import { doc, getDoc, collection, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { clean, collectDocs, listDocsPage } from "@/lib/firebase/helpers";
import type { PageRequest } from "@/lib/pagination";
import { apiPost } from "@/lib/api";
import type { UserProfile } from "@/types";
import { COLLECTION_SCHEMAS, parseFirestoreDoc } from "@/lib/data/schemas";

export async function getUser(uid: string): Promise<UserProfile | null> {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists()
    ? parseFirestoreDoc<UserProfile>("users", COLLECTION_SCHEMAS.users, s.id, { ...s.data(), uid: s.id })
    : null;
}

const SORT = [{ field: "createdAt", direction: "desc" as const }];
/** Admin only (enforced by rules), newest first. */
export const listUsersPage = (req: PageRequest = {}) =>
  listDocsPage<UserProfile>(collection(db, "users"), "users", SORT, req, { injectIdAs: "uid" });
export const listUsers = () =>
  collectDocs<UserProfile>(collection(db, "users"), "users", SORT, { injectIdAs: "uid" });

export async function updateOwnProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, "name" | "universityId" | "photoURL" | "interests">>,
) {
  await updateDoc(doc(db, "users", uid), clean(patch));
}


/** Admin grant/revoke; the server syncs Firestore role and custom claims. */
export const setAdminRole = (userId: string, admin: boolean) =>
  apiPost<{ uid: string; role: string }>("/api/admin/role", { userId, admin });
