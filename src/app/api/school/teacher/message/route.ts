import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit, rateLimit } from "@/lib/server/repo";
import { assertTeachesGroup, requireTeacher } from "@/lib/server/school";
import { pushTo } from "@/lib/server/push";
import { recordMessage } from "@/lib/server/classroom";
import { must, sb } from "@/lib/server/supabase";

const Input = z.object({ groupId: z.string().uuid(), text: z.string().trim().min(1).max(1000) });

/** Teacher sends a message to the whole group: it lands in every student's inbox (parents see it too) and phones get a notification. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  await assertTeachesGroup(t.user_id, b.groupId);
  if (!(await rateLimit(`grpmsg:${t.user_id}`, 30, 864e5))) throw new ApiError(429, "rate_limited", "Bugun xabarlar soni chegarasiga yetdingiz (30 ta).");
  const g = must(await sb().from("school_groups").select("name").eq("id", b.groupId).maybeSingle(), "group") as { name: string } | null;
  const studs = (must(await sb().from("group_students").select("user_id").eq("group_id", b.groupId), "students") ?? []) as { user_id: string }[];
  if (!studs.length) throw new ApiError(400, "empty", "Guruhda o‘quvchi yo‘q.");
  const ref = `msg:${randomUUID()}`;
  const title = `📢 ${g?.name ?? "Guruh"}: o‘qituvchi xabari`.slice(0, 160);
  const rows = (must(await sb().from("app_inbox").insert(studs.map((s) => ({ user_id: s.user_id, kind: "note", title, body: b.text, ref }))).select("id, user_id"), "message insert") ?? []) as { id: string; user_id: string }[];
  await recordMessage(t, b.groupId, ref, b.text, rows.length);
  // Instant push to every student's and parent's phone (same text, each with its own inbox id).
  await Promise.all(rows.map((r) => pushTo([r.user_id], { type: "inbox", id: r.id, title, body: b.text.slice(0, 300) })));
  await audit("school.group_message", `groups/${b.groupId}`, { n: studs.length }, `teacher:${t.user_id}`);
  return ok({ sent: studs.length });
});
