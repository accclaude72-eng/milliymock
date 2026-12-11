import { ok, route } from "@/lib/server/http";
import { teacherDashboard } from "@/lib/server/school";
import { PERM_LABELS, requireStaff } from "@/lib/server/staff";

/** Home for the assistant app (and teachers): who I am, my permissions and the teacher's groups. */
export const GET = route(async (req) => {
  const s = await requireStaff(req);
  const d = await teacherDashboard(s.teacher);
  const perms = s.assistant ? s.assistant.perms : (Object.keys(PERM_LABELS) as (keyof typeof PERM_LABELS)[]);
  return ok({
    me: { name: s.name, role: s.role, login: s.assistant?.login ?? s.teacher.login, teacher: `${s.teacher.first_name} ${s.teacher.last_name}`, perms, permLabels: PERM_LABELS },
    groups: d.groups,
  });
});
