import { z } from "zod";

export const announcementSchema = z.object({
  clubId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(1).max(2000),
  pinned: z.boolean().default(false),
});

export type AnnouncementInput = z.infer<typeof announcementSchema>;

/** Pinned first, then newest first. Returns a new array. */
export function sortAnnouncements<T extends { pinned: boolean; createdAt: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
}