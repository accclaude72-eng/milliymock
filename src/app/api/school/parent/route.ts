import { ok, route } from "@/lib/server/http";
import { parentDashboard, requireParent } from "@/lib/server/school";
import { liveFor } from "@/lib/server/school-live";
import { attendanceOf } from "@/lib/server/classroom";

/** Parent view (read-only parent token): the child's results, upcoming tests and progress notes. */
export const GET = route(async (req) => {
  const childId = requireParent(req);
  const d = await parentDashboard(childId);
  const [live, attendance] = await Promise.all([liveFor(childId, d.groups), attendanceOf(childId)]);
  return ok({ ...d, ...live, attendance });
});
