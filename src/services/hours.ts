import { deleteField, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";

/** President/admin only (enforced by the Firestore rules). `null` removes the hours. */
export const setEventHours = (eventId: string, hours: number | null) =>
  updateDoc(doc(db, "events", eventId), { hours: hours === null ? deleteField() : hours });