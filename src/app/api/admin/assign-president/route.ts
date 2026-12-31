import { assignPresidentBody } from "@/lib/contracts/api";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser } from "@/lib/server/auth";
import { createNomination } from "@/lib/server/domain/presidency";
import { handle } from "@/lib/server/http";

/** Admin proposes a president. Nothing changes until the user accepts. */
export const POST = handle(async (req) => {
  const admin = await requireUser(req, ["admin"]);
  const body = assignPresidentBody.parse(await req.json());
  return createNomination(adminDb(), { admin, ...body });
});
