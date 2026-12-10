import { createHash } from "node:crypto";
import { z } from "zod";
import { createAdminToken, verifyAdminCode } from "@/lib/server/admin-session";
import { ApiError, clientIp, ok, readJson, route } from "@/lib/server/http";
import { audit, rateLimit, resetRateLimit } from "@/lib/server/repo";

const Body = z.object({ code: z.string().min(1).max(200) });

/** Admin app sign-in with the admin code (same code as the website); returns a bearer token. */
export const POST = route(async (req) => {
  const ipHash = createHash("sha256").update(clientIp(req)).digest("hex").slice(0, 24);
  const ipKey = `admin-login:${ipHash}`;
  const [ipOk, globalOk] = await Promise.all([rateLimit(ipKey, 5, 15 * 60_000), rateLimit("admin-login:global", 100, 60 * 60_000)]);
  if (!ipOk || !globalOk) throw new ApiError(429, "rate_limited", "Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.");
  const { code } = Body.parse(await readJson(req));
  const started = Date.now();
  const valid = verifyAdminCode(code);
  const wait = 400 - (Date.now() - started);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (!valid) {
    await audit("admin.login_failed", "admin", { ip: ipHash, app: true }, "anonymous");
    throw new ApiError(401, "invalid_code", "Kod noto‘g‘ri.");
  }
  await resetRateLimit(ipKey);
  const { token, maxAge } = createAdminToken();
  await audit("admin.login", "admin", { ip: ipHash, app: true });
  return ok({ token, expiresAt: Date.now() + maxAge * 1000 });
});
