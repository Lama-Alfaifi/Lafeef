import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { queueNotificationsTx, safeProcessNotifications } from "@/lib/server/notify";
import { announcementSchema } from "@/utils/announcements";
import { announcementSchema as announcementDocSchema, assertValidDoc } from "@/lib/data/schemas";
import { scanAll } from "@/lib/server/pagination";

export const POST = handle(async (req) => {
  const input = announcementSchema.parse(await req.json());
  const { caller, club } = await requireClubAccess(req, input.clubId, true);
  enforceRateLimit(req, { policy: "announcementWrite", route: "/api/president/announcements", userId: caller.uid, clubId: club.id });
  enforceRateLimit(req, { policy: "notificationFanout", route: "/api/president/announcements", userId: caller.uid, clubId: club.id });

  const db = adminDb();
  const now = Date.now();
  const members = await scanAll(
    db.collection("club_memberships").where("clubId", "==", club.id).where("status", "==", "approved"),
    [{ field: "requestedAt" }],
  );
  const recipients = [...new Set(members.map((d) => String(d.data().userId)))]
    .filter((id) => id && id !== caller.uid);

  // Announcement and its notifications commit together via the outbox;
  // delivery failure is retried by the processor, never fails this request.
  const ref = db.collection("announcements").doc();
  const queued: string[] = [];
  for (let i = 0; i < Math.max(1, recipients.length); i += 200) {
    const chunk = recipients.slice(i, i + 200);
    queued.push(...await db.runTransaction(async (tx) => {
      const ids = chunk.length
        ? await queueNotificationsTx(tx, db, chunk, {
            type: "announcement",
            title: `New announcement from ${club.name}`,
            body: input.title,
            link: "/news",
          }, { dedupeKey: `announcement-${ref.id}`, now })
        : [];
      if (i === 0) {
        const announcementDoc = {
          clubId: club.id,
          title: input.title,
          body: input.body,
          pinned: input.pinned,
          createdBy: caller.uid,
          createdAt: now,
        };
        assertValidDoc("announcements", announcementDocSchema, ref.id, announcementDoc);
        tx.set(ref, announcementDoc);
      }
      return ids;
    }));
  }
  await safeProcessNotifications(db, { now, ids: queued });
  return { id: ref.id, notified: recipients.length };
});
