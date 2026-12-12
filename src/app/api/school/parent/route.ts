import { ok, route } from "@/lib/server/http";
import { parentDashboard, requireParent } from "@/lib/server/school";
import { liveFor } from "@/lib/server/school-live";
import { attendanceOf } from "@/lib/server/classroom";
import { myOmrNumber, titulFor } from "@/lib/server/titul";

/** Parent view (read-only parent token): the child's results, upcoming tests and progress notes. */
export const GET = route(async (req) => {
  const childId = requireParent(req);
  const d = await parentDashboard(childId);
  const [live, attendance, titul, sheetNo] = await Promise.all([liveFor(childId, d.groups), attendanceOf(childId), titulFor(childId, true).catch(() => []), myOmrNumber(childId).catch(() => null)]);
  return ok({ ...d, ...live, attendance, titul, sheetNo });
});
