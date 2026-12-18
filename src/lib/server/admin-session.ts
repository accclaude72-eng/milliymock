import "server-only";
import { createHmac, scryptSync, timingSafeEqual, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { ApiError } from "./http";

/**
 * Admin access is protected by a secret code. The code itself is NEVER stored in the
 * repository, the client bundle or even in plain text in env: only an scrypt hash
 * (`ADMIN_CODE_HASH`) lives in server-side environment variables.
 * Generate one with: `npm run admin:hash -- "<your code>"`.
 */

export const ADMIN_COOKIE = "mm_admin";
const SESSION_HOURS = 8;

function secret(): Buffer {
  const s = process.env.ADMIN_SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new ApiError(503, "admin_not_configured", "Admin sessiyasi sozlanmagan (ADMIN_SESSION_SECRET).");
  }
  return Buffer.from(s, "utf8");
}

export function verifyAdminCode(code: string): boolean {
  const stored = process.env.ADMIN_CODE_HASH;
  if (!stored) throw new ApiError(503, "admin_not_configured", "Admin kodi sozlanmagan (ADMIN_CODE_HASH).");
  const [algo, saltHex, hashHex] = stored.split(":");
  if (algo !== "scrypt" || !saltHex || !hashHex) throw new ApiError(503, "admin_not_configured", "ADMIN_CODE_HASH formati noto‘g‘ri.");
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(code.normalize("NFKC"), Buffer.from(saltHex, "hex"), expected.length, { N: 16384, r: 8, p: 1 });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function sign(payload: string): string {
  return b64url(createHmac("sha256", secret()).update(payload).digest());
}

/**
 * Who a session belongs to: the CEO, admin 1 (the original /admin, code in ADMIN_CODE_HASH) or an admin
 * the CEO generated (/admin2, /admin3 …, code hash and permissions in public.admin_accounts).
 * `tv` is the account's token version: the CEO bumps it to end that admin's sessions at once.
 */
export interface AdminPrincipal {
  role: "ceo" | "admin";
  n: number;
  tv: number;
}

export function createAdminToken(now = Date.now(), who: AdminPrincipal = { role: "admin", n: 1, tv: 1 }): { token: string; maxAge: number } {
  const maxAge = SESSION_HOURS * 3600;
  const payload = b64url(Buffer.from(JSON.stringify({ v: 2, r: who.role, n: who.n, tv: who.tv, iat: now, exp: now + maxAge * 1000, sid: randomBytes(9).toString("hex") })));
  return { token: `${payload}.${sign(payload)}`, maxAge };
}

/** The session's owner, or null when the token is missing, forged or expired. Old (v1) tokens are admin 1. */
export function parseAdminToken(token: string | undefined | null, now = Date.now()): AdminPrincipal | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  let expectedSig: string;
  try {
    expectedSig = sign(payload);
  } catch {
    return null;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { v: number; exp: number; r?: string; n?: number; tv?: number };
    if (typeof d.exp !== "number" || d.exp <= now) return null;
    if (d.v === 1) return { role: "admin", n: 1, tv: 1 };
    if (d.v !== 2 || (d.r !== "ceo" && d.r !== "admin") || !Number.isInteger(d.n) || !Number.isInteger(d.tv)) return null;
    return { role: d.r, n: d.n!, tv: d.tv! };
  } catch {
    return null;
  }
}

export function verifyAdminToken(token: string | undefined | null, now = Date.now()): boolean {
  return parseAdminToken(token, now) !== null;
}

/** scrypt hash in the ADMIN_CODE_HASH format ("scrypt:<salt>:<hash>"), for generated admin codes. */
export function hashCode(code: string): string {
  const salt = randomBytes(16);
  const h = scryptSync(code.normalize("NFKC"), salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt.toString("hex")}:${h.toString("hex")}`;
}

export function checkCodeHash(code: string, stored: string | null | undefined): boolean {
  const [algo, saltHex, hashHex] = (stored ?? "").split(":");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(code.normalize("NFKC"), Buffer.from(saltHex, "hex"), expected.length, { N: 16384, r: 8, p: 1 });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** The CEO's code: only its scrypt hash lives in the server environment (CEO_CODE_HASH). */
export function verifyCeoCode(code: string): boolean {
  const stored = process.env.CEO_CODE_HASH;
  if (!stored) throw new ApiError(503, "ceo_not_configured", "CEO kodi sozlanmagan (CEO_CODE_HASH).");
  return checkCodeHash(code, stored);
}

export interface AdminAccess {
  who: AdminPrincipal;
  name: string;
  /** null = everything (the CEO, or admin 1 the CEO has not limited). */
  perms: string[] | null;
}

/** Signature the proxy puts next to x-mm-path, so a client cannot claim another route's permission. */
export function signPath(path: string): string {
  return sign(`path:${path}`);
}

/** Loads the session owner's live account (active, permissions, token version). */
export async function adminAccess(): Promise<AdminAccess> {
  const jar = await cookies();
  const who = parseAdminToken(jar.get(ADMIN_COOKIE)?.value);
  if (!who) throw new ApiError(401, "admin_required", "Admin sessiyasi tugagan. Qayta kiring.");
  if (who.role === "ceo") return { who, name: "CEO", perms: null };
  const { sb } = await import("./supabase");
  const { data, error } = await sb().from("admin_accounts").select("name, perms, active, token_version, code_hash").eq("n", who.n).maybeSingle();
  if (error && who.n !== 1) throw new ApiError(503, "admin_store", "Adminlar ro‘yxati o‘qilmadi.");
  const row = (data ?? null) as { name: string; perms: string[]; active: boolean; token_version: number } | null;
  if (who.n === 1 && !row) return { who, name: "Admin 1", perms: null };
  if (!row || !row.active || row.token_version !== who.tv) throw new ApiError(401, "admin_required", "Sessiya tugagan yoki ruxsat olib tashlangan. Qayta kiring.");
  return { who, name: row.name, perms: row.perms ?? [] };
}

/**
 * Throws 401 unless the request carries a valid admin session, and 403 when a limited admin lacks the
 * permission for this route (taken from `perm`, else from the /api/admin path the proxy passes on).
 */
export async function requireAdmin(perm?: string): Promise<AdminAccess> {
  const a = await adminAccess();
  if (a.perms === null) return a;
  let need: string | null = perm ?? "";
  if (perm === undefined) {
    const { headers } = await import("next/headers");
    const h = await headers();
    const path = h.get("x-mm-path");
    const ok = !!path && h.get("x-mm-sig") === signPath(path);
    const { permForApi } = await import("@/lib/admin-perms");
    need = ok ? permForApi(path!) : null;
  }
  if (need === "" || (need && a.perms.includes(need))) return a;
  throw new ApiError(403, "forbidden", "Bu bo‘limga ruxsatingiz yo‘q. CEO bilan bog‘laning.");
}

/** CEO only. */
export async function requireCeo(): Promise<AdminPrincipal> {
  const jar = await cookies();
  const who = parseAdminToken(jar.get(ADMIN_COOKIE)?.value);
  if (!who || who.role !== "ceo") throw new ApiError(401, "ceo_required", "CEO sessiyasi tugagan. Qayta kiring.");
  return who;
}

