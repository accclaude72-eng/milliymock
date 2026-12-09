import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit, rateLimit } from "@/lib/server/repo";
import { assertTeachesGroup, fullName, requireTeacher } from "@/lib/server/school";
import { T, must, sb } from "@/lib/server/supabase";
import type { Profile } from "@/lib/types";

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(2).max(80), subject: z.string().trim().max(80).optional().nullable() }),
  z.object({ action: z.literal("rename"), groupId: z.string().uuid(), name: z.string().trim().min(2).max(80), subject: z.string().trim().max(80).optional().nullable() }),
  z.object({ action: z.literal("add"), groupId: z.string().uuid(), candidateId: z.string().trim().min(5).max(20) }),
  z.object({ action: z.literal("remove"), groupId: z.string().uuid(), studentId: z.string().uuid() }),
]);

/**
 * Teachers manage their own groups: create, rename, add a student by ID number (MM-26-000123), remove.
 * The admin sees these groups under the teacher's name.
 */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  const actor = `teacher:${t.user_id}`;
  if (b.action === "create") {
    const g = must(await sb().from("school_groups").insert({ name: b.name, subject: b.subject || t.subject || null, teacher_id: t.user_id, created_by_teacher: true }).select("id").single(), "group create") as { id: string };
    await audit("group.create", `groups/${g.id}`, { name: b.name, by: "teacher" }, actor);
    return ok({ id: g.id });
  }
  await assertTeachesGroup(t.user_id, b.groupId);
  if (b.action === "rename") {
    must(await sb().from("school_groups").update({ name: b.name, subject: b.subject || null, updated_at: new Date().toISOString() }).eq("id", b.groupId), "group rename");
    return ok({ ok: true });
  }
  if (b.action === "remove") {
    must(await sb().from("group_students").delete().eq("group_id", b.groupId).eq("user_id", b.studentId), "group remove");
    await audit("group.remove_student", `groups/${b.groupId}`, { userId: b.studentId }, actor);
    return ok({ ok: true });
  }
  // Adding is by exact ID only (no browsing of other students' data); rate-limited against guessing.
  if (!(await rateLimit(`teacher-add:${t.user_id}`, 120, 60 * 60_000))) throw new ApiError(429, "rate_limited", "Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring.");
  const r = must(await sb().from(T.profiles).select("id, doc").eq("candidate_id", b.candidateId.toUpperCase()).maybeSingle(), "profile by id") as { id: string; doc: Profile } | null;
  if (!r || r.doc.status !== "active") throw new ApiError(404, "not_found", "Bu ID raqamli faol o‘quvchi topilmadi.");
  must(await sb().from("group_students").upsert({ group_id: b.groupId, user_id: r.id }, { onConflict: "group_id,user_id", ignoreDuplicates: true }), "group add");
  await audit("group.add_students", `groups/${b.groupId}`, { count: 1, by: "teacher" }, actor);
  return ok({ student: { id: r.id, name: fullName(r.doc), candidateId: r.doc.candidateId } });
});
