import { apiGet, apiPost } from "@/lib/api";
import type { Announcement, FeedAnnouncement } from "@/types/announcements";

export const postAnnouncement = (input: { clubId: string; title: string; body: string; pinned?: boolean }) =>
  apiPost<{ id: string; notified: number }>("/api/president/announcements", input);

export const deleteAnnouncement = (id: string) =>
  apiPost<{ ok: true }>("/api/president/announcements/delete", { id });

export const listClubAnnouncements = (clubId: string) =>
  apiGet<{ announcements: Announcement[] }>(`/api/announcements?clubId=${encodeURIComponent(clubId)}`);

export const getAnnouncementFeed = () => apiGet<{ announcements: FeedAnnouncement[] }>("/api/announcements/feed");