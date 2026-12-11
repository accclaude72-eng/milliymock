import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { assertTeachesGroup, requireTeacher } from "@/lib/server/school";
import { groupStudentIds, pushTo } from "@/lib/server/push";
import { must, sb } from "@/lib/server/supabase";

const Input = z.object({ groupId: z.string().uuid(), title: z.string().trim().min(1).max(140), startsAt: z.string().datetime({ offset: true }) });

/** Teacher sets the weekly test date: students and parents get a countdown and a "test started" notification. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  await assertTeachesGroup(t.user_id, b.groupId);
  const at = new Date(b.startsAt);
  if (at.getTime() < Date.now() - 60_000 || at.getTime() > Date.now() + 120 * 864e5) throw new ApiError(400, "bad_date", "Sana kelajakda va 4 oy ichida bo‘lishi kerak.");
  const row = must(await sb().from("group_tests").insert({ group_id: b.groupId, title: b.title, starts_at: at.toISOString(), teacher_id: t.user_id }).select("id").single(), "test insert") as { id: string };
  const ids = await groupStudentIds(b.groupId);
  await pushTo(ids, { type: "sync" });
  await pushTo(ids, { type: "test", id: `test-set:${row.id}`, title: `⏰ Haftalik test belgilandi: ${b.title}`, body: `Boshlanishi: ${at.toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. Taymer ilovada.` });
  await audit("school.test_date", `groups/${b.groupId}`, { at: at.toISOString() }, `teacher:${t.user_id}`);
  return ok({ id: row.id });
});

export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const groupId = new URL(req.url).searchParams.get("groupId") ?? "";
  await assertTeachesGroup(t.user_id, groupId);
  const rows = (must(await sb().from("group_tests").select("id, title, starts_at").eq("group_id", groupId).gte("starts_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("starts_at"), "tests") ?? []) as { id: string; title: string; starts_at: string }[];
  return ok({ tests: rows.map((r) => ({ id: r.id, title: r.title, startsAt: r.starts_at })) });
});

export const DELETE = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const r = must(await sb().from("group_tests").select("group_id").eq("id", id).maybeSingle(), "test") as { group_id: string } | null;
  if (!r) throw new ApiError(404, "not_found", "Topilmadi.");
  await assertTeachesGroup(t.user_id, r.group_id);
  must(await sb().from("group_tests").delete().eq("id", id), "test delete");
  return ok({ ok: true });
});
