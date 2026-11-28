import { ok, route } from "@/lib/server/http";
import { accessFor } from "@/lib/server/lab-access";
import { requireCandidate } from "@/lib/server/user-auth";

/** Which virtual labs the signed-in student may open. */
export const GET = route(async (req) => {
  const { user } = await requireCandidate(req);
  const { labs, grant } = await accessFor(user.uid);
  return ok({ labs, expiresAt: grant?.expires_at ?? null });
});
