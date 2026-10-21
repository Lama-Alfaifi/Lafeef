import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { ID_PATTERN } from "@/lib/ids";

/**
 * Presidents cannot read user profiles directly (privacy). This route returns
 * only what is needed to manage membership: name and university ID.
 */
export const GET = handle(async (req) => {
  const clubId = new URL(req.url).searchParams.get("clubId");
  if (!clubId || !ID_PATTERN.test(clubId)) throw new HttpError(400, "Invalid club");
  await requireClubAccess(req, clubId, true);

  const db = adminDb();
  const snap = await db.collection("club_memberships").where("clubId", "==", clubId).get();
  const memberships = snap.docs.map((d) => d.data());
  const users = memberships.length ? await db.getAll(...memberships.map((m) => db.doc(`users/${m.userId}`))) : [];
  const byId = new Map(users.map((u) => [u.id, u.data()]));

  return memberships
    .map((m) => ({
      userId: m.userId as string,
      status: m.status as string,
      requestedAt: m.requestedAt as number,
      approvedAt: (m.approvedAt as number | undefined) ?? null,
      name: String(byId.get(m.userId)?.name ?? "Unknown"),
      universityId: (byId.get(m.userId)?.universityId as string | undefined) ?? null,
    }))
    .sort((a, b) => b.requestedAt - a.requestedAt);
});
