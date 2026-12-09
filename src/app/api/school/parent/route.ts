import { ok, route } from "@/lib/server/http";
import { parentDashboard, requireParent } from "@/lib/server/school";

/** Parent view (read-only parent token): the child's weekly results and mock scores. */
export const GET = route(async (req) => {
  const childId = requireParent(req);
  return ok(await parentDashboard(childId));
});
