import { z } from "zod";
import { createStudent, resetStudent } from "@/lib/server/accounts";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/repo";
import { assertTeachesGroup, requireTeacher } from "@/lib/server/school";
import { must, sb } from "@/lib/server/supabase";

const Name = z.string().trim().min(1).max(60);
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), firstName: Name, lastName: Name, groupIds: z.array(z.string().uuid()).min(1).max(10) }),
  z.object({ action: z.literal("reset"), studentId: z.string().uuid() }),
]);

/**
 * Teacher creates a student account (short login + password, shown ONCE) and puts it into
 * one or more of the teacher's own groups. "reset" gives a new password to a student of their group.
 */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  const by = `teacher:${t.user_id}`;
  if (!(await rateLimit(`mkstudent:${t.user_id}`, 150, 864e5))) throw new ApiError(429, "rate_limited", "Bugungi limit tugadi (150 ta).");
  if (b.action === "create") {
    for (const g of b.groupIds) await assertTeachesGroup(t.user_id, g);
    const r = await createStudent(b.firstName, b.lastName, [...new Set(b.groupIds)], by);
    return ok({ studentId: r.userId, login: r.login, password: r.password, candidateId: r.candidateId, name: `${b.firstName} ${b.lastName}` });
  }
  const mine = (must(await sb().from("school_groups").select("id").eq("teacher_id", t.user_id), "groups") ?? []) as { id: string }[];
  const member = mine.length ? must(await sb().from("group_students").select("group_id").eq("user_id", b.studentId).in("group_id", mine.map((g) => g.id)).limit(1), "member") : [];
  if (!member?.length) throw new ApiError(404, "not_found", "Bu o‘quvchi sizning guruhingizda emas.");
  return ok(await resetStudent(b.studentId, by));
});
