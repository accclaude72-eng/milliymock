import { requireAdmin } from "@/lib/server/admin-session";
import { ok, route } from "@/lib/server/http";
import type { AssistantRow } from "@/lib/server/staff";
import type { TeacherRow } from "@/lib/server/school";
import { must, sb } from "@/lib/server/supabase";

/**
 * CEO control: every teacher-admin and assistant, and the last 300 actions they made
 * (attendance, students, tests, SMS, assistants…) from the audit log.
 */
export const GET = route(async () => {
  await requireAdmin();
  const [t, a, logs] = await Promise.all([
    sb().from("teachers").select("*").order("last_name"),
    sb().from("assistants").select("*").order("created_at"),
    sb().from("audit_logs").select("at, actor, action, target, details").or('actor.like."teacher:*",actor.like."assistant:*"').order("at", { ascending: false }).limit(300),
  ]);
  const teachers = (must(t, "teachers") ?? []) as TeacherRow[];
  const assistants = (must(a, "assistants") ?? []) as AssistantRow[];
  const names = new Map<string, string>();
  for (const x of teachers) names.set(`teacher:${x.user_id}`, `${x.first_name} ${x.last_name}`);
  for (const x of assistants) names.set(`assistant:${x.user_id}`, `${x.first_name} ${x.last_name} (assistent)`);
  const rows = (must(logs, "logs") ?? []) as { at: string; actor: string; action: string; target: string; details: Record<string, unknown> }[];
  const since = Date.now() - 7 * 864e5;
  const week = new Map<string, number>();
  for (const r of rows) if (Date.parse(r.at) > since) week.set(r.actor, (week.get(r.actor) ?? 0) + 1);
  return ok({
    teachers: teachers.map((x) => ({
      userId: x.user_id,
      name: `${x.first_name} ${x.last_name}`,
      login: x.login,
      active: x.active,
      actions7d: week.get(`teacher:${x.user_id}`) ?? 0,
      assistants: assistants
        .filter((y) => y.teacher_id === x.user_id)
        .map((y) => ({ userId: y.user_id, name: `${y.first_name} ${y.last_name}`, login: y.login, perms: y.perms, active: y.active, actions7d: week.get(`assistant:${y.user_id}`) ?? 0 })),
    })),
    log: rows.map((r) => ({ at: r.at, who: names.get(r.actor) ?? r.actor, actor: r.actor, action: r.action, target: r.target, details: r.details })),
  });
});
