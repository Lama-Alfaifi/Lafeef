import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { clean } from "@/lib/firebase/helpers";
import { apiGet, apiPost } from "@/lib/api";
import type { Club, ClubStatus } from "@/types";
import { clubSchema } from "@/lib/data/schemas";
import { collectPages, type Page, type PageRequest } from "@/lib/pagination";

export type ClubInput = Omit<Club, "id" | "presidentId" | "createdAt" | "updatedAt">;

/**
 * Server-filtered clubs: inactive clubs and contact details are only
 * returned to admins, the club president and approved members.
 */
export async function listClubsPage(req: PageRequest = {}): Promise<Page<Club>> {
  const params = new URLSearchParams();
  if (req.limit) params.set("limit", String(req.limit));
  if (req.cursor) params.set("cursor", req.cursor);
  const data = await apiGet<{ clubs: Club[]; nextCursor: string | null; hasMore: boolean; limit: number }>(
    `/api/clubs?${params}`,
  );
  return { items: data.clubs, nextCursor: data.nextCursor, hasMore: data.hasMore, limit: data.limit };
}
/** All visible clubs via bounded pages (aggregates/exports; capped scan). */
export const listClubs = () => collectPages((req) => listClubsPage(req));
export async function listActiveClubs(): Promise<Club[]> {
  return (await listClubs()).filter((c) => c.status === "active");
}
export async function getClub(id: string): Promise<Club | null> {
  try {
    const { club } = await apiGet<{ club: Club }>(`/api/clubs/${encodeURIComponent(id)}`);
    return club;
  } catch {
    return null;
  }
}
export async function getClubByPresident(uid: string): Promise<Club | null> {
  const clubs = await listClubs();
  return clubs.find((c) => c.presidentId === uid) ?? null;
}
/**
 * Admin only, via the server so the club and its optional president nomination are created together
 * (all or nothing). presidentId always starts null; it is set when the nominee accepts.
 */
export async function createClub(input: ClubInput, presidentId?: string): Promise<string> {
  const { id } = await apiPost<{ id: string }>("/api/admin/clubs", { club: input, presidentId });
  return id;
}
export const updateClub = (id: string, patch: Partial<ClubInput>) => {
  clubSchema.partial().parse(clean(patch));
  return updateDoc(doc(db, "clubs", id), clean({ ...patch, updatedAt: Date.now() }));
};
export const setClubStatus = (id: string, status: ClubStatus) =>
  updateDoc(doc(db, "clubs", id), { status, updatedAt: Date.now() });
