import type { Millis } from "@/types";

/** event_rsvps/{eventId_userId} — written by the server only. */
export interface EventRsvp {
  eventId: string;
  clubId: string;
  userId: string;
  createdAt: Millis;
}

/** event_attendance/{eventId_userId} — written by the server only. */
export interface EventAttendance {
  eventId: string;
  clubId: string;
  userId: string;
  checkedInAt: Millis;
  checkedInBy: string;
  /** Snapshot of event hours at check-in; later event edits must not rewrite earned hours. */
  hoursAwarded?: number;
  hoursSource?: "checkin_snapshot" | "legacy_event_snapshot";
}