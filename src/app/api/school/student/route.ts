import { ok, route } from "@/lib/server/http";
import { studentDashboard } from "@/lib/server/school";
import { liveFor } from "@/lib/server/school-live";
import { requireUser } from "@/lib/server/user-auth";
import { attendanceOf } from "@/lib/server/classroom";
import { myOmrNumber, titulFor } from "@/lib/server/titul";

/** Student home: groups, weekly results, lessons, lab access, A+ path, upcoming tests and notifications. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const d = await studentDashboard(user.uid);
  const [live, attendance, titul, sheetNo] = await Promise.all([liveFor(user.uid, d.groups), attendanceOf(user.uid), titulFor(user.uid, false).catch(() => []), myOmrNumber(user.uid).catch(() => null)]);
  return ok({ ...d, ...live, attendance, titul, sheetNo });
});
