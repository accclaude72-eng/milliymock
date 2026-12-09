import { z } from "zod";
import { requireAdmin } from "@/lib/server/admin-session";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { newPassword, type TeacherRow } from "@/lib/server/school";
import { must, sb } from "@/lib/server/supabase";
import { loginBase, teacherEmail, uniqueLogin } from "@/lib/school";

/** All teachers with how many groups each one has. */
export const GET = route(async () => {
  await requireAdmin();
  const [t, g] = await Promise.all([sb().from("teachers").select("*").order("last_name"), sb().from("school_groups").select("teacher_id")]);
  const counts = new Map<string, number>();
  for (const r of (must(g, "groups") ?? []) as { teacher_id: string | null }[]) if (r.teacher_id) counts.set(r.teacher_id, (counts.get(r.teacher_id) ?? 0) + 1);
  return ok({
    teachers: ((must(t, "teachers") ?? []) as TeacherRow[]).map((r) => ({
      userId: r.user_id,
      login: r.login,
      firstName: r.first_name,
      lastName: r.last_name,
      subject: r.subject,
      phone: r.phone,
      active: r.active,
      groups: counts.get(r.user_id) ?? 0,
      createdAt: r.created_at,
    })),
  });
});

const Name = z.string().trim().min(1).max(60);
const Create = z.object({ action: z.literal("create"), firstName: Name, lastName: Name, subject: z.string().trim().max(80).optional().nullable(), phone: z.string().trim().max(30).optional().nullable() });
const Update = z.object({ action: z.literal("update"), userId: z.string().uuid(), firstName: Name, lastName: Name, subject: z.string().trim().max(80).optional().nullable(), phone: z.string().trim().max(30).optional().nullable() });
const Reset = z.object({ action: z.literal("reset"), userId: z.string().uuid() });
const Toggle = z.object({ action: z.literal("toggle"), userId: z.string().uuid(), active: z.boolean() });
const Input = z.discriminatedUnion("action", [Create, Update, Reset, Toggle]);

/**
 * create → new auth user + teacher row; returns the generated login and password ONCE.
 * reset → new password (returned once). toggle → (de)activate. update → name/subject/phone.
 */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireAdmin();
  const b = Input.parse(await readJson(req));

  if (b.action === "create") {
    const base = loginBase(b.firstName, b.lastName);
    const taken = ((must(await sb().from("teachers").select("login").like("login", `${base}%`), "logins") ?? []) as { login: string }[]).map((r) => r.login);
    const login = uniqueLogin(base, taken);
    const password = newPassword();
    const { data, error } = await sb().auth.admin.createUser({ email: teacherEmail(login), password, email_confirm: true, user_metadata: { role: "teacher", name: `${b.firstName} ${b.lastName}` } });
    if (error || !data.user) {
      console.error("[teachers] create user", error);
      throw new ApiError(500, "create_failed", "O‘qituvchi hisobini yaratib bo‘lmadi.");
    }
    const uid = data.user.id;
    const ins = await sb().from("teachers").insert({ user_id: uid, login, first_name: b.firstName, last_name: b.lastName, subject: b.subject || null, phone: b.phone || null });
    if (ins.error) {
      await sb().auth.admin.deleteUser(uid).catch(() => undefined);
      must(ins, "teacher insert");
    }
    await sb().from("user_roles").upsert({ user_id: uid, role: "teacher" });
    await audit("teacher.create", `teachers/${uid}`, { login });
    return ok({ userId: uid, login, password });
  }

  const row = must(await sb().from("teachers").select("*").eq("user_id", b.userId).maybeSingle(), "teacher") as TeacherRow | null;
  if (!row) throw new ApiError(404, "not_found", "O‘qituvchi topilmadi.");

  if (b.action === "reset") {
    const password = newPassword();
    const { error } = await sb().auth.admin.updateUserById(row.user_id, { password });
    if (error) throw new ApiError(500, "reset_failed", "Parolni yangilab bo‘lmadi.");
    await audit("teacher.reset_password", `teachers/${row.user_id}`, { login: row.login });
    return ok({ login: row.login, password });
  }
  if (b.action === "toggle") {
    must(await sb().from("teachers").update({ active: b.active, updated_at: new Date().toISOString() }).eq("user_id", row.user_id), "teacher toggle");
    // Blocks sign-in too while switched off.
    await sb().auth.admin.updateUserById(row.user_id, { ban_duration: b.active ? "none" : "876000h" });
    await audit(b.active ? "teacher.activate" : "teacher.deactivate", `teachers/${row.user_id}`, { login: row.login });
    return ok({ ok: true });
  }
  must(
    await sb().from("teachers").update({ first_name: b.firstName, last_name: b.lastName, subject: b.subject || null, phone: b.phone || null, updated_at: new Date().toISOString() }).eq("user_id", row.user_id),
    "teacher update",
  );
  await audit("teacher.update", `teachers/${row.user_id}`, {});
  return ok({ ok: true });
});
