import { randomUUID } from "node:crypto";
import { z } from "zod";
import { contactsOf } from "@/lib/server/accounts";
import { recordMessage } from "@/lib/server/classroom";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { pushTo } from "@/lib/server/push";
import { audit, rateLimit } from "@/lib/server/repo";
import { profilesOf } from "@/lib/server/school";
import { smsParents, templates } from "@/lib/server/sms";
import { requireStaff, staffGroup } from "@/lib/server/staff";
import { must, sb } from "@/lib/server/supabase";
import { smsParts } from "@/lib/sms";

const uuid = /^[0-9a-f-]{36}$/i;

async function members(groupId: string) {
  return ((must(await sb().from("group_students").select("user_id").eq("group_id", groupId), "members") ?? []) as { user_id: string }[]).map((m) => m.user_id);
}

/** "{ism}" / "{familiya}" in the teacher's text become each student's own name. */
const personal = (text: string, first: string, last: string) => text.replaceAll("{ism}", first).replaceAll("{familiya}", last);

/**
 * GET                      → the SMS templates (so the apps can show a preview).
 * GET ?groupId=&since=     → per student: parent's number and what happened to the SMS sent since `since`
 *                            (queued / sending / sent / failed / no number), and whether the SMS phone is online.
 */
export const GET = route(async (req) => {
  const s = await requireStaff(req, "sms");
  const u = new URL(req.url).searchParams;
  const groupId = u.get("groupId");
  if (!groupId) return ok({ templates: await templates() });
  if (!uuid.test(groupId)) throw new ApiError(400, "invalid_input", "Guruh noto‘g‘ri.");
  await staffGroup(s, groupId);
  const since = u.get("since");
  const ids = await members(groupId);
  const [profiles, contacts, devices] = await Promise.all([
    profilesOf(ids),
    contactsOf(ids),
    sb().from("sms_devices").select("last_seen_at").eq("active", true),
  ]);
  const last = new Map<string, { status: string; sent_at: string | null; error: string | null; created_at: string }>();
  if (since && !Number.isNaN(Date.parse(since)) && ids.length) {
    const rows = (must(
      await sb().from("sms_outbox").select("student_id, status, sent_at, error, created_at").eq("kind", "custom").in("student_id", ids).gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
      "outbox",
    ) ?? []) as { student_id: string; status: string; sent_at: string | null; error: string | null; created_at: string }[];
    for (const r of rows) if (!last.has(r.student_id)) last.set(r.student_id, r);
  }
  const online = ((must(devices, "devices") ?? []) as { last_seen_at: string | null }[]).some((d) => d.last_seen_at && Date.now() - Date.parse(d.last_seen_at) < 2 * 60_000);
  const rows = ids
    .map((id) => {
      const p = profiles.get(id);
      const phone = contacts.get(id)?.parentPhone ?? null;
      const o = last.get(id);
      return { studentId: id, name: p ? `${p.firstName} ${p.lastName}`.trim() : "O‘quvchi", phone, status: !phone ? "nophone" : (o?.status ?? null), sentAt: o?.sent_at ?? null, error: o?.error ?? null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return ok({ rows, online });
});

const Input = z.object({
  groupId: z.string().uuid(),
  studentIds: z.array(z.string().uuid()).max(300).optional(),
  text: z.string().trim().min(1).max(400),
  sms: z.boolean().default(true),
  app: z.boolean().default(true),
});

/**
 * One message to the parents of the whole group (or chosen students): as an SMS from the centre's SMS phone
 * (queued, sent one by one) and, at the same time, into the student's and parent's apps with a notification.
 */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const s = await requireStaff(req, "sms");
  const b = Input.parse(await readJson(req));
  if (!b.sms && !b.app) throw new ApiError(400, "invalid_input", "SMS yoki ilova — kamida bittasini tanlang.");
  const g = await staffGroup(s, b.groupId);
  const all = await members(b.groupId);
  const ids = b.studentIds?.length ? b.studentIds.filter((x) => all.includes(x)) : all;
  if (!ids.length) throw new ApiError(400, "empty", "O‘quvchi tanlanmagan.");
  const profiles = await profilesOf(ids);
  const name = (id: string) => ({ first: profiles.get(id)?.firstName ?? "", last: profiles.get(id)?.lastName ?? "" });
  const since = new Date(Date.now() - 1000).toISOString();

  let r = { queued: 0, missing: [] as string[], preview: null as string | null, parts: 0 };
  if (b.sms) r = await smsParents(ids, "custom", (id) => ({ guruh: g.name, matn: personal(b.text, name(id).first, name(id).last) }), s.actor);

  let app = 0;
  if (b.app) {
    if (!(await rateLimit(`grpsms-app:${s.teacher.user_id}`, 60, 864e5))) throw new ApiError(429, "rate_limited", "Bugun ilovaga xabarlar chegarasiga yetdingiz (60 ta).");
    const ref = `msg:${randomUUID()}`;
    const title = `📩 ${g.name}: ustoz xabari`.slice(0, 160);
    const rows = (must(
      await sb().from("app_inbox").insert(ids.map((id) => ({ user_id: id, kind: "note", title, body: personal(b.text, name(id).first, name(id).last), ref }))).select("id, user_id, body"),
      "inbox",
    ) ?? []) as { id: string; user_id: string; body: string }[];
    await recordMessage(s.teacher, b.groupId, ref, b.text, rows.length);
    // Student's and parent's phones get it at once (each with its own inbox id).
    await Promise.all(rows.map((x) => pushTo([x.user_id], { type: "inbox", id: x.id, title, body: x.body.slice(0, 300) })));
    app = rows.length;
  }
  await audit("sms.custom", `groups/${b.groupId}`, { queued: r.queued, app }, s.actor);
  return ok({ queued: r.queued, missing: r.missing, parts: r.preview ? smsParts(r.preview).parts : 0, app, since });
});
