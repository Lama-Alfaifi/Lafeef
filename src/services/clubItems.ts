import { addDoc, collection, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { apiGet, apiPost } from "@/lib/api";
import { db } from "@/lib/firebase/client";
import type { ClubActivity, ClubEvent } from "@/types";
import { activitySchema, eventSchema } from "@/lib/data/schemas";
import { collectPages, type Page, type PageRequest } from "@/lib/pagination";

/** Server-filtered events: non-members get title/time only, inactive clubs are hidden. */
async function fetchEventsPage(base: URLSearchParams, req: PageRequest = {}): Promise<Page<ClubEvent>> {
  const params = new URLSearchParams(base);
  if (req.limit) params.set("limit", String(req.limit));
  if (req.cursor) params.set("cursor", req.cursor);
  const data = await apiGet<{ events: ClubEvent[]; nextCursor: string | null; hasMore: boolean; limit: number }>(
    `/api/events?${params}`,
  );
  return { items: data.events, nextCursor: data.nextCursor, hasMore: data.hasMore, limit: data.limit };
}
export const listEventsPage = (req: PageRequest = {}) => fetchEventsPage(new URLSearchParams(), req);
export const listClubEventsPage = (clubId: string, req: PageRequest = {}) =>
  fetchEventsPage(new URLSearchParams({ clubId }), req);
export const listClubEvents = async (clubId: string) =>
  (await collectPages((req) => listClubEventsPage(clubId, req))).sort((a, b) => b.startsAt - a.startsAt);
export const listAllEvents = () => collectPages((req) => listEventsPage(req));
/** Achievement history needs archived events for legacy attendance without an hours snapshot. */
export const listAllEventsIncludingArchived = () =>
  collectPages((req) => fetchEventsPage(new URLSearchParams({ includeArchived: "1" }), req));
export const createEvent = (e: Omit<ClubEvent, "id">) => {
  const data = JSON.parse(JSON.stringify(e)) as Record<string, unknown>;
  eventSchema.parse({ id: "new", ...data });
  return addDoc(collection(db, "events"), data);
};
export const updateEvent = (id: string, patch: Partial<Omit<ClubEvent, "id" | "clubId" | "createdBy">>) => {
  eventSchema.partial().parse(patch);
  return updateDoc(doc(db, "events", id), JSON.parse(JSON.stringify(patch)));
};
/** Server archives instead of deleting when attendance exists. Name kept for existing UI call sites. */
export const deleteEvent = (id: string) => apiPost<{ ok: true; archived: boolean }>("/api/events/archive", { eventId: id });

export async function listClubActivitiesPage(clubId: string, req: PageRequest = {}): Promise<Page<ClubActivity>> {
  const params = new URLSearchParams({ clubId });
  if (req.limit) params.set("limit", String(req.limit));
  if (req.cursor) params.set("cursor", req.cursor);
  const data = await apiGet<{ activities: ClubActivity[]; nextCursor: string | null; hasMore: boolean; limit: number }>(
    `/api/activities?${params}`,
  );
  return { items: data.activities, nextCursor: data.nextCursor, hasMore: data.hasMore, limit: data.limit };
}
export const listClubActivities = (clubId: string) =>
  collectPages((req) => listClubActivitiesPage(clubId, req));
export const createActivity = (a: Omit<ClubActivity, "id">) => {
  activitySchema.parse({ id: "new", ...a });
  return addDoc(collection(db, "activities"), a);
};
export const updateActivity = (id: string, patch: Partial<Pick<ClubActivity, "title" | "description" | "occurredAt">>) => {
  activitySchema.partial().parse(patch);
  return updateDoc(doc(db, "activities", id), patch);
};
export const deleteActivity = (id: string) => deleteDoc(doc(db, "activities", id));
