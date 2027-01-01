import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { COLLECTION_SCHEMAS, parseFirestoreDocs } from "@/lib/data/schemas";
import {
  chunk, encodeCursor, resolvePageRequest, type Page, type PageRequest,
} from "@/lib/pagination";
import type { Club, ClubMembership } from "@/types";
import type { Announcement, FeedAnnouncement } from "@/types/announcements";
import { queryPage, scanAll } from "../pagination";

const SORT = [
  { field: "pinned", direction: "desc" as const },
  { field: "createdAt", direction: "desc" as const },
];

const parseAnnouncements = (docs: { id: string; data: () => unknown }[]) =>
  parseFirestoreDocs<Announcement>(
    "announcements", COLLECTION_SCHEMAS.announcements,
    docs.map((d) => ({ id: d.id, data: d.data() })),
  );

/** One page of a club's announcements: pinned first, then newest. */
export async function listClubAnnouncementsPage(
  db: Firestore, clubId: string, request: PageRequest = {},
): Promise<Page<Announcement>> {
  const page = resolvePageRequest(request);
  const raw = await queryPage(db.collection("announcements").where("clubId", "==", clubId), SORT, page);
  return { items: parseAnnouncements(raw.docs), nextCursor: raw.nextCursor, hasMore: raw.hasMore, limit: raw.limit };
}

/**
 * Feed across all of the student's approved clubs. Firestore `in` accepts at
 * most 30 values, so club ids are chunked and each chunk is cursor-paged;
 * results merge under the same pinned/newest ordering. Works past 30 clubs.
 */
export async function announcementFeedPage(
  db: Firestore, userId: string, request: PageRequest = {},
): Promise<Page<FeedAnnouncement>> {
  const page = resolvePageRequest(request);
  const memberships = await scanAll(
    db.collection("club_memberships").where("userId", "==", userId), [{ field: "requestedAt" }],
  );
  const clubIds = [...new Set(parseFirestoreDocs<ClubMembership>(
    "club_memberships", COLLECTION_SCHEMAS.club_memberships,
    memberships.map((d) => ({ id: d.id, data: d.data() })),
  ).filter((m) => m.status === "approved").map((m) => m.clubId))];
  if (!clubIds.length) return { items: [], nextCursor: null, hasMore: false, limit: page.limit };

  const [chunkPages, clubDocs] = await Promise.all([
    // Fetch one extra row per chunk so the merge can prove hasMore.
    Promise.all(chunk(clubIds, 30).map((ids) =>
      queryPage(db.collection("announcements").where("clubId", "in", ids), SORT,
        { limit: page.limit + 1, cursor: page.cursor }))),
    // Batch-load club names in bounded getAll chunks.
    Promise.all(chunk(clubIds, 100).map((ids) => db.getAll(...ids.map((id) => db.doc(`clubs/${id}`)))))
      .then((groups) => groups.flat()),
  ]);
  const names = new Map(parseFirestoreDocs<Club>(
    "clubs", COLLECTION_SCHEMAS.clubs,
    clubDocs.filter((c) => c.exists).map((c) => ({ id: c.id, data: c.data() })),
  ).map((c) => [c.id, c.name]));

  const merged = chunkPages
    .flatMap((raw) => parseAnnouncements(raw.docs))
    .sort((a, b) =>
      Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt || b.id.localeCompare(a.id));
  const items = merged.slice(0, page.limit)
    .map((a) => ({ ...a, clubName: names.get(a.clubId) ?? "" }));
  const hasMore = chunkPages.reduce((n, raw) => n + raw.docs.length, 0) > page.limit;
  const last = items.at(-1);
  return {
    items,
    hasMore,
    limit: page.limit,
    nextCursor: hasMore && last
      ? encodeCursor({ v: [last.pinned, last.createdAt], id: last.id })
      : null,
  };
}
