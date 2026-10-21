import { collection, doc, getDoc, query, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { clean, listDocs, withId } from "@/lib/firebase/helpers";
import { apiPost } from "@/lib/api";
import type { Club, ClubStatus } from "@/types";

export type ClubInput = Omit<Club, "id" | "presidentId" | "createdAt" | "updatedAt">;

export async function listClubs(): Promise<Club[]> {
  const items = await listDocs<Club>(collection(db, "clubs"));
  return items.sort((a, b) => a.name.localeCompare(b.name));
}
export async function listActiveClubs(): Promise<Club[]> {
  return (await listClubs()).filter((c) => c.status === "active");
}
export async function getClub(id: string): Promise<Club | null> {
  const s = await getDoc(doc(db, "clubs", id));
  return s.exists() ? withId<Club>(s) : null;
}
export async function getClubByPresident(uid: string): Promise<Club | null> {
  const items = await listDocs<Club>(query(collection(db, "clubs"), where("presidentId", "==", uid)));
  return items[0] ?? null;
}
/**
 * Admin only, via the server so the club and its optional president nomination are created together
 * (all or nothing). presidentId always starts null; it is set when the nominee accepts.
 */
export async function createClub(input: ClubInput, presidentId?: string): Promise<string> {
  const { id } = await apiPost<{ id: string }>("/api/admin/clubs", { club: input, presidentId });
  return id;
}
export const updateClub = (id: string, patch: Partial<ClubInput>) =>
  updateDoc(doc(db, "clubs", id), clean({ ...patch, updatedAt: Date.now() }));
export const setClubStatus = (id: string, status: ClubStatus) =>
  updateDoc(doc(db, "clubs", id), { status, updatedAt: Date.now() });