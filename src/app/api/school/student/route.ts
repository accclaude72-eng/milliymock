import { ok, route } from "@/lib/server/http";
import { studentDashboard } from "@/lib/server/school";
import { requireUser } from "@/lib/server/user-auth";

/** Student home: groups, weekly results, extra lessons, lab access and the A+ path. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  return ok(await studentDashboard(user.uid));
});
