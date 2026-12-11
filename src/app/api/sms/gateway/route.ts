import { z } from "zod";
import { verifyAdminToken } from "@/lib/server/admin-session";
import { ApiError, ok, readJson, route } from "@/lib/server/http";
import { pull, registerDevice, report, requireDevice } from "@/lib/server/sms";

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("register"), adminToken: z.string().min(10).max(500), name: z.string().trim().min(1).max(60) }),
  z.object({ action: z.literal("pull") }),
  z.object({ action: z.literal("report"), results: z.array(z.object({ id: z.string().uuid(), ok: z.boolean(), error: z.string().max(300).optional() })).max(50) }),
]);

/**
 * The centre's SMS phone ("BA SMS" app). register: signed in with the admin code, gets its own device token.
 * pull: queued messages to send. report: what was sent.
 */
export const POST = route(async (req) => {
  const b = Input.parse(await readJson(req));
  if (b.action === "register") {
    if (!verifyAdminToken(b.adminToken)) throw new ApiError(401, "unauthenticated", "Admin kodi bilan qayta kiring.");
    return ok(await registerDevice(b.name));
  }
  const d = await requireDevice(req);
  if (b.action === "pull") return ok({ messages: await pull(d), device: d.name });
  return ok(await report(d, b.results));
});
