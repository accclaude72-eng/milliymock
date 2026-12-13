import "server-only";
import { randomBytes } from "node:crypto";
import { createStudent, resetStudent } from "@/lib/server/accounts";
import { ApiError } from "@/lib/server/http";
import { audit, rateLimit } from "@/lib/server/repo";
import { fullName, profilesOf } from "@/lib/server/school";
import { createAssistant, listAssistants, PERMS, type Staff, updateAssistant } from "@/lib/server/staff";
import { must, sb } from "@/lib/server/supabase";

/*
 * "Ustoz kabineti" cloud: what the original USTOZ program shared through Firebase, now on our server.
 * The teacher's own data stays in teacher_kabinet (one document); here live only the pieces another
 * person sees: results published to a student (natija), wrong questions with solutions (savol), the
 * student's "re-solved" marks (mashq), chat, and the link between the program's student and the
 * platform account. A student or parent only ever gets rows linked to them.
 */

export const TEACHER_COLS = ["natija", "savol", "chat"] as const;
export const READ_COLS = ["natija", "savol", "mashq", "chat"] as const;
type Col = "natija" | "savol" | "mashq" | "chat" | "link";
const MAX_DOC = 600_000;
const sidOk = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(s);
const newId = () => Date.now().toString(36) + randomBytes(4).toString("hex");

interface Row {
  doc_id: string;
  data: Record<string, unknown>;
  updated_at: string;
  student_id?: string | null;
  teacher_id?: string;
}

async function linkOf(teacherId: string, sid: string): Promise<string | null> {
  const r = must(await sb().from("kabinet_cloud").select("student_id").eq("teacher_id", teacherId).eq("col", "link").eq("doc_id", sid).maybeSingle(), "link") as { student_id: string | null } | null;
  return r?.student_id ?? null;
}

/* ================================================================ teacher side */

export function me(s: Staff) {
  return {
    subject: s.teacher.subject,
    role: s.assistant ? "yordamchi" : "oqituvchi",
    uid: s.teacher.user_id,
    name: s.assistant ? s.name : `${s.teacher.first_name} ${s.teacher.last_name}`.trim(),
    bossName: `${s.teacher.first_name} ${s.teacher.last_name}`.trim(),
    login: s.assistant?.login ?? s.teacher.login,
  };
}

/** A collection, or only what changed after `since` (the `at` of the previous answer). */
export async function listDocs(s: Staff, col: Col, since: string | null) {
  let q = sb().from("kabinet_cloud").select("doc_id, data, updated_at").eq("teacher_id", s.teacher.user_id).eq("col", col);
  if (since) q = q.gt("updated_at", since);
  else if (col === "chat") q = q.gte("updated_at", new Date(Date.now() - 120 * 864e5).toISOString());
  const rows = (must(await q.order("updated_at", { ascending: false }).limit(5000), "kabinet list") ?? []) as Row[];
  const at = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), since ?? "");
  return { docs: rows.map((r) => ({ id: r.doc_id, data: r.data })), at };
}

export async function putDoc(s: Staff, col: Col, id: string, data: Record<string, unknown>) {
  if (!(TEACHER_COLS as readonly string[]).includes(col)) throw new ApiError(403, "forbidden", "Bu ma’lumotni faqat o‘quvchi yozadi.");
  if (JSON.stringify(data).length > MAX_DOC) throw new ApiError(413, "too_large", "Hujjat juda katta.");
  const sid = data.sid;
  const student = sidOk(sid) && !(col === "chat" && data.k === "g") ? await linkOf(s.teacher.user_id, sid) : null;
  must(
    await sb().from("kabinet_cloud").upsert({ teacher_id: s.teacher.user_id, col, doc_id: id, student_id: student, data, updated_at: new Date().toISOString() }),
    "kabinet put",
  );
}

export async function deleteDoc(s: Staff, col: Col, id: string) {
  if (!(TEACHER_COLS as readonly string[]).includes(col)) throw new ApiError(403, "forbidden", "Bu ma’lumotni o‘chira olmaysiz.");
  if (s.assistant && col !== "chat") throw new ApiError(403, "forbidden", "Yordamchi o‘chira olmaydi.");
  must(await sb().from("kabinet_cloud").delete().eq("teacher_id", s.teacher.user_id).eq("col", col).eq("doc_id", id), "kabinet delete");
}

const splitName = (name: string) => {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return { firstName: (p[0] ?? "O‘quvchi").slice(0, 60), lastName: "-" };
  // The program writes "Familiya Ism …".
  return { firstName: p.slice(1).join(" ").slice(0, 60), lastName: p[0].slice(0, 60) };
};

/**
 * Accounts the program asks for. A student gets a real platform account (login + short password, shown
 * once) linked to the program's student; asking again gives a new password for the same account.
 * An assistant ("yordamchi") becomes a platform assistant of this teacher.
 */
export async function createAccount(s: Staff, kind: "oquvchi" | "yordamchi", sid: string | undefined, name: string) {
  if (!(await rateLimit(`kabinet-acc:${s.teacher.user_id}`, 200, 864e5))) throw new ApiError(429, "rate_limited", "Bugungi limit tugadi.");
  if (kind === "yordamchi") {
    if (s.assistant) throw new ApiError(403, "forbidden", "Yordamchini faqat o‘qituvchi qo‘shadi.");
    const n = splitName(name);
    const a = await createAssistant(s.teacher, n.firstName, n.lastName, [...PERMS]);
    return { uid: a.userId, login: a.login, password: a.password };
  }
  if (!sidOk(sid)) throw new ApiError(400, "invalid_input", "O‘quvchi topilmadi.");
  const linked = await linkOf(s.teacher.user_id, sid);
  if (linked) {
    const r = await resetStudent(linked, s.actor).catch(() => null);
    if (r) return { uid: linked, login: r.login, password: r.password };
  }
  const n = splitName(name);
  const acc = await createStudent(n.firstName, n.lastName, [], s.actor);
  must(await sb().from("kabinet_cloud").upsert({ teacher_id: s.teacher.user_id, col: "link", doc_id: sid, student_id: acc.userId, data: { name: name.slice(0, 120) }, updated_at: new Date().toISOString() }), "link");
  // Results and questions published before the account existed now reach the student.
  for (const col of ["natija", "savol", "mashq"] as const)
    must(await sb().from("kabinet_cloud").update({ student_id: acc.userId }).eq("teacher_id", s.teacher.user_id).eq("col", col).filter("data->>sid", "eq", sid), "backfill");
  must(await sb().from("kabinet_cloud").update({ student_id: acc.userId }).eq("teacher_id", s.teacher.user_id).eq("col", "chat").filter("data->>sid", "eq", sid).neq("data->>k", "g"), "backfill chat");
  await audit("kabinet.student_login", `users/${acc.userId}`, { sid }, s.actor);
  return { uid: acc.userId, login: acc.login, password: acc.password };
}

export async function listUsers(s: Staff, role: string, fan: string | null) {
  if (role !== "yordamchi") return [];
  return (await listAssistants(s.teacher.user_id)).filter((a) => a.active).map((a) => ({ uid: a.userId, name: `${a.firstName} ${a.lastName}`.trim(), email: a.login, fan: fan ?? "", role: "yordamchi" }));
}

export async function removeUser(s: Staff, uid: string) {
  if (s.assistant) throw new ApiError(403, "forbidden", "Faqat o‘qituvchi.");
  return updateAssistant(s.teacher, uid, { active: false });
}

/* ================================================================ student / parent side */

interface Link {
  teacher_id: string;
  doc_id: string;
}

type Blob = { students?: Record<string, Record<string, unknown>>; groups?: Record<string, Record<string, unknown>>; fanlar?: Record<string, Record<string, unknown>> };

async function blobFor(teacherId: string, sid: string): Promise<{ student: Record<string, unknown> | null; groups: Blob["groups"]; fanlar: Blob["fanlar"] }> {
  const r = must(
    await sb().from("teacher_kabinet").select(`student:data->students->${sid}, groups:data->groups, fanlar:data->fanlar`).eq("teacher_id", teacherId).maybeSingle(),
    "kabinet blob",
  ) as { student: Record<string, unknown> | null; groups: Blob["groups"] | null; fanlar: Blob["fanlar"] | null } | null;
  return { student: r?.student ?? null, groups: r?.groups ?? {}, fanlar: r?.fanlar ?? {} };
}

/** The student's group per subject in the program (gf.{fan}.gid, or the old single gid). */
function groupsOfStudent(st: Record<string, unknown> | null): { gid: string; fan: string }[] {
  if (!st) return [];
  const gf = (st.gf ?? {}) as Record<string, { gid?: string; active?: boolean }>;
  const out = Object.entries(gf).filter(([, v]) => v?.gid && v.active !== false).map(([fan, v]) => ({ gid: v.gid!, fan }));
  if (!out.length && typeof st.gid === "string" && st.gid) out.push({ gid: st.gid, fan: "kimyo" });
  return out;
}

const pick = (o: Record<string, unknown> | undefined, keys: string[]) => Object.fromEntries(keys.filter((k) => o && k in o).map((k) => [k, o![k]]));

async function linksOf(studentId: string): Promise<Link[]> {
  return (must(await sb().from("kabinet_cloud").select("teacher_id, doc_id").eq("col", "link").eq("student_id", studentId), "links") ?? []) as Link[];
}

/** Everything the student's (or parent's) cabinet shows from every teacher's program. */
export async function cabinetOf(studentId: string, who: "s" | "p") {
  const links = await linksOf(studentId);
  if (!links.length) return { teachers: [] };
  const tIds = [...new Set(links.map((l) => l.teacher_id))];
  const tRows = (must(await sb().from("teachers").select("user_id, first_name, last_name").in("user_id", tIds), "teachers") ?? []) as { user_id: string; first_name: string; last_name: string }[];
  const tName = new Map(tRows.map((t) => [t.user_id, `${t.first_name} ${t.last_name}`.trim()]));
  const teachers = [];
  for (const l of links) {
    const b = await blobFor(l.teacher_id, l.doc_id);
    const gs = groupsOfStudent(b.student);
    const mine = (must(await sb().from("kabinet_cloud").select("col, doc_id, data, updated_at").eq("teacher_id", l.teacher_id).eq("student_id", studentId).in("col", ["natija", "savol", "mashq", "chat"]), "my docs") ?? []) as (Row & { col: Col })[];
    const groupChat = gs.length
      ? ((must(
          await sb().from("kabinet_cloud").select("doc_id, data, updated_at").eq("teacher_id", l.teacher_id).eq("col", "chat").filter("data->>k", "eq", "g").in("data->>g", gs.map((g) => g.gid)).gte("updated_at", new Date(Date.now() - 120 * 864e5).toISOString()).order("updated_at", { ascending: false }).limit(300),
          "group chat",
        ) ?? []) as Row[])
      : [];
    const by = (c: Col) => mine.filter((r) => r.col === c).map((r) => ({ id: r.doc_id, ...r.data }));
    const chat = [...by("chat").filter((m) => (m as { who?: string }).who === who || (!("who" in m) && who === "s")), ...groupChat.map((r) => ({ id: r.doc_id, ...r.data }))]
      .map((m) => {
        const x = m as Record<string, unknown>;
        return { id: x.id, k: x.k, g: x.g, t: x.del ? "" : x.t, img: x.del ? "" : x.img, del: !!x.del, at: x.at, nm: x.nm, mine: x.sid === l.doc_id && (x.role === "oquvchi" || x.role === "otaona"), staff: x.role !== "oquvchi" && x.role !== "otaona" };
      })
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    teachers.push({
      teacherId: l.teacher_id,
      teacher: tName.get(l.teacher_id) ?? "Ustoz",
      sid: l.doc_id,
      name: (b.student?.name as string) ?? "",
      fans: Object.fromEntries(Object.entries(b.fanlar ?? {}).filter(([id]) => id !== "_markaz").map(([id, f]) => [id, pick(f, ["name", "teacher", "aloqa", "imtihon"])])),
      groups: gs.map(({ gid, fan }) => {
        const G = (b.groups ?? {})[gid] ?? {};
        const elon = Array.isArray(G.elon) ? (G.elon as unknown[]).slice(-10) : [];
        return { gid, fan, name: (G.name as string) ?? "", elon, closed: !!G.yopiq, muted: Array.isArray(G.mute) && (G.mute as string[]).includes(l.doc_id) };
      }),
      natija: by("natija"),
      savol: by("savol"),
      mashq: by("mashq"),
      chat,
    });
  }
  return { teachers };
}

async function ownLink(studentId: string, teacherId: string, sid: string) {
  if (!sidOk(sid) || (await linkOf(teacherId, sid)) !== studentId) throw new ApiError(404, "not_found", "Ustoz kabineti topilmadi.");
  return blobFor(teacherId, sid);
}

export interface ChatIn {
  teacherId: string;
  sid: string;
  k: "d" | "g";
  g?: string;
  text: string;
  img?: string;
}

export async function sendChat(studentId: string, who: "s" | "p", b: ChatIn) {
  if (!(await rateLimit(`kabinet-chat:${studentId}:${who}`, 30, 10 * 60_000))) throw new ApiError(429, "rate_limited", "Juda ko‘p xabar. Birozdan so‘ng yozing.");
  const blob = await ownLink(studentId, b.teacherId, b.sid);
  const gs = groupsOfStudent(blob.student);
  let fan = gs[0]?.fan ?? "kimyo";
  let g = gs[0]?.gid ?? "";
  if (b.k === "g") {
    if (who === "p") throw new ApiError(403, "forbidden", "Ota-ona guruh suhbatiga yozmaydi.");
    const x = gs.find((y) => y.gid === b.g);
    if (!x) throw new ApiError(403, "forbidden", "Bu guruh sizniki emas.");
    const G = (blob.groups ?? {})[x.gid] ?? {};
    if (G.yopiq) throw new ApiError(403, "closed", "Guruh suhbati yopiq — faqat ustoz yozadi.");
    if (Array.isArray(G.mute) && (G.mute as string[]).includes(b.sid)) throw new ApiError(403, "muted", "Ustoz sizga guruhda yozishni cheklagan.");
    fan = x.fan;
    g = x.gid;
  }
  if (b.img && (!/^data:image\/(jpeg|png|webp);base64,/.test(b.img) || b.img.length > 700_000)) throw new ApiError(400, "bad_image", "Rasm juda katta yoki noto‘g‘ri.");
  const name = String(blob.student?.name ?? "O‘quvchi");
  const G = (blob.groups ?? {})[g] ?? {};
  const data: Record<string, unknown> = { t: b.text.slice(0, 2000), at: new Date().toISOString(), fan, g, k: b.k, nm: who === "p" ? `${name} (ota-onasi)` : name, role: who === "p" ? "otaona" : "oquvchi", sid: b.sid };
  if (b.k === "d") data.who = who;
  if (typeof G.own === "string") data.own = G.own;
  if (b.img) data.img = b.img;
  must(await sb().from("kabinet_cloud").insert({ teacher_id: b.teacherId, col: "chat", doc_id: newId(), student_id: b.k === "d" ? studentId : null, data }), "chat send");
  return { ok: true };
}

/** The student ticks "re-solved" on a wrong question; the teacher sees the count in results. */
export async function markSolved(studentId: string, b: { teacherId: string; sid: string; fan: string; key: string; n: number; done: boolean }) {
  await ownLink(studentId, b.teacherId, b.sid);
  if (!/^[a-z0-9_-]{1,40}$/i.test(b.fan) || !/^[A-Z][A-Za-z0-9_.-]{0,60}$/.test(b.key)) throw new ApiError(400, "invalid_input", "Noto‘g‘ri so‘rov.");
  const id = `${b.sid}__${b.fan}`;
  const cur = must(await sb().from("kabinet_cloud").select("data").eq("teacher_id", b.teacherId).eq("col", "mashq").eq("doc_id", id).maybeSingle(), "mashq") as { data: { done?: Record<string, number[]> } } | null;
  const done = { ...(cur?.data.done ?? {}) };
  const set = new Set(done[b.key] ?? []);
  if (b.done) set.add(b.n);
  else set.delete(b.n);
  done[b.key] = [...set].sort((x, y) => x - y);
  must(
    await sb().from("kabinet_cloud").upsert({ teacher_id: b.teacherId, col: "mashq", doc_id: id, student_id: studentId, data: { sid: b.sid, fan: b.fan, done, at: new Date().toISOString() }, updated_at: new Date().toISOString() }),
    "mashq save",
  );
  return { ok: true };
}

/** Name used in the parent's cabinet header. */
export async function childName(studentId: string) {
  const p = (await profilesOf([studentId])).get(studentId);
  return p ? fullName(p) : "";
}
