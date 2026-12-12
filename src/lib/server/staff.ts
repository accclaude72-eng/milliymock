import "server-only";
import { ApiError } from "@/lib/server/http";
import { newShortPassword, reserve } from "@/lib/server/accounts";
import { audit } from "@/lib/server/repo";
import { adminActingTeacher, assertTeachesGroup, type GroupRow, type TeacherRow } from "@/lib/server/school";
import { must, sb } from "@/lib/server/supabase";

/**
 * Staff = a teacher (teacher-admin) or one of their assistants. Assistants act inside their
 * teacher's groups and only with the permissions the teacher gave them. Every action is written
 * to the audit log under "teacher:<id>" or "assistant:<id>", so the CEO (main admin) sees it all.
 */
export const PERMS = ["attendance", "tests", "students", "sms"] as const;
export type Perm = (typeof PERMS)[number];
export const PERM_LABELS: Record<Perm, string> = {
  attendance: "Yo‘qlama qilish",
  tests: "AI test: mavzu, kalit, varaq rasmlari",
  students: "O‘quvchi qo‘shish (login yaratish)",
  sms: "Ota-onalarga SMS yuborish",
};

export interface AssistantRow {
  user_id: string;
  teacher_id: string;
  login: string;
  first_name: string;
  last_name: string;
  perms: Perm[];
  active: boolean;
  created_at: string;
}

export interface Staff {
  teacher: TeacherRow;
  assistant: AssistantRow | null;
  actor: string;
  name: string;
  role: "teacher" | "assistant";
  can: (p: Perm) => boolean;
}

async function bearerUser(req: Request): Promise<string> {
  const h = req.headers.get("authorization") ?? "";
  if (!h.startsWith("Bearer ") || h.startsWith("Bearer p1.")) throw new ApiError(401, "unauthenticated", "Avval tizimga kiring.");
  const { data, error } = await sb().auth.getUser(h.slice(7));
  if (error || !data.user) throw new ApiError(401, "unauthenticated", "Sessiya muddati tugagan. Qayta kiring.");
  return data.user.id;
}

/** A teacher, or an active assistant of an active teacher (with `perm`, when given). */
export async function requireStaff(req: Request, perm?: Perm): Promise<Staff> {
  const asAdmin = await adminActingTeacher(req);
  if (asAdmin) return { teacher: asAdmin, assistant: null, actor: "admin", name: "Admin", role: "teacher", can: () => true };
  const uid = await bearerUser(req);
  const t = must(await sb().from("teachers").select("*").eq("user_id", uid).maybeSingle(), "teacher") as TeacherRow | null;
  if (t) {
    if (!t.active) throw new ApiError(403, "suspended", "Hisobingiz o‘chirilgan.");
    return { teacher: t, assistant: null, actor: `teacher:${t.user_id}`, name: `${t.first_name} ${t.last_name}`, role: "teacher", can: () => true };
  }
  const a = must(await sb().from("assistants").select("*").eq("user_id", uid).maybeSingle(), "assistant") as AssistantRow | null;
  if (!a) throw new ApiError(403, "not_staff", "Bu hisob o‘qituvchi yoki assistent hisobi emas.");
  if (!a.active) throw new ApiError(403, "suspended", "Hisobingiz o‘chirilgan. Ustozingiz bilan bog‘laning.");
  const owner = must(await sb().from("teachers").select("*").eq("user_id", a.teacher_id).maybeSingle(), "owner") as TeacherRow | null;
  if (!owner?.active) throw new ApiError(403, "suspended", "Ustozingiz hisobi faol emas.");
  if (perm && !a.perms.includes(perm)) throw new ApiError(403, "no_permission", `Sizda bu amal uchun ruxsat yo‘q (${PERM_LABELS[perm]}). Ustozingizdan so‘rang.`);
  return { teacher: owner, assistant: a, actor: `assistant:${a.user_id}`, name: `${a.first_name} ${a.last_name}`, role: "assistant", can: (p) => a.perms.includes(p) };
}

export const staffGroup = (s: Staff, groupId: string): Promise<GroupRow> => assertTeachesGroup(s.teacher.user_id, groupId);

/* ------------------------------------------------------------ assistants (teacher only) */

const shape = (a: AssistantRow) => ({ userId: a.user_id, login: a.login, firstName: a.first_name, lastName: a.last_name, perms: a.perms, active: a.active, createdAt: a.created_at });

export async function listAssistants(teacherId: string) {
  const rows = (must(await sb().from("assistants").select("*").eq("teacher_id", teacherId).order("created_at"), "assistants") ?? []) as AssistantRow[];
  return rows.map(shape);
}

const cleanPerms = (p: string[]) => [...new Set(p)].filter((x): x is Perm => (PERMS as readonly string[]).includes(x));

export async function createAssistant(t: TeacherRow, firstName: string, lastName: string, perms: string[]) {
  const acc = await reserve(firstName, lastName, "assistant", `teacher:${t.user_id}`);
  const ins = await sb().from("assistants").insert({ user_id: acc.userId, teacher_id: t.user_id, login: acc.login, first_name: firstName, last_name: lastName, perms: cleanPerms(perms) });
  if (ins.error) {
    await sb().auth.admin.deleteUser(acc.userId).catch(() => undefined);
    must(ins, "assistant insert");
  }
  await audit("assistant.create", `assistants/${acc.userId}`, { login: acc.login, perms: cleanPerms(perms) }, `teacher:${t.user_id}`);
  return { userId: acc.userId, login: acc.login, password: acc.password, name: `${firstName} ${lastName}` };
}

async function ownAssistant(t: TeacherRow, id: string): Promise<AssistantRow> {
  const a = must(await sb().from("assistants").select("*").eq("user_id", id).maybeSingle(), "assistant") as AssistantRow | null;
  if (!a || a.teacher_id !== t.user_id) throw new ApiError(404, "not_found", "Assistent topilmadi.");
  return a;
}

export async function updateAssistant(t: TeacherRow, id: string, patch: { perms?: string[]; active?: boolean }) {
  const a = await ownAssistant(t, id);
  const upd: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.perms) upd.perms = cleanPerms(patch.perms);
  if (patch.active !== undefined) {
    upd.active = patch.active;
    await sb().auth.admin.updateUserById(a.user_id, { ban_duration: patch.active ? "none" : "876000h" });
  }
  must(await sb().from("assistants").update(upd).eq("user_id", a.user_id), "assistant update");
  await audit("assistant.update", `assistants/${a.user_id}`, { perms: upd.perms, active: upd.active }, `teacher:${t.user_id}`);
  return { ok: true };
}

export async function resetAssistant(t: TeacherRow, id: string) {
  const a = await ownAssistant(t, id);
  const password = newShortPassword();
  const { error } = await sb().auth.admin.updateUserById(a.user_id, { password });
  if (error) throw new ApiError(500, "reset_failed", "Parolni yangilab bo‘lmadi.");
  await audit("assistant.reset_password", `assistants/${a.user_id}`, { login: a.login }, `teacher:${t.user_id}`);
  return { login: a.login, password, name: `${a.first_name} ${a.last_name}` };
}
