import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { assertTeachesGroup, LESSON_BUCKET, MAX_LESSON_BYTES, requireTeacher } from "@/lib/server/school";
import { objectMeta, deleteObject } from "@/lib/server/storage";
import { must, sb } from "@/lib/server/supabase";

const Input = z.object({
  groupId: z.string().uuid(),
  title: z.string().trim().min(1).max(140),
  body: z.string().trim().max(4000).optional().nullable(),
  kind: z.enum(["video", "file", "link", "text", "test"]),
  url: z.string().trim().url().max(1000).refine((u) => /^https:\/\//i.test(u), "Havola https:// bilan boshlanishi kerak").optional().nullable(),
  file: z.object({ path: z.string().max(400), fileName: z.string().max(200), mime: z.string().max(120) }).optional().nullable(),
  /** For kind "test": the full solution as a file and/or text. */
  solution: z.object({ path: z.string().max(400), fileName: z.string().max(200), mime: z.string().max(120) }).optional().nullable(),
  solutionText: z.string().trim().max(8000).optional().nullable(),
});

/** Adds an extra lesson (video/file/link/text) to a group. Visible to the group's students only. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  await assertTeachesGroup(t.user_id, b.groupId);
  let size: number | null = null;
  if (b.file) {
    if (!b.file.path.startsWith(`${b.groupId}/`)) throw new ApiError(400, "bad_path", "Fayl yo‘li noto‘g‘ri.");
    const meta = await objectMeta(LESSON_BUCKET, b.file.path);
    if (!meta) throw new ApiError(400, "file_missing", "Fayl hali yuklanmagan.");
    if (meta.size > MAX_LESSON_BYTES) throw new ApiError(413, "too_large", "Fayl 50 MB dan katta.");
    size = meta.size;
  } else if (b.kind !== "text" && !b.url) throw new ApiError(400, "need_url", "Havola yoki fayl qo‘shing.");
  if (b.solution) {
    if (!b.solution.path.startsWith(`${b.groupId}/`)) throw new ApiError(400, "bad_path", "Yechim fayli yo‘li noto‘g‘ri.");
    if (!(await objectMeta(LESSON_BUCKET, b.solution.path))) throw new ApiError(400, "file_missing", "Yechim fayli hali yuklanmagan.");
  }
  if (b.kind === "test" && !b.solution && !b.solutionText) throw new ApiError(400, "need_solution", "Testning to‘liq yechimini (fayl yoki matn) qo‘shing.");
  const row = must(
    await sb()
      .from("group_lessons")
      .insert({ group_id: b.groupId, title: b.title, body: b.body || null, kind: b.kind, url: b.file ? null : (b.url ?? null), storage_path: b.file?.path ?? null, file_name: b.file?.fileName ?? null, mime: b.file?.mime ?? null, size_bytes: size, teacher_id: t.user_id, solution_path: b.solution?.path ?? null, solution_name: b.solution?.fileName ?? null, solution_mime: b.solution?.mime ?? null, solution_text: b.solutionText || null })
      .select("id")
      .single(),
    "lesson insert",
  ) as { id: string };
  await audit("school.lesson", `groups/${b.groupId}`, { lesson: row.id, kind: b.kind }, `teacher:${t.user_id}`);
  return ok({ id: row.id });
});

/** Removes one of the teacher's lessons (and its uploaded file). */
export const DELETE = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const l = must(await sb().from("group_lessons").select("group_id, storage_path, solution_path").eq("id", id).maybeSingle(), "lesson") as { group_id: string; storage_path: string | null; solution_path: string | null } | null;
  if (!l) throw new ApiError(404, "not_found", "Dars topilmadi.");
  await assertTeachesGroup(t.user_id, l.group_id);
  must(await sb().from("group_lessons").delete().eq("id", id), "lesson delete");
  if (l.storage_path) await deleteObject(LESSON_BUCKET, l.storage_path);
  if (l.solution_path) await deleteObject(LESSON_BUCKET, l.solution_path);
  return ok({ ok: true });
});
