import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireClubAccess } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

const body = z.object({
  clubId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  language: z.enum(["en", "ar"]),
});

export const POST = handle(async (req) => {
  const { clubId, language } = body.parse(await req.json());
  await requireClubAccess(req, clubId, true);
  await adminDb().doc(`clubs/${clubId}`).update({ language, updatedAt: Date.now() });
  return { ok: true, language };
});