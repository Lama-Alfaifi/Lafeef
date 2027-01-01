import { apiGet, apiPost } from "@/lib/api";
import { collectPages, type Page, type PageRequest } from "@/lib/pagination";
import type { Announcement, FeedAnnouncement } from "@/types/announcements";

export const postAnnouncement = (input: { clubId: string; title: string; body: string; pinned?: boolean }) =>
  apiPost<{ id: string; notified: number }>("/api/president/announcements", input);

export const deleteAnnouncement = (id: string) =>
  apiPost<{ ok: true }>("/api/president/announcements/delete", { id });

type Paged<T> = { announcements: T[]; nextCursor: string | null; hasMore: boolean; limit: number };
const toPage = <T,>(data: Paged<T>): Page<T> => ({
  items: data.announcements, nextCursor: data.nextCursor, hasMore: data.hasMore, limit: data.limit,
});
const params = (base: Record<string, string>, req: PageRequest) => {
  const p = new URLSearchParams(base);
  if (req.limit) p.set("limit", String(req.limit));
  if (req.cursor) p.set("cursor", req.cursor);
  return p;
};

export const listClubAnnouncementsPage = async (clubId: string, req: PageRequest = {}) =>
  toPage(await apiGet<Paged<Announcement>>(`/api/announcements?${params({ clubId }, req)}`));
export const listClubAnnouncements = async (clubId: string) => ({
  announcements: await collectPages((req) => listClubAnnouncementsPage(clubId, req)),
});

export const getAnnouncementFeedPage = async (req: PageRequest = {}) =>
  toPage(await apiGet<Paged<FeedAnnouncement>>(`/api/announcements/feed?${params({}, req)}`));
export const getAnnouncementFeed = async () => ({
  announcements: await collectPages((req) => getAnnouncementFeedPage(req)),
});
