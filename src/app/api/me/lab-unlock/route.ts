import { ApiError, assertSameOrigin, clientIp, ok, readJson, route } from "@/lib/server/http";
import { accessFor, labCodeConfigured, unlockAllLabs, verifyLabCode } from "@/lib/server/lab-access";
import { audit, rateLimit } from "@/lib/server/repo";
import { requireCandidate } from "@/lib/server/user-auth";

/** A signed-in student enters the secret lab code; a correct code opens all three labs. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireCandidate(req);
  if (!labCodeConfigured()) throw new ApiError(503, "lab_code_off", "Maxfiy kod hozircha yoqilmagan.");
  const allowed = (await rateLimit(`labcode:u:${user.uid}`, 8, 15 * 60_000)) && (await rateLimit(`labcode:ip:${clientIp(req)}`, 30, 15 * 60_000));
  if (!allowed) throw new ApiError(429, "rate_limited", "Juda ko‘p urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.");
  const body = (await readJson(req)) as { code?: unknown };
  const code = typeof body.code === "string" ? body.code.slice(0, 100) : "";
  if (!verifyLabCode(code)) throw new ApiError(400, "bad_code", "Kod noto‘g‘ri.");
  await unlockAllLabs(user.uid);
  await audit("lab.unlock_code", `users/${user.uid}`, {}, `user:${user.uid}`);
  const { labs } = await accessFor(user.uid);
  return ok({ labs });
});
