import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import type { FeedAnnouncement } from "@/types/announcements";
import { sortAnnouncements } from "@/utils/announcements";

export const GET = handle(async (req) => {
  const user = await requireUser(req, ["student"]);
  const memberships = await adminDb().collection("club_memberships").where("userId", "==", user.uid).get();
  // Firestore "in" accepts up to 30 values.
  const clubIds = memberships.docs
    .filter((d) => d.data().status === "approved")
    .map((d) => String(d.data().clubId))
    .slice(0, 30);
  if (clubIds.length === 0) return { announcements: [] as FeedAnnouncement[] };

  const [anns, clubs] = await Promise.all([
    adminDb().collection("announcements").where("clubId", "in", clubIds).get(),
    adminDb().getAll(...clubIds.map((id) => adminDb().doc(`clubs/${id}`))),
  ]);
  const names = new Map(clubs.filter((c) => c.exists).map((c) => [c.id, String(c.data()!.name ?? "")]));
  const list = anns.docs.map(
    (d) => ({ id: d.id, ...d.data(), clubName: names.get(String(d.data().clubId)) ?? "" }) as FeedAnnouncement,
  );
  return { announcements: sortAnnouncements(list).slice(0, 30) };
});