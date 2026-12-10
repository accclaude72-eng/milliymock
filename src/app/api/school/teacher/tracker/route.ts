import { ok, route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/school";
import { trackerFor } from "@/lib/server/school-live";
import { must, sb } from "@/lib/server/supabase";

/** Teacher tracker: when their students last opened the app, and location only for those who allowed it. */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const groups = (must(await sb().from("school_groups").select("id").eq("teacher_id", t.user_id), "groups") ?? []) as { id: string }[];
  const mem = groups.length ? ((must(await sb().from("group_students").select("user_id").in("group_id", groups.map((g) => g.id)), "members") ?? []) as { user_id: string }[]) : [];
  return ok({ rows: await trackerFor([...new Set(mem.map((m) => m.user_id))]) });
});
