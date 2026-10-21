import { addDoc, collection, deleteDoc, doc, query, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { listDocs } from "@/lib/firebase/helpers";
import type { ClubActivity, ClubEvent } from "@/types";

/** Events and activities share the same shape of operations; the date field differs. */
export const listClubEvents = async (clubId: string) =>
  (await listDocs<ClubEvent>(query(collection(db, "events"), where("clubId", "==", clubId)))).sort((a, b) => b.startsAt - a.startsAt);
export const listAllEvents = async () =>
  (await listDocs<ClubEvent>(collection(db, "events"))).sort((a, b) => a.startsAt - b.startsAt);
export const createEvent = (e: Omit<ClubEvent, "id">) => addDoc(collection(db, "events"), JSON.parse(JSON.stringify(e)));
export const updateEvent = (id: string, patch: Partial<Omit<ClubEvent, "id" | "clubId" | "createdBy">>) =>
  updateDoc(doc(db, "events", id), JSON.parse(JSON.stringify(patch)));
export const deleteEvent = (id: string) => deleteDoc(doc(db, "events", id));

export const listClubActivities = async (clubId: string) =>
  (await listDocs<ClubActivity>(query(collection(db, "activities"), where("clubId", "==", clubId)))).sort((a, b) => b.occurredAt - a.occurredAt);
export const createActivity = (a: Omit<ClubActivity, "id">) => addDoc(collection(db, "activities"), a);
export const updateActivity = (id: string, patch: Partial<Pick<ClubActivity, "title" | "description" | "occurredAt">>) =>
  updateDoc(doc(db, "activities", id), patch);
export const deleteActivity = (id: string) => deleteDoc(doc(db, "activities", id));
