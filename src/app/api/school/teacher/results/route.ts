import { after } from "next/server";
import { z } from "zod";
import { mondayOf } from "@/lib/school";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { assertTeachesGroup, requireTeacher } from "@/lib/server/school";
import { monitorProgress } from "@/lib/server/school-live";
import { must, sb } from "@/lib/server/supabase";

const Input = z.object({
  groupId: z.string().uuid(),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().trim().min(1).max(120),
  maxScore: z.number().positive().max(100000),
  rows: z
    .array(z.object({ studentId: z.string().uuid(), score: z.number().min(0).max(100000).nullable(), note: z.string().trim().max(500).nullable().optional() }))
    .min(1)
    .max(300),
});

/** Saves one weekly test for a whole group (upsert; an empty score removes that student's row). */
export const maxDuration = 300;

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  await assertTeachesGroup(t.user_id, b.groupId);
  const week = mondayOf(b.weekStart);
  const members = new Set(((must(await sb().from("group_students").select("user_id").eq("group_id", b.groupId), "members") ?? []) as { user_id: string }[]).map((m) => m.user_id));
  const bad = b.rows.find((r) => !members.has(r.studentId));
  if (bad) throw new ApiError(400, "not_member", "Ro‘yxatda guruhga kirmagan o‘quvchi bor.");
  const over = b.rows.find((r) => r.score !== null && r.score > b.maxScore);
  if (over) throw new ApiError(400, "score_over", `Ball ${b.maxScore} dan oshmasligi kerak.`);
  const now = new Date().toISOString();
  const up = b.rows
    .filter((r) => r.score !== null)
    .map((r) => ({ group_id: b.groupId, student_id: r.studentId, week_start: week, title: b.title, score: r.score, max_score: b.maxScore, note: r.note || null, teacher_id: t.user_id, updated_at: now }));
  const clear = b.rows.filter((r) => r.score === null).map((r) => r.studentId);
  if (up.length) must(await sb().from("weekly_results").upsert(up, { onConflict: "group_id,student_id,week_start,title" }), "results upsert");
  if (clear.length) must(await sb().from("weekly_results").delete().eq("group_id", b.groupId).eq("week_start", week).eq("title", b.title).in("student_id", clear), "results clear");
  await audit("school.results", `groups/${b.groupId}`, { week, title: b.title, saved: up.length, cleared: clear.length }, `teacher:${t.user_id}`);
  // AI watches for big jumps or drops and notifies the student and parent apps (after the response).
  after(() => monitorProgress({ students: b.rows.map((r) => r.studentId) }).catch(() => undefined));
  return ok({ saved: up.length, cleared: clear.length, weekStart: week });
});

/** Deletes one result row from one of the teacher's groups. */
export const DELETE = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const r = must(await sb().from("weekly_results").select("group_id").eq("id", id).maybeSingle(), "result") as { group_id: string } | null;
  if (!r) throw new ApiError(404, "not_found", "Natija topilmadi.");
  await assertTeachesGroup(t.user_id, r.group_id);
  must(await sb().from("weekly_results").delete().eq("id", id), "result delete");
  return ok({ ok: true });
});
