import { doc, getDoc, getDocs, collection, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { clean } from "@/lib/firebase/helpers";
import type { UserProfile } from "@/types";

export async function getUser(uid: string): Promise<UserProfile | null> {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? ({ ...s.data(), uid: s.id } as UserProfile) : null;
}

/** Admin only (enforced by rules). */
export async function listUsers(): Promise<UserProfile[]> {
  const s = await getDocs(collection(db, "users"));
  return s.docs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile).sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateOwnProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, "name" | "universityId" | "photoURL" | "interests">>,
) {
  await updateDoc(doc(db, "users", uid), clean(patch));
}

