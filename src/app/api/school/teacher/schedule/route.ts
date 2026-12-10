import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { assertTeachesGroup, requireTeacher } from "@/lib/server/school";
import { groupStudentIds, pushTo } from "@/lib/server/push";
import { must, sb } from "@/lib/server/supabase";

const Input = z.object({
  groupId: z.string().uuid(),
  title: z.string().trim().min(1).max(80),
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

/** Teacher sets lesson days and time (Tashkent time); apps remind 1 hour before and at the start. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  await assertTeachesGroup(t.user_id, b.groupId);
  const { count } = await sb().from("group_schedule").select("id", { count: "exact", head: true }).eq("group_id", b.groupId);
  if ((count ?? 0) >= 10) throw new ApiError(400, "too_many", "Bir guruhga ko‘pi bilan 10 ta dars vaqti.");
  const row = must(
    await sb().from("group_schedule").insert({ group_id: b.groupId, title: b.title, weekdays: [...new Set(b.weekdays)].sort(), at_time: b.time, teacher_id: t.user_id }).select("id").single(),
    "schedule insert",
  ) as { id: string };
  await pushTo(await groupStudentIds(b.groupId), { type: "sync" });
  await audit("school.schedule", `groups/${b.groupId}`, { weekdays: b.weekdays, time: b.time }, `teacher:${t.user_id}`);
  return ok({ id: row.id });
});

export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const groupId = new URL(req.url).searchParams.get("groupId") ?? "";
  await assertTeachesGroup(t.user_id, groupId);
  const rows = (must(await sb().from("group_schedule").select("id, title, weekdays, at_time").eq("group_id", groupId).order("at_time"), "schedule") ?? []) as { id: string; title: string; weekdays: number[]; at_time: string }[];
  return ok({ lessons: rows.map((r) => ({ id: r.id, title: r.title, weekdays: r.weekdays, time: r.at_time.slice(0, 5) })) });
});

export const DELETE = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const r = must(await sb().from("group_schedule").select("group_id").eq("id", id).maybeSingle(), "schedule") as { group_id: string } | null;
  if (!r) throw new ApiError(404, "not_found", "Topilmadi.");
  await assertTeachesGroup(t.user_id, r.group_id);
  must(await sb().from("group_schedule").delete().eq("id", id), "schedule delete");
  return ok({ ok: true });
});
