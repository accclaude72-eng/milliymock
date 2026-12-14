import { z } from "zod";
import { contactsOf, createStudent, resetStudent, saveContacts } from "@/lib/server/accounts";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit, rateLimit } from "@/lib/server/repo";
import { CENTRE, enqueue } from "@/lib/server/sms";
import { requireStaff, staffGroup } from "@/lib/server/staff";
import { normalizePhone } from "@/lib/sms";
import { must, sb } from "@/lib/server/supabase";

const Name = z.string().trim().min(1).max(60);
const Phone = z.string().trim().max(30).optional().nullable();
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), firstName: Name, lastName: Name, groupIds: z.array(z.string().uuid()).min(1).max(10), phone: Phone, parentPhone: Phone, parentName: z.string().trim().max(80).optional().nullable(), smsLogin: z.boolean().optional() }),
  z.object({ action: z.literal("reset"), studentId: z.string().uuid() }),
  z.object({ action: z.literal("contacts"), studentId: z.string().uuid(), phone: Phone, parentPhone: Phone, parentName: z.string().trim().max(80).optional().nullable() }),
  z.object({ action: z.literal("getContacts"), studentId: z.string().uuid() }),
]);

/**
 * Teacher (or an assistant with the "students" permission) creates a student account: short login +
 * password (shown ONCE), the student's and parent's phone numbers, and the groups.
 */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const s = await requireStaff(req, "students");
  const b = Input.parse(await readJson(req));
  if (!(await rateLimit(`mkstudent:${s.teacher.user_id}`, 150, 864e5))) throw new ApiError(429, "rate_limited", "Bugungi limit tugadi (150 ta).");
  if (b.action === "create") {
    for (const g of b.groupIds) await staffGroup(s, g);
    const r = await createStudent(b.firstName, b.lastName, [...new Set(b.groupIds)], s.actor, { phone: b.phone, parentPhone: b.parentPhone, parentName: b.parentName });
    // Optional: the parent gets the login by SMS at once (no copying by hand).
    let smsSent = false;
    const to = b.smsLogin ? normalizePhone(b.parentPhone) : null;
    if (to && s.can("sms")) {
      smsSent = (await enqueue([{ phone: to, kind: "custom", studentId: r.userId, body: `${CENTRE()}: ${b.firstName} uchun BEST ilovasi. Login: ${r.login} Parol: ${r.password}` }], s.actor).catch(() => 0)) > 0;
    }
    return ok({ smsSent, studentId: r.userId, login: r.login, password: r.password, candidateId: r.candidateId, name: `${b.firstName} ${b.lastName}` });
  }
  const mine = (must(await sb().from("school_groups").select("id").eq("teacher_id", s.teacher.user_id), "groups") ?? []) as { id: string }[];
  const member = mine.length ? must(await sb().from("group_students").select("group_id").eq("user_id", b.studentId).in("group_id", mine.map((g) => g.id)).limit(1), "member") : [];
  if (!member?.length) throw new ApiError(404, "not_found", "Bu o‘quvchi sizning guruhingizda emas.");
  if (b.action === "getContacts") return ok((await contactsOf([b.studentId])).get(b.studentId) ?? { phone: null, parentPhone: null, parentName: null });
  if (b.action === "contacts") {
    await saveContacts(b.studentId, b);
    await audit("student.contacts", `users/${b.studentId}`, {}, s.actor);
    return ok({ ok: true });
  }
  return ok(await resetStudent(b.studentId, s.actor));
});
