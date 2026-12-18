import { requireAdmin } from "@/lib/server/admin-session";
import { ok, route } from "@/lib/server/http";

/** Who is signed in to the admin panel and which sections they may open (null perms = all). */
export const GET = route(async () => {
  const a = await requireAdmin("");
  return ok({ role: a.who.role, n: a.who.n, name: a.name, perms: a.perms });
});
