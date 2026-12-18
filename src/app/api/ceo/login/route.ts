import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { ADMIN_COOKIE, createAdminToken, verifyCeoCode } from "@/lib/server/admin-session";
import { ApiError, assertSameOrigin, clientIp, ok, readJson, route } from "@/lib/server/http";
import { audit, rateLimit, resetRateLimit } from "@/lib/server/repo";

const Body = z.object({ code: z.string().min(1).max(200) });

/**
 * CEO sign-in (CEO_CODE_HASH). A short code is easy to guess, so attempts are tightly limited:
 * 5 per 15 minutes per address and 20 per hour in total, every failure in the journal.
 */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const ipHash = createHash("sha256").update(clientIp(req)).digest("hex").slice(0, 24);
  const ipKey = `ceo-login:${ipHash}`;
  const [ipOk, globalOk] = await Promise.all([rateLimit(ipKey, 5, 15 * 60_000), rateLimit("ceo-login:global", 20, 60 * 60_000)]);
  if (!ipOk || !globalOk) throw new ApiError(429, "rate_limited", "Juda ko‘p urinish. Keyinroq qayta urinib ko‘ring.");
  const { code } = Body.parse(await readJson(req));
  const started = Date.now();
  const valid = verifyCeoCode(code);
  const wait = 600 - (Date.now() - started);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (!valid) {
    await audit("ceo.login_failed", "ceo", { ip: ipHash }, "anonymous");
    throw new ApiError(401, "invalid_code", "Kod noto‘g‘ri.");
  }
  await resetRateLimit(ipKey);
  const { token, maxAge } = createAdminToken(Date.now(), { role: "ceo", n: 0, tv: 1 });
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge });
  await audit("ceo.login", "ceo", { ip: ipHash }, "ceo");
  return ok({ loggedIn: true });
});
