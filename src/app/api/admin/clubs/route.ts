import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { queueNomination } from "@/lib/server/nominate";
import { notify } from "@/lib/server/notify";
import { isSafeUrl } from "@/utils/links";
import { idSchema } from "@/lib/ids";

/** Empty strings from the form count as "not provided". */
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((v) => (v === "" ? undefined : v), schema.optional());
const safeUrl = z.string().trim().max(500).refine(isSafeUrl, "Must be an http(s) URL");

const body = z.object({
  club: z.object({
    name: z.string().trim().min(3).max(80),
    categoryId: idSchema,
    description: z.string().trim().min(10).max(2000),
    mission: z.string().trim().max(1000).default(""),
    goals: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
    logoUrl: optional(safeUrl),
    coverUrl: optional(safeUrl),
    contact: z.object({ email: optional(z.string().trim().email().max(200)), phone: optional(z.string().trim().max(40)) }).default({}),
    socialLinks: z.array(z.object({ platform: z.string().trim().min(1).max(40), url: safeUrl })).max(10).default([]),
    location: optional(z.string().trim().max(120)),
    status: z.enum(["active", "inactive"]).default("active"),
  }),
  presidentId: idSchema.optional(),
});

const defined = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/**
 * Creates a club and (optionally) the president nomination in ONE batch: if the nomination is invalid,
 * no club is created. presidentId on the club always starts null; it is set when the nominee accepts.
 */
export const POST = handle(async (req) => {
  const admin = await requireUser(req, ["admin"]);
  const { club, presidentId } = body.parse(await req.json());
  const db = adminDb();

  if (!(await db.doc(`categories/${club.categoryId}`).get()).exists) throw new HttpError(400, "Choose an existing category");

  const ref = db.collection("clubs").doc();
  const now = Date.now();
  const batch = db.batch();
  batch.set(ref, { ...defined({ ...club, contact: defined(club.contact) }), presidentId: null, createdAt: now, updatedAt: now });
  if (presidentId) await queueNomination(db, batch, { clubId: ref.id, currentPresidentId: null, userId: presidentId, adminUid: admin.uid, replacePending: false });
  await batch.commit();

  if (presidentId)
    await notify(presidentId, {
      type: "president_assignment",
      title: "President assignment",
      body: `You have been nominated as president of ${club.name}. Open your notifications to accept or decline.`,
      link: "/notifications",
    });
  return { id: ref.id };
});