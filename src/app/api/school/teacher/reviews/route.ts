import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { assertTeachesGroup, LESSON_BUCKET, requireTeacher } from "@/lib/server/school";
import { deleteObject } from "@/lib/server/storage";
import { must, sb } from "@/lib/server/supabase";

const Path = z.string().max(400);
const Input = z.object({
  groupId: z.string().uuid(),
  studentId: z.string().uuid(),
  title: z.string().trim().min(1).max(140),
  sheets: z.array(Path).max(20),
  items: z
    .array(z.object({ q: z.string().trim().min(1).max(20), ok: z.boolean(), correct: z.string().trim().max(200).nullable().optional(), note: z.string().trim().max(1000).nullable().optional(), image: Path.nullable().optional() }))
    .min(1)
    .max(200),
});

/** Teacher checks one student's answer sheet: photos + correct/wrong per question with the right answer and its solution photo. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  await assertTeachesGroup(t.user_id, b.groupId);
  const member = must(await sb().from("group_students").select("user_id").eq("group_id", b.groupId).eq("user_id", b.studentId).maybeSingle(), "member");
  if (!member) throw new ApiError(400, "not_member", "O‘quvchi bu guruhda emas.");
  const paths = [...b.sheets, ...b.items.map((i) => i.image ?? "").filter(Boolean)];
  if (paths.some((p) => !p.startsWith(`${b.groupId}/`))) throw new ApiError(400, "bad_path", "Rasm yo‘li noto‘g‘ri.");
  const items = b.items.map((i) => ({ q: i.q, ok: i.ok, correct: i.ok ? null : i.correct || null, note: i.note || null, image: i.ok ? null : i.image || null }));
  const row = must(await sb().from("answer_reviews").insert({ group_id: b.groupId, student_id: b.studentId, teacher_id: t.user_id, title: b.title, sheets: b.sheets, items }).select("id").single(), "review insert") as { id: string };
  await audit("school.review", `groups/${b.groupId}`, { review: row.id, student: b.studentId, wrong: items.filter((i) => !i.ok).length }, `teacher:${t.user_id}`);
  return ok({ id: row.id });
});

/** Deletes a review and its photos. */
export const DELETE = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const r = must(await sb().from("answer_reviews").select("group_id, sheets, items").eq("id", id).maybeSingle(), "review") as { group_id: string; sheets: string[]; items: { image: string | null }[] } | null;
  if (!r) throw new ApiError(404, "not_found", "Topilmadi.");
  await assertTeachesGroup(t.user_id, r.group_id);
  must(await sb().from("answer_reviews").delete().eq("id", id), "review delete");
  for (const p of [...r.sheets, ...r.items.map((i) => i.image ?? "")].filter(Boolean)) await deleteObject(LESSON_BUCKET, p);
  return ok({ ok: true });
});
