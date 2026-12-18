import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { ADMIN_COOKIE, type AdminPrincipal, checkCodeHash, createAdminToken, verifyAdminCode } from "@/lib/server/admin-session";
import { must, sb } from "@/lib/server/supabase";
import { ApiError, assertSameOrigin, clientIp, ok, readJson, route } from "@/lib/server/http";
import { audit, rateLimit, resetRateLimit } from "@/lib/server/repo";

const Body = z.object({ code: z.string().min(1).max(200), n: z.number().int().min(1).max(99).optional() });

/**
 * Admin 1 (/admin) signs in with ADMIN_CODE_HASH; admins the CEO generated (/admin2, /admin3 …) with
 * their own code, whose hash, permissions and token version live in public.admin_accounts.
 */
async function check(code: string, n: number): Promise<AdminPrincipal | null> {
  const row = must(await sb().from("admin_accounts").select("code_hash, active, token_version").eq("n", n).maybeSingle(), "admin account") as { code_hash: string | null; active: boolean; token_version: number } | null;
  if (n === 1) {
    if (row && !row.active) return null;
    return verifyAdminCode(code) ? { role: "admin", n: 1, tv: row?.token_version ?? 1 } : null;
  }
  if (!row || !row.active || !checkCodeHash(code, row.code_hash)) return null;
  return { role: "admin", n, tv: row.token_version };
}

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const ipHash = createHash("sha256").update(clientIp(req)).digest("hex").slice(0, 24);
  const ipKey = `admin-login:${ipHash}`;
  const [ipOk, globalOk] = await Promise.all([rateLimit(ipKey, 5, 15 * 60_000), rateLimit("admin-login:global", 100, 60 * 60_000)]);
  if (!ipOk || !globalOk) throw new ApiError(429, "rate_limited", "Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.");

  const { code, n = 1 } = Body.parse(await readJson(req));
  // Constant-ish response time regardless of outcome.
  const started = Date.now();
  const who = await check(code, n);
  const valid = who !== null;
  const wait = 400 - (Date.now() - started);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));

  if (!valid) {
    await audit("admin.login_failed", `admin/${n}`, { ip: ipHash }, "anonymous");
    throw new ApiError(401, "invalid_code", "Kod noto‘g‘ri.");
  }
  await resetRateLimit(ipKey);
  const { token, maxAge } = createAdminToken(Date.now(), who!);
  await sb().from("admin_accounts").update({ last_login_at: new Date().toISOString() }).eq("n", n);
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge,
  });
  await audit("admin.login", `admin/${n}`, { ip: ipHash }, `admin:${n}`);
  return ok({ loggedIn: true });
});
