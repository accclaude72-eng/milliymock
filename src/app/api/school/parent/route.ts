import { ok, route } from "@/lib/server/http";
import { parentDashboard, requireParent } from "@/lib/server/school";
import { liveFor } from "@/lib/server/school-live";

/** Parent view (read-only parent token): the child's results, upcoming tests and progress notes. */
export const GET = route(async (req) => {
  const childId = requireParent(req);
  const d = await parentDashboard(childId);
  return ok({ ...d, ...(await liveFor(childId, d.groups)) });
});
