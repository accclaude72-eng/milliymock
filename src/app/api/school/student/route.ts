import { ok, route } from "@/lib/server/http";
import { studentDashboard } from "@/lib/server/school";
import { liveFor } from "@/lib/server/school-live";
import { requireUser } from "@/lib/server/user-auth";
import { attendanceOf } from "@/lib/server/classroom";

/** Student home: groups, weekly results, lessons, lab access, A+ path, upcoming tests and notifications. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const d = await studentDashboard(user.uid);
  const [live, attendance] = await Promise.all([liveFor(user.uid, d.groups), attendanceOf(user.uid)]);
  return ok({ ...d, ...live, attendance });
});
