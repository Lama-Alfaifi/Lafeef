import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { pageRequestFromParams, resolvePageRequest } from "@/lib/pagination";
import { queryPage } from "@/lib/server/pagination";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { ID_PATTERN } from "@/lib/ids";

/**
 * Presidents cannot read user profiles directly (privacy). This route returns
 * only what is needed to manage membership: name and university ID.
 * Cursor-paged by request time (newest first); profiles batch-load per page.
 */
export const GET = handle(async (req) => {
  const params = new URL(req.url).searchParams;
  const clubId = params.get("clubId");
  if (!clubId || !ID_PATTERN.test(clubId)) throw new HttpError(400, "Invalid club");
  const { caller } = await requireClubAccess(req, clubId, true);
  enforceRateLimit(req, { policy: "announcementRead", route: "/api/president/members", userId: caller.uid, clubId });

  const db = adminDb();
  const raw = await queryPage(
    db.collection("club_memberships").where("clubId", "==", clubId),
    [{ field: "requestedAt", direction: "desc" }],
    resolvePageRequest(pageRequestFromParams(params)),
  );
  const memberships = raw.docs.map((d) => d.data());
  const users = memberships.length
    ? await db.getAll(...memberships.map((m) => db.doc(`users/${m.userId}`)))
    : [];
  const byId = new Map(users.map((u) => [u.id, u.data()]));
  const members = memberships.map((m) => ({
    userId: m.userId as string,
    status: m.status as string,
    requestedAt: m.requestedAt as number,
    approvedAt: (m.approvedAt as number | undefined) ?? null,
    name: String(byId.get(m.userId)?.name ?? "Unknown"),
    universityId: (byId.get(m.userId)?.universityId as string | undefined) ?? null,
  }));
  return { members, nextCursor: raw.nextCursor, hasMore: raw.hasMore, limit: raw.limit };
});
