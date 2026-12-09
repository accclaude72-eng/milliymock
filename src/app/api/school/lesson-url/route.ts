import { ok, route } from "@/lib/server/http";
import { lessonFileUrl } from "@/lib/server/school";
import { sb } from "@/lib/server/supabase";
import { ApiError } from "@/lib/server/http";

/** Short-lived link to a lesson's file/video for a group member or the group's teacher. */
export const GET = route(async (req) => {
  const h = req.headers.get("authorization") ?? "";
  if (!h.startsWith("Bearer ") || h.startsWith("Bearer p1.")) throw new ApiError(401, "unauthenticated", "Avval tizimga kiring.");
  const { data, error } = await sb().auth.getUser(h.slice(7));
  if (error || !data.user) throw new ApiError(401, "unauthenticated", "Sessiya muddati tugagan. Qayta kiring.");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const part = new URL(req.url).searchParams.get("part") === "solution" ? "solution" : "file";
  const url = await lessonFileUrl(id, { student: data.user.id, teacher: data.user.id }, part);
  return ok({ url });
});
