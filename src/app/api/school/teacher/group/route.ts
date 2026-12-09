import { ApiError, ok, route } from "@/lib/server/http";
import { requireTeacher, teacherGroupDetail } from "@/lib/server/school";

/** One of the teacher's groups: all weekly results and lessons. */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "invalid_input", "Guruh ko‘rsatilmagan.");
  return ok(await teacherGroupDetail(t, id));
});
