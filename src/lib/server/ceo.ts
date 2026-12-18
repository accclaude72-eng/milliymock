import "server-only";
import { randomBytes } from "node:crypto";
import { ALL_PERMS, cleanPerms } from "@/lib/admin-perms";
import { APPS, type AppDesign, type AppKey, parseDesign } from "@/lib/app-designs";
import { hashCode } from "@/lib/server/admin-session";
import { ApiError } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { must, sb } from "@/lib/server/supabase";

/*
 * CEO controls: generated admins (/admin2, /admin3 …) with the sections the CEO picks, the whole staff
 * at a glance, and the Android apps' design. Every change is written to the audit journal.
 */

interface Row {
  n: number;
  name: string;
  perms: string[];
  active: boolean;
  created_at: string;
  last_login_at: string | null;
  code_hash: string | null;
}

/** Readable code without look-alike characters, e.g. "k7mq-x4tz-9hpa". */
function newCode(): string {
  const A = "abcdefghjkmnpqrstuvwxyz23456789";
  const b = randomBytes(12);
  const s = [...b].map((x) => A[x % A.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

export async function listAdmins() {
  const rows = (must(await sb().from("admin_accounts").select("n, name, perms, active, created_at, last_login_at, code_hash").order("n"), "admins") ?? []) as Row[];
  const one = rows.find((r) => r.n === 1);
  const admins = [
    { n: 1, name: one?.name ?? "Asosiy admin", perms: one ? one.perms : ALL_PERMS, active: one?.active ?? true, createdAt: one?.created_at ?? null, lastLoginAt: one?.last_login_at ?? null, path: "/admin", fixedCode: true },
    ...rows.filter((r) => r.n > 1).map((r) => ({ n: r.n, name: r.name, perms: r.perms, active: r.active, createdAt: r.created_at, lastLoginAt: r.last_login_at, path: `/admin${r.n}`, fixedCode: false })),
  ];
  return { admins, perms: ALL_PERMS };
}

export async function createAdmin(name: string, perms: string[]) {
  const rows = (must(await sb().from("admin_accounts").select("n"), "admins") ?? []) as { n: number }[];
  const n = Math.max(1, ...rows.map((r) => r.n)) + 1;
  if (n > 99) throw new ApiError(400, "limit", "Adminlar soni chegarasiga yetdi (99).");
  const code = newCode();
  must(await sb().from("admin_accounts").insert({ n, name, perms: cleanPerms(perms), code_hash: hashCode(code) }), "admin create");
  await audit("ceo.admin_create", `admin/${n}`, { name, perms: cleanPerms(perms) }, "ceo");
  return { n, path: `/admin${n}`, code };
}

/** Admin 1 has no row until the CEO first limits it; its code stays in ADMIN_CODE_HASH. */
async function ensureRow(n: number) {
  const r = must(await sb().from("admin_accounts").select("n, token_version").eq("n", n).maybeSingle(), "admin") as { n: number; token_version: number } | null;
  if (r) return r;
  if (n !== 1) throw new ApiError(404, "not_found", "Admin topilmadi.");
  must(await sb().from("admin_accounts").insert({ n: 1, name: "Asosiy admin", perms: ALL_PERMS, code_hash: null }), "admin 1");
  return { n: 1, token_version: 1 };
}

export async function updateAdmin(n: number, p: { name?: string; perms?: string[]; active?: boolean; regenerate?: boolean; logoutAll?: boolean }) {
  const r = await ensureRow(n);
  const upd: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (p.name) upd.name = p.name;
  if (p.perms) upd.perms = cleanPerms(p.perms);
  if (p.active !== undefined) upd.active = p.active;
  let code: string | null = null;
  if (p.regenerate) {
    if (n === 1) throw new ApiError(400, "fixed_code", "Asosiy admin kodi server sozlamasida (ADMIN_CODE_HASH) — uni bu yerdan almashtirib bo‘lmaydi.");
    code = newCode();
    upd.code_hash = hashCode(code);
  }
  // A new code, fewer rights or switching off ends the admin's current sessions at once.
  if (p.regenerate || p.logoutAll || p.perms || p.active === false) upd.token_version = r.token_version + 1;
  must(await sb().from("admin_accounts").update(upd).eq("n", n), "admin update");
  await audit("ceo.admin_update", `admin/${n}`, { name: p.name, perms: p.perms, active: p.active, regenerate: !!p.regenerate, logoutAll: !!p.logoutAll }, "ceo");
  return { ok: true, code };
}

/** The whole team: admins, teachers (groups, students, last activity) and assistants. */
export async function staffOverview() {
  const [admins, teachers, groups, members, assistants] = await Promise.all([
    listAdmins(),
    sb().from("teachers").select("user_id, login, first_name, last_name, subject, phone, active, created_at").order("last_name"),
    sb().from("school_groups").select("id, teacher_id, name"),
    sb().from("group_students").select("group_id"),
    sb().from("assistants").select("user_id, teacher_id, login, first_name, last_name, perms, active"),
  ]);
  const T = (must(teachers, "teachers") ?? []) as { user_id: string; login: string; first_name: string; last_name: string; subject: string | null; phone: string | null; active: boolean; created_at: string }[];
  const G = (must(groups, "groups") ?? []) as { id: string; teacher_id: string | null; name: string }[];
  const M = (must(members, "members") ?? []) as { group_id: string }[];
  const A = (must(assistants, "assistants") ?? []) as { user_id: string; teacher_id: string; login: string; first_name: string; last_name: string; perms: string[]; active: boolean }[];
  const perGroup = new Map<string, number>();
  for (const m of M) perGroup.set(m.group_id, (perGroup.get(m.group_id) ?? 0) + 1);
  const tName = new Map(T.map((t) => [t.user_id, `${t.first_name} ${t.last_name}`.trim()]));
  return {
    admins: admins.admins,
    teachers: T.map((t) => {
      const gs = G.filter((g) => g.teacher_id === t.user_id);
      return { id: t.user_id, name: `${t.first_name} ${t.last_name}`.trim(), login: t.login, subject: t.subject, phone: t.phone, active: t.active, groups: gs.length, students: gs.reduce((s, g) => s + (perGroup.get(g.id) ?? 0), 0), groupNames: gs.map((g) => g.name), assistants: A.filter((a) => a.teacher_id === t.user_id).length };
    }),
    assistants: A.map((a) => ({ id: a.user_id, name: `${a.first_name} ${a.last_name}`.trim(), login: a.login, teacher: tName.get(a.teacher_id) ?? "—", perms: a.perms, active: a.active })),
  };
}

/* ------------------------------------------------------------- app designs */

export async function designs(): Promise<Partial<Record<AppKey, AppDesign>>> {
  const rows = (must(await sb().from("app_designs").select("app, design"), "designs") ?? []) as { app: AppKey; design: unknown }[];
  const out: Partial<Record<AppKey, AppDesign>> = {};
  for (const r of rows) {
    const d = parseDesign(r.design);
    if (d) out[r.app] = d;
  }
  return out;
}

export async function setDesign(app: AppKey, d: unknown) {
  if (!APPS.some((a) => a.key === app)) throw new ApiError(400, "invalid_input", "Ilova noto‘g‘ri.");
  const design = parseDesign(d);
  if (!design) throw new ApiError(400, "invalid_input", "Dizayn noto‘g‘ri (ranglar #RRGGBB bo‘lsin).");
  must(await sb().from("app_designs").upsert({ app, design, updated_at: new Date().toISOString(), updated_by: "ceo" }), "design save");
  await audit("ceo.app_design", `apps/${app}`, design as unknown as Record<string, unknown>, "ceo");
  return { ok: true, design };
}

export async function resetDesign(app: AppKey) {
  must(await sb().from("app_designs").delete().eq("app", app), "design reset");
  await audit("ceo.app_design_reset", `apps/${app}`, {}, "ceo");
  return { ok: true };
}
