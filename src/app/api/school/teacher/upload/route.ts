import { randomBytes } from "node:crypto";
import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { assertTeachesGroup, LESSON_BUCKET, MAX_LESSON_BYTES, requireTeacher } from "@/lib/server/school";
import { sb } from "@/lib/server/supabase";

const Input = z.object({ groupId: z.string().uuid(), fileName: z.string().trim().min(1).max(200), mime: z.string().max(120), size: z.number().int().positive() });

const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").slice(-80) || "fayl";

/** One-time signed URL so the teacher's app/browser uploads straight to the private bucket. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  if (b.size > MAX_LESSON_BYTES) throw new ApiError(413, "too_large", "Fayl 50 MB dan katta bo‘lmasligi kerak. Katta videolarni YouTube havolasi sifatida qo‘shing.");
  await assertTeachesGroup(t.user_id, b.groupId);
  const path = `${b.groupId}/${Date.now()}-${randomBytes(4).toString("hex")}-${safeName(b.fileName)}`;
  const { data, error } = await sb().storage.from(LESSON_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[school] upload url", error);
    throw new ApiError(500, "storage_error", "Yuklash uchun ruxsat olinmadi.");
  }
  return ok({ path: data.path, token: data.token, uploadUrl: data.signedUrl });
});
