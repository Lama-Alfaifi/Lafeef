import { assignPresidentBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { createNomination } from "@/lib/server/domain/presidency";
import { handle } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rateLimit";

/** Admin proposes a president. Nothing changes until the user accepts. */
export const POST = handle(async (req) => {
  const admin = await requireUser(req, ["admin"]);
  enforceRateLimit(req, { policy: "adminWrite", route: "/api/admin/assign-president", userId: admin.uid });
  const body = assignPresidentBody.parse(await req.json());
  return createNomination(adminDb(), { admin, ...body });
});
