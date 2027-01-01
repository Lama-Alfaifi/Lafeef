import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";
import { createClubWithNomination } from "@/lib/server/domain/presidency";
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

/** Creates the club and optional nomination atomically. */
export const POST = handle(async (req) => {
  const admin = await requireUser(req, ["admin"]);
  enforceRateLimit(req, { policy: "adminWrite", route: "/api/admin/clubs", userId: admin.uid });
  const { club, presidentId } = body.parse(await req.json());
  return createClubWithNomination(adminDb(), {
    admin,
    categoryId: club.categoryId,
    presidentId,
    club: defined({ ...club, contact: defined(club.contact) }),
  });
});
