import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, getClubOrThrow } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { queueNomination } from "@/lib/server/nominate";
import { notify } from "@/lib/server/notify";
import { idSchema } from "@/lib/ids";

const body = z.object({ clubId: idSchema, userId: idSchema });

/** Admin proposes a president. Nothing changes until the user accepts. */
export const POST = handle(async (req) => {
  const admin = await requireUser(req, ["admin"]);
  const { clubId, userId } = body.parse(await req.json());
  const club = await getClubOrThrow(clubId);
  const db = adminDb();

  const batch = db.batch();
  const id = await queueNomination(db, batch, { clubId, currentPresidentId: club.presidentId, userId, adminUid: admin.uid, replacePending: true });
  await batch.commit();

  await notify(userId, {
    type: "president_assignment",
    title: "President assignment",
    body: `You have been nominated as president of ${club.name}. Open your notifications to accept or decline.`,
    link: "/notifications",
  });
  return { id };
});