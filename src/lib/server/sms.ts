import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { contactsOf } from "@/lib/server/accounts";
import { ApiError } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { profilesOf } from "@/lib/server/school";
import { must, sb } from "@/lib/server/supabase";
import { SMS_DEFAULTS, SMS_KEYS, type SmsKey, renderSms, smsParts } from "@/lib/sms";

/**
 * SMS from the centre's own Android phone ("BA SMS" app). The server only queues messages;
 * the phone pulls them every few seconds, sends them from its SIM card and reports back.
 */
export const CENTRE = () => process.env.SMS_CENTRE_NAME?.trim() || "Best o'quv markazi";
const DAILY_LIMIT = 2000;

export async function templates(): Promise<Record<SmsKey, string>> {
  const rows = (must(await sb().from("sms_templates").select("key, body"), "templates") ?? []) as { key: SmsKey; body: string }[];
  const out = { ...SMS_DEFAULTS };
  for (const r of rows) if ((SMS_KEYS as readonly string[]).includes(r.key)) out[r.key] = r.body;
  return out;
}

export async function saveTemplate(key: SmsKey, body: string) {
  must(await sb().from("sms_templates").upsert({ key, body, updated_at: new Date().toISOString() }), "template save");
  await audit("sms.template", `sms/${key}`, { len: body.length });
}

export interface SmsItem {
  phone: string;
  body: string;
  kind: SmsKey;
  studentId?: string | null;
}

export async function enqueue(items: SmsItem[], actor: string): Promise<number> {
  const list = items.filter((i) => i.phone && i.body.trim());
  if (!list.length) return 0;
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await sb().from("sms_outbox").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) + list.length > DAILY_LIMIT) throw new ApiError(429, "sms_limit", `Bir kunlik SMS chegarasi (${DAILY_LIMIT}) tugadi.`);
  must(await sb().from("sms_outbox").insert(list.map((i) => ({ phone: i.phone, body: i.body.slice(0, 640), kind: i.kind, student_id: i.studentId ?? null, created_by: actor }))), "sms enqueue");
  return list.length;
}

/**
 * One SMS per student to their parent's number, from a template.
 * `vars(id)` returns the per-student values; {ism}, {familiya} and {markaz} are filled here.
 */
export async function smsParents(studentIds: string[], kind: SmsKey, vars: (id: string) => Record<string, string | number | null>, actor: string, template?: string) {
  const [contacts, profiles, tpl] = await Promise.all([contactsOf(studentIds), profilesOf(studentIds), template ? Promise.resolve(null) : templates()]);
  const body = template ?? tpl![kind];
  const items: SmsItem[] = [];
  const missing: string[] = [];
  for (const id of studentIds) {
    const phone = contacts.get(id)?.parentPhone;
    const p = profiles.get(id);
    if (!phone) {
      missing.push(p ? `${p.firstName} ${p.lastName}`.trim() : id);
      continue;
    }
    items.push({ phone, kind, studentId: id, body: renderSms(body, { ism: p?.firstName ?? "", familiya: p?.lastName ?? "", markaz: CENTRE(), ...vars(id) }) });
  }
  const queued = await enqueue(items, actor);
  return { queued, missing, preview: items[0]?.body ?? null, parts: items[0] ? smsParts(items[0].body).parts : 0 };
}

/* ------------------------------------------------------------- gateway phone */

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function registerDevice(name: string) {
  const token = `g1.${randomBytes(24).toString("base64url")}`;
  const d = must(await sb().from("sms_devices").insert({ name, token_hash: hash(token) }).select("id").single(), "device") as { id: string };
  await audit("sms.device_register", `sms/devices/${d.id}`, { name });
  return { deviceId: d.id, token };
}

export async function requireDevice(req: Request): Promise<{ id: string; name: string }> {
  const h = req.headers.get("authorization") ?? "";
  if (!h.startsWith("Bearer g1.")) throw new ApiError(401, "unauthenticated", "Qurilma ulanmagan.");
  const d = must(await sb().from("sms_devices").select("id, name, active").eq("token_hash", hash(h.slice(7))).maybeSingle(), "device") as { id: string; name: string; active: boolean } | null;
  if (!d) throw new ApiError(401, "unauthenticated", "Qurilma topilmadi. Qayta ulang.");
  if (!d.active) throw new ApiError(403, "disabled", "Bu qurilma CEO panelida o‘chirilgan.");
  return d;
}

/** Hands the phone up to `n` queued SMS (and re-hands ones stuck in "sending" for 10+ minutes). */
export async function pull(device: { id: string }, n = 10) {
  const now = new Date().toISOString();
  const stale = new Date(Date.now() - 10 * 60_000).toISOString();
  await sb().from("sms_devices").update({ last_seen_at: now }).eq("id", device.id);
  const rows = (must(
    await sb().from("sms_outbox").select("id, phone, body, attempts").or(`status.eq.queued,and(status.eq.sending,taken_at.lt."${stale}")`).lt("attempts", 3).order("created_at").limit(n),
    "outbox",
  ) ?? []) as { id: string; phone: string; body: string; attempts: number }[];
  const taken: typeof rows = [];
  for (const r of rows) {
    const c = (must(await sb().from("sms_outbox").update({ status: "sending", device_id: device.id, taken_at: now, attempts: r.attempts + 1 }).eq("id", r.id).eq("attempts", r.attempts).select("id"), "take") ?? []) as unknown[];
    if (c.length) taken.push(r);
  }
  // Give up on messages that failed three times.
  await sb().from("sms_outbox").update({ status: "failed", error: "3 marta yuborilmadi" }).eq("status", "sending").lt("taken_at", stale).gte("attempts", 3);
  return taken.map((r) => ({ id: r.id, phone: r.phone, body: r.body }));
}

export async function report(device: { id: string }, results: { id: string; ok: boolean; error?: string }[]) {
  const now = new Date().toISOString();
  let sent = 0;
  for (const r of results) {
    const upd = r.ok ? { status: "sent", sent_at: now, error: null } : { status: "queued", error: (r.error ?? "xato").slice(0, 300) };
    const c = (must(await sb().from("sms_outbox").update(upd).eq("id", r.id).eq("device_id", device.id).eq("status", "sending").select("id"), "report") ?? []) as unknown[];
    if (r.ok && c.length) sent++;
  }
  if (sent) {
    const d = must(await sb().from("sms_devices").select("sent_total").eq("id", device.id).single(), "dev") as { sent_total: number };
    await sb().from("sms_devices").update({ sent_total: d.sent_total + sent, last_seen_at: now }).eq("id", device.id);
  }
  return { sent };
}

/* ------------------------------------------------------------- CEO overview */

export async function smsOverview() {
  const since = new Date(Date.now() - 864e5).toISOString();
  const [tpl, devices, recent, day] = await Promise.all([
    templates(),
    sb().from("sms_devices").select("id, name, active, last_seen_at, sent_total, created_at").order("created_at"),
    sb().from("sms_outbox").select("id, phone, body, kind, status, error, created_by, created_at, sent_at").order("created_at", { ascending: false }).limit(200),
    sb().from("sms_outbox").select("status").gte("created_at", since).limit(5000),
  ]);
  const counts = { queued: 0, sending: 0, sent: 0, failed: 0 } as Record<string, number>;
  for (const r of (must(day, "day") ?? []) as { status: string }[]) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return {
    centre: CENTRE(),
    templates: tpl,
    devices: ((must(devices, "devices") ?? []) as { id: string; name: string; active: boolean; last_seen_at: string | null; sent_total: number; created_at: string }[]).map((d) => ({
      id: d.id,
      name: d.name,
      active: d.active,
      lastSeenAt: d.last_seen_at,
      online: !!d.last_seen_at && Date.now() - Date.parse(d.last_seen_at) < 2 * 60_000,
      sentTotal: d.sent_total,
    })),
    outbox: ((must(recent, "recent") ?? []) as { id: string; phone: string; body: string; kind: string; status: string; error: string | null; created_by: string; created_at: string; sent_at: string | null }[]).map((r) => ({
      id: r.id,
      phone: r.phone.replace(/(\+\d{5})\d{4}(\d{3})/, "$1****$2"),
      body: r.body,
      kind: r.kind,
      status: r.status,
      error: r.error,
      by: r.created_by,
      createdAt: r.created_at,
      sentAt: r.sent_at,
    })),
    today: counts,
  };
}
