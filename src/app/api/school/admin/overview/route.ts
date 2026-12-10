import { ok, route } from "@/lib/server/http";
import { requireAdminBearer, trackerFor } from "@/lib/server/school-live";
import { fullName } from "@/lib/server/school";
import { T, must, sb } from "@/lib/server/supabase";
import type { Profile } from "@/lib/types";

/** Admin app: every teacher, group and student with their profile, app activity and consented locations. */
export const GET = route(async (req) => {
  requireAdminBearer(req);
  const [teachers, groups, members, profiles] = await Promise.all([
    sb().from("teachers").select("user_id, first_name, last_name, login, subject, active, created_at").order("last_name"),
    sb().from("school_groups").select("id, name, subject, teacher_id, created_by_teacher").order("name"),
    sb().from("group_students").select("group_id, user_id"),
    sb().from(T.profiles).select("id, doc").limit(5000),
  ]);
  const ts = (must(teachers, "teachers") ?? []) as { user_id: string; first_name: string; last_name: string; login: string; subject: string | null; active: boolean }[];
  const gs = (must(groups, "groups") ?? []) as { id: string; name: string; subject: string | null; teacher_id: string | null; created_by_teacher: boolean }[];
  const ms = (must(members, "members") ?? []) as { group_id: string; user_id: string }[];
  const ps = ((must(profiles, "profiles") ?? []) as { id: string; doc: Profile }[]).filter((p) => !ts.some((t) => t.user_id === p.id));
  const track = new Map((await trackerFor([...ps.map((p) => p.id), ...ts.map((t) => t.user_id)])).map((r) => [r.id, r]));
  const gName = new Map(gs.map((g) => [g.id, g.name]));
  return ok({
    teachers: ts.map((t) => ({ id: t.user_id, name: `${t.first_name} ${t.last_name}`, login: t.login, subject: t.subject, active: t.active, groups: gs.filter((g) => g.teacher_id === t.user_id).map((g) => g.name), apps: track.get(t.user_id)?.apps ?? [] })),
    groups: gs.map((g) => ({ id: g.id, name: g.name, subject: g.subject, teacher: ts.find((t) => t.user_id === g.teacher_id) ? `${ts.find((t) => t.user_id === g.teacher_id)!.first_name} ${ts.find((t) => t.user_id === g.teacher_id)!.last_name}` : null, createdByTeacher: g.created_by_teacher, students: ms.filter((m) => m.group_id === g.id).length })),
    students: ps
      .map((p) => ({
        id: p.id,
        name: fullName(p.doc),
        candidateId: p.doc.candidateId,
        email: p.doc.email,
        phone: p.doc.phone ?? null,
        region: p.doc.region ?? null,
        grade: p.doc.grade ?? null,
        status: p.doc.status,
        groups: ms.filter((m) => m.user_id === p.id).map((m) => gName.get(m.group_id) ?? ""),
        apps: track.get(p.id)?.apps ?? [],
        location: track.get(p.id)?.location ?? null,
      }))
      .sort((a, b) => (b.apps[0]?.lastSeenAt ?? "").localeCompare(a.apps[0]?.lastSeenAt ?? "") || a.name.localeCompare(b.name)),
  });
});
