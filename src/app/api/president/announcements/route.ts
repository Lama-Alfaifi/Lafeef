import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { notify } from "@/lib/server/notify";
import { announcementSchema } from "@/utils/announcements";

export const POST = handle(async (req) => {
  const input = announcementSchema.parse(await req.json());
  const { caller, club } = await requireClubAccess(req, input.clubId, true);

  const ref = await adminDb().collection("announcements").add({
    clubId: club.id,
    title: input.title,
    body: input.body,
    pinned: input.pinned,
    createdBy: caller.uid,
    createdAt: Date.now(),
  });

  const members = await adminDb()
    .collection("club_memberships")
    .where("clubId", "==", club.id)
    .where("status", "==", "approved")
    .get();
  const recipients = members.docs.map((d) => String(d.data().userId)).filter((id) => id !== caller.uid);

  // Small batches so a big club doesn't open hundreds of writes at once.
  for (let i = 0; i < recipients.length; i += 25) {
    await Promise.all(
      recipients.slice(i, i + 25).map((uid) =>
        notify(uid, {
          type: "announcement",
          title: `New announcement from ${club.name}`,
          body: input.title,
          link: "/news",
        }),
      ),
    );
  }
  return { id: ref.id, notified: recipients.length };
});