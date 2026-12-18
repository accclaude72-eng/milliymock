import { requireCeo } from "@/lib/server/admin-session";
import { staffOverview } from "@/lib/server/ceo";
import { ok, route } from "@/lib/server/http";

/** The whole team at a glance: admins, teachers with their groups and students, assistants. */
export const GET = route(async () => {
  await requireCeo();
  return ok(await staffOverview());
});
