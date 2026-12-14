import "server-only";
import { randomBytes } from "node:crypto";
import { ApiError } from "@/lib/server/http";
import { audit, createProfile } from "@/lib/server/repo";
import { must, sb } from "@/lib/server/supabase";
import { assistantEmail, shortLogin, shortPassword, studentEmail, studentPassword, teacherEmail } from "@/lib/school";
import { normalizePhone } from "@/lib/sms";

/**
 * Generated accounts with short logins. Every login is reserved in public.app_logins
 * (primary key) so no two accounts — student or teacher — can ever share one.
 */
export interface NewAccount {
  userId: string;
  login: string;
  password: string;
}

export const newShortPassword = () => shortPassword(randomBytes(6));
/** Students get a 6-digit password (typed on a phone keypad). */
export const newStudentPassword = () => studentPassword(randomBytes(6));

async function loginFree(login: string): Promise<boolean> {
  const [a, t] = await Promise.all([
    sb().from("app_logins").select("login").eq("login", login).maybeSingle(),
    sb().from("teachers").select("login").eq("login", login).maybeSingle(),
  ]);
  return !must(a, "login check") && !must(t, "teacher login check");
}

/** Creates the auth user under a fresh short login (retries on any clash). */
export async function reserve(firstName: string, lastName: string, role: "student" | "teacher" | "assistant", by: string): Promise<NewAccount> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const login = shortLogin(firstName, lastName, role, randomBytes(3), attempt >= 4);
    if (!(await loginFree(login))) continue;
    const password = role === "student" ? newStudentPassword() : newShortPassword();
    const { data, error } = await sb().auth.admin.createUser({
      email: role === "teacher" ? teacherEmail(login) : role === "assistant" ? assistantEmail(login) : studentEmail(login),
      password,
      email_confirm: true,
      user_metadata: { role, name: `${firstName} ${lastName}`.trim() },
    });
    if (error || !data.user) {
      if (error?.code === "email_exists") continue;
      console.error("[accounts] create user", error);
      throw new ApiError(500, "create_failed", "Hisob yaratib bo‘lmadi.");
    }
    const ins = await sb().from("app_logins").insert({ login, user_id: data.user.id, role, created_by: by });
    if (ins.error) {
      await sb().auth.admin.deleteUser(data.user.id).catch(() => undefined);
      if (ins.error.code === "23505") continue; // taken a moment ago — try another
      must(ins, "login insert");
    }
    return { userId: data.user.id, login, password };
  }
  throw new ApiError(500, "no_login", "Bo‘sh login topilmadi. Qayta urinib ko‘ring.");
}

/** Student account + profile (Candidate ID) + membership in the chosen groups. */
export interface Contacts {
  phone?: string | null;
  parentPhone?: string | null;
  parentName?: string | null;
}

/** Saves the student's and parent's phone numbers (used for SMS from the centre's phone). */
export async function saveContacts(userId: string, c: Contacts): Promise<void> {
  const phone = normalizePhone(c.phone);
  const parent = normalizePhone(c.parentPhone);
  if (c.phone && !phone) throw new ApiError(400, "bad_phone", "O‘quvchi telefon raqami noto‘g‘ri.");
  if (c.parentPhone && !parent) throw new ApiError(400, "bad_phone", "Ota-ona telefon raqami noto‘g‘ri.");
  must(await sb().from("student_contacts").upsert({ user_id: userId, phone, parent_phone: parent, parent_name: c.parentName?.trim() || null, updated_at: new Date().toISOString() }), "contacts");
}

export async function contactsOf(ids: string[]): Promise<Map<string, { phone: string | null; parentPhone: string | null; parentName: string | null }>> {
  if (!ids.length) return new Map();
  const rows = (must(await sb().from("student_contacts").select("user_id, phone, parent_phone, parent_name").in("user_id", ids), "contacts of") ?? []) as { user_id: string; phone: string | null; parent_phone: string | null; parent_name: string | null }[];
  return new Map(rows.map((r) => [r.user_id, { phone: r.phone, parentPhone: r.parent_phone, parentName: r.parent_name }]));
}

export async function createStudent(firstName: string, lastName: string, groupIds: string[], by: string, contacts: Contacts = {}): Promise<NewAccount & { candidateId: string }> {
  // Check the numbers before an account exists.
  if (contacts.phone && !normalizePhone(contacts.phone)) throw new ApiError(400, "bad_phone", "O‘quvchi telefon raqami noto‘g‘ri.");
  if (contacts.parentPhone && !normalizePhone(contacts.parentPhone)) throw new ApiError(400, "bad_phone", "Ota-ona telefon raqami noto‘g‘ri.");
  const acc = await reserve(firstName, lastName, "student", by);
  try {
    const p = await createProfile(acc.userId, studentEmail(acc.login), { firstName, lastName, phone: normalizePhone(contacts.phone) ?? undefined }, true);
    if (contacts.phone || contacts.parentPhone || contacts.parentName) await saveContacts(acc.userId, contacts);
    if (groupIds.length) must(await sb().from("group_students").upsert(groupIds.map((g) => ({ group_id: g, user_id: acc.userId })), { onConflict: "group_id,user_id", ignoreDuplicates: true }), "group add");
    await audit("student.create", `users/${acc.userId}`, { login: acc.login, groups: groupIds.length }, by);
    return { ...acc, candidateId: p.candidateId };
  } catch (e) {
    await sb().auth.admin.deleteUser(acc.userId).catch(() => undefined);
    throw e;
  }
}

/** Teacher account with a short "t." login. */
export async function createTeacher(firstName: string, lastName: string, subject: string | null, phone: string | null, by: string): Promise<NewAccount> {
  const acc = await reserve(firstName, lastName, "teacher", by);
  const ins = await sb().from("teachers").insert({ user_id: acc.userId, login: acc.login, first_name: firstName, last_name: lastName, subject, phone });
  if (ins.error) {
    await sb().auth.admin.deleteUser(acc.userId).catch(() => undefined);
    must(ins, "teacher insert");
  }
  await sb().from("user_roles").upsert({ user_id: acc.userId, role: "teacher" });
  await audit("teacher.create", `teachers/${acc.userId}`, { login: acc.login }, by);
  return acc;
}

/** New short password for a generated student login. */
export async function resetStudent(userId: string, by: string): Promise<{ login: string; password: string }> {
  const row = must(await sb().from("app_logins").select("login, role").eq("user_id", userId).maybeSingle(), "login") as { login: string; role: string } | null;
  if (!row || row.role !== "student") throw new ApiError(404, "not_found", "Bu o‘quvchining generatsiya qilingan logini yo‘q.");
  const password = newStudentPassword();
  const { error } = await sb().auth.admin.updateUserById(userId, { password });
  if (error) throw new ApiError(500, "reset_failed", "Parolni yangilab bo‘lmadi.");
  await audit("student.reset_password", `users/${userId}`, { login: row.login }, by);
  return { login: row.login, password };
}

/** Generated logins of these users (for lists shown to the teacher/admin). */
export async function loginsOf(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = (must(await sb().from("app_logins").select("user_id, login").in("user_id", ids), "logins") ?? []) as { user_id: string; login: string }[];
  return new Map(rows.map((r) => [r.user_id, r.login]));
}
