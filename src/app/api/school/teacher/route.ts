import { ok, route } from "@/lib/server/http";
import { requireTeacher, teacherDashboard } from "@/lib/server/school";

/** Teacher home: own groups with their students. */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  return ok(await teacherDashboard(t));
});
