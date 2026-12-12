import { z } from "zod";
import { ApiError, ok, route } from "@/lib/server/http";
import { requireStaff } from "@/lib/server/staff";
import { must, sb } from "@/lib/server/supabase";

/**
 * "Ustoz kabineti": the original USTOZ program run inside the teacher app.
 * GET          → short-lived signed URL of the program (it holds book answer keys, so never public).
 * GET ?data=1  → this teacher's saved program data (assistants share their teacher's).
 * PUT {data}   → saves it.
 */
export const maxDuration = 30;
const FILE = "ustoz.html";
const MAX = 4_000_000;

export const GET = route(async (req) => {
  const s = await requireStaff(req, "tests");
  const owner = s.teacher.user_id;
  if (new URL(req.url).searchParams.get("data")) {
    const r = must(await sb().from("teacher_kabinet").select("data, updated_at").eq("teacher_id", owner).maybeSingle(), "kabinet") as { data: unknown; updated_at: string } | null;
    return ok({ data: r?.data ?? null, at: r?.updated_at ?? null });
  }
  const list = await sb().storage.from("kabinet").list("", { search: FILE });
  const f = list.data?.find((x) => x.name === FILE);
  if (!f) throw new ApiError(404, "not_found", "Ustoz kabineti hali serverga yuklanmagan.");
  const { data, error } = await sb().storage.from("kabinet").createSignedUrl(FILE, 600);
  if (error || !data) throw new ApiError(500, "storage", "Kabinetni ochib bo‘lmadi.");
  return ok({ url: data.signedUrl, version: f.updated_at ?? f.id ?? "1", owner, name: `${s.teacher.first_name} ${s.teacher.last_name}`.trim() });
});

const Body = z.object({ data: z.record(z.string(), z.unknown()) });

export const PUT = route(async (req) => {
  const s = await requireStaff(req, "tests");
  const raw = await req.text();
  if (raw.length > MAX) throw new ApiError(413, "too_large", "Ma’lumot juda katta (4 MB dan oshdi). Eski natijalarni zaxiraga olib, tozalang.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "invalid_input", "Noto‘g‘ri ma’lumot.");
  }
  const b = Body.parse(json);
  must(await sb().from("teacher_kabinet").upsert({ teacher_id: s.teacher.user_id, data: b.data, updated_at: new Date().toISOString(), updated_by: s.actor }), "kabinet");
  return ok({ saved: true });
});
