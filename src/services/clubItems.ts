import { addDoc, collection, deleteDoc, doc, query, updateDoc, where } from "firebase/firestore";
import { apiPost } from "@/lib/api";
import { db } from "@/lib/firebase/client";
import { listDocs } from "@/lib/firebase/helpers";
import type { ClubActivity, ClubEvent } from "@/types";

/** Events and activities share the same shape of operations; the date field differs. */
const visibleEvents = (events: ClubEvent[]) => events.filter((e) => !e.archivedAt);
export const listClubEvents = async (clubId: string) =>
  visibleEvents(await listDocs<ClubEvent>(query(collection(db, "events"), where("clubId", "==", clubId)))).sort((a, b) => b.startsAt - a.startsAt);
export const listAllEvents = async () =>
  visibleEvents(await listDocs<ClubEvent>(collection(db, "events"))).sort((a, b) => a.startsAt - b.startsAt);
/** Achievement history needs archived events for legacy attendance without an hours snapshot. */
export const listAllEventsIncludingArchived = async () =>
  (await listDocs<ClubEvent>(collection(db, "events"))).sort((a, b) => a.startsAt - b.startsAt);
export const createEvent = (e: Omit<ClubEvent, "id">) => addDoc(collection(db, "events"), JSON.parse(JSON.stringify(e)));
export const updateEvent = (id: string, patch: Partial<Omit<ClubEvent, "id" | "clubId" | "createdBy">>) =>
  updateDoc(doc(db, "events", id), JSON.parse(JSON.stringify(patch)));
/** Server archives instead of deleting when attendance exists. Name kept for existing UI call sites. */
export const deleteEvent = (id: string) => apiPost<{ ok: true; archived: boolean }>("/api/events/archive", { eventId: id });

export const listClubActivities = async (clubId: string) =>
  (await listDocs<ClubActivity>(query(collection(db, "activities"), where("clubId", "==", clubId)))).sort((a, b) => b.occurredAt - a.occurredAt);
export const createActivity = (a: Omit<ClubActivity, "id">) => addDoc(collection(db, "activities"), a);
export const updateActivity = (id: string, patch: Partial<Pick<ClubActivity, "title" | "description" | "occurredAt">>) =>
  updateDoc(doc(db, "activities", id), patch);
export const deleteActivity = (id: string) => deleteDoc(doc(db, "activities", id));
