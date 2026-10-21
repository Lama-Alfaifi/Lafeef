import type { Millis } from "@/types";

/** announcements/{id} — written by the server only. */
export interface Announcement {
  id: string;
  clubId: string;
  title: string;
  body: string;
  pinned: boolean;
  createdBy: string;
  createdAt: Millis;
}

export interface FeedAnnouncement extends Announcement {
  clubName: string;
}