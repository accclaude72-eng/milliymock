import { z } from "zod";
import { requireAdmin } from "@/lib/server/admin-session";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { fullName, profilesOf, type GroupRow } from "@/lib/server/school";
import { T, must, sb } from "@/lib/server/supabase";
import type { Profile } from "@/lib/types";

/** Groups with their teacher and students; `?q=` also searches students to add. */
export const GET = route(async (req) => {
  await requireAdmin();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();
  const [groups, members] = await Promise.all([sb().from("school_groups").select("*").order("name"), sb().from("group_students").select("group_id, user_id").limit(20000)]);
  const mem = (must(members, "members") ?? []) as { group_id: string; user_id: string }[];
  const profiles = await profilesOf([...new Set(mem.map((m) => m.user_id))]);
  let found: { userId: string; name: string; candidateId: string; email: string }[] = [];
  if (q.length >= 2) {
    const rows = (must(await sb().from(T.profiles).select("id, doc").order("created_ms", { ascending: false }).limit(3000), "profiles") ?? []) as { id: string; doc: Profile }[];
    found = rows
      .filter(({ doc: p }) => [p.firstName, p.lastName, `${p.firstName} ${p.lastName}`, p.email, p.candidateId, p.phone].filter(Boolean).some((x) => String(x).toLowerCase().includes(q)))
      .slice(0, 30)
      .map(({ id, doc: p }) => ({ userId: id, name: fullName(p), candidateId: p.candidateId, email: p.email }));
  }
  return ok({
    groups: ((must(groups, "groups") ?? []) as GroupRow[]).map((g) => ({
      id: g.id,
      name: g.name,
      subject: g.subject,
      note: g.note,
      teacherId: g.teacher_id,
      createdByTeacher: !!(g as GroupRow & { created_by_teacher?: boolean }).created_by_teacher,
      students: mem
        .filter((m) => m.group_id === g.id)
        .map((m) => profiles.get(m.user_id))
        .filter((p): p is Profile => !!p)
        .map((p) => ({ userId: p.uid, name: fullName(p), candidateId: p.candidateId }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })),
    found,
  });
});

const Base = { name: z.string().trim().min(2).max(80), subject: z.string().trim().max(80).optional().nullable(), teacherId: z.string().uuid().nullable(), note: z.string().trim().max(300).optional().nullable() };
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), ...Base }),
  z.object({ action: z.literal("update"), id: z.string().uuid(), ...Base }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
  z.object({ action: z.literal("add"), id: z.string().uuid(), userIds: z.array(z.string().uuid()).min(1).max(200) }),
  z.object({ action: z.literal("remove"), id: z.string().uuid(), userId: z.string().uuid() }),
]);

async function assertTeacher(id: string | null) {
  if (!id) return;
  const t = must(await sb().from("teachers").select("user_id").eq("user_id", id).maybeSingle(), "teacher");
  if (!t) throw new ApiError(400, "no_teacher", "O‘qituvchi topilmadi.");
}

/** create / update / delete a group; add / remove students. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireAdmin();
  const b = Input.parse(await readJson(req));
  const now = new Date().toISOString();
  switch (b.action) {
    case "create": {
      await assertTeacher(b.teacherId);
      const g = must(await sb().from("school_groups").insert({ name: b.name, subject: b.subject || null, teacher_id: b.teacherId, note: b.note || null }).select("id").single(), "group create") as { id: string };
      await audit("group.create", `groups/${g.id}`, { name: b.name, teacherId: b.teacherId });
      return ok({ id: g.id });
    }
    case "update":
      await assertTeacher(b.teacherId);
      must(await sb().from("school_groups").update({ name: b.name, subject: b.subject || null, teacher_id: b.teacherId, note: b.note || null, updated_at: now }).eq("id", b.id), "group update");
      await audit("group.update", `groups/${b.id}`, { name: b.name, teacherId: b.teacherId });
      return ok({ ok: true });
    case "delete":
      must(await sb().from("school_groups").delete().eq("id", b.id), "group delete");
      await audit("group.delete", `groups/${b.id}`, {});
      return ok({ ok: true });
    case "add": {
      const profiles = await profilesOf(b.userIds);
      const rows = b.userIds.filter((u) => profiles.has(u)).map((u) => ({ group_id: b.id, user_id: u }));
      if (rows.length) must(await sb().from("group_students").upsert(rows, { onConflict: "group_id,user_id", ignoreDuplicates: true }), "group add");
      await audit("group.add_students", `groups/${b.id}`, { count: rows.length });
      return ok({ added: rows.length });
    }
    case "remove":
      must(await sb().from("group_students").delete().eq("group_id", b.id).eq("user_id", b.userId), "group remove");
      await audit("group.remove_student", `groups/${b.id}`, { userId: b.userId });
      return ok({ ok: true });
  }
});
