import "server-only";
import { weeklySeries } from "@/lib/school";
import { ApiError } from "./http";
import { verifyAdminToken } from "./admin-session";
import { fullName, profilesOf } from "./school";
import { must, sb } from "./supabase";
import { pushTo } from "./push";

/* ------------------------------------------------------------ Base44 AI agents */

export type AgentNo = 1 | 2;
const convCache = new Map<AgentNo, string>();

function agentCfg(n: AgentNo) {
  const id = process.env[`BASE44_AGENT${n}_ID`]?.trim();
  const token = process.env[`BASE44_AGENT${n}_TOKEN`]?.trim();
  if (!id || !token) throw new ApiError(503, "ai_not_configured", `AI agent ${n} sozlanmagan (BASE44_AGENT${n}_ID / _TOKEN).`);
  return { base: `https://app.base44.com/api/agents/${id}`, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } };
}

const SYSTEM = "Sen Best o‘quv markazining AI yordamchisisan. O‘qituvchi topshirig‘ini to‘liq va aniq bajar. Faqat o‘zbek tilida (lotin yozuvida) yoz. Boshqa mavzular, avvalgi suhbatlar yoki shaxsiy rejalar haqida gapirma.";

/** Sends one task to a Base44 agent and returns its answer text. */
export async function askAgent(n: AgentNo, task: string, timeoutMs = 240_000, fileUrls: string[] = []): Promise<string> {
  const c = agentCfg(n);
  let cid = convCache.get(n);
  if (!cid) {
    const r = await fetch(`${c.base}/conversations`, { method: "POST", headers: c.headers, body: JSON.stringify({ metadata: { name: "Best" } }), signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new ApiError(502, "ai_unavailable", `AI agent ${n} javob bermadi (${r.status}).`);
    cid = ((await r.json()) as { id: string }).id;
    convCache.set(n, cid);
  }
  const r = await fetch(`${c.base}/conversations/${cid}/messages`, {
    method: "POST",
    headers: c.headers,
    body: JSON.stringify({ role: "user", content: `${SYSTEM}\n\n${task}`, ...(fileUrls.length ? { file_urls: fileUrls } : {}) }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) {
    if (r.status === 404) convCache.delete(n);
    throw new ApiError(502, "ai_unavailable", `AI agent ${n} xatolik qaytardi (${r.status}).`);
  }
  const m = (await r.json()) as { content?: unknown };
  const text = typeof m.content === "string" ? m.content.trim() : "";
  if (!text) throw new ApiError(502, "ai_empty", `AI agent ${n} bo‘sh javob qaytardi.`);
  return text;
}

/** Compact, name-light summary of a group's recent results for the agents. */
export async function groupContext(groupId: string): Promise<{ text: string; students: { id: string; name: string; line: string }[] }> {
  const g = must(await sb().from("school_groups").select("name, subject").eq("id", groupId).maybeSingle(), "group") as { name: string; subject: string | null } | null;
  const mem = (must(await sb().from("group_students").select("user_id").eq("group_id", groupId), "members") ?? []) as { user_id: string }[];
  const profiles = await profilesOf(mem.map((m) => m.user_id));
  const since = new Date(Date.now() - 70 * 864e5).toISOString().slice(0, 10);
  const rows = (must(await sb().from("weekly_results").select("student_id, week_start, score, max_score").eq("group_id", groupId).gte("week_start", since), "results") ?? []) as { student_id: string; week_start: string; score: number; max_score: number }[];
  const students = mem
    .map((m) => profiles.get(m.user_id))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => {
      const s = weeklySeries(rows.filter((r) => r.student_id === p.uid).map((r) => ({ weekStart: r.week_start, percent: (Number(r.score) / Number(r.max_score)) * 100 })));
      const name = `${p.firstName} ${(p.lastName || "").slice(0, 1)}.`.trim();
      return { id: p.uid, name, line: `${name}: ${s.length ? s.map((x) => `${x.label} ${x.percent}%`).join(", ") : "natija yo‘q"}` };
    });
  return { text: `Guruh: ${g?.name ?? ""}${g?.subject ? ` (${g.subject})` : ""}\nO‘quvchilarning haftalik test natijalari (oxirgi 10 hafta):\n${students.map((s) => s.line).join("\n") || "o‘quvchi yo‘q"}`, students };
}

/* ------------------------------------------------------------ progress monitor */

const BIG_CHANGE = 10;

/**
 * Watches weekly results; when a student's latest week moves by ≥10 points (up or down),
 * an AI-written note goes to the student's and the parent's app. No change → nothing is sent.
 */
export async function monitorProgress(opts: { students?: string[] } = {}): Promise<{ checked: number; sent: number }> {
  const since = new Date(Date.now() - 42 * 864e5).toISOString().slice(0, 10);
  let q = sb().from("weekly_results").select("student_id, week_start, score, max_score").gte("week_start", since).limit(20000);
  if (opts.students?.length) q = q.in("student_id", opts.students);
  const rows = (must(await q, "monitor results") ?? []) as { student_id: string; week_start: string; score: number; max_score: number }[];
  const by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.student_id, [...(by.get(r.student_id) ?? []), r]);
  const cands: { uid: string; ref: string; prev: number; last: number; change: number; week: string }[] = [];
  for (const [uid, rs] of by) {
    const s = weeklySeries(rs.map((r) => ({ weekStart: r.week_start, percent: (Number(r.score) / Number(r.max_score)) * 100 })));
    if (s.length < 2) continue;
    const last = s[s.length - 1];
    const prev = s[s.length - 2];
    const change = Math.round((last.percent - prev.percent) * 10) / 10;
    if (Math.abs(change) >= BIG_CHANGE) cands.push({ uid, ref: `progress:${last.weekStart}`, prev: prev.percent, last: last.percent, change, week: last.label });
  }
  if (!cands.length) return { checked: by.size, sent: 0 };
  const done = new Set(
    ((must(await sb().from("app_inbox").select("user_id, ref").in("ref", [...new Set(cands.map((c) => c.ref))]).in("user_id", cands.map((c) => c.uid)), "inbox refs") ?? []) as { user_id: string; ref: string }[]).map((r) => `${r.user_id}|${r.ref}`),
  );
  const todo = cands.filter((c) => !done.has(`${c.uid}|${c.ref}`)).slice(0, 40);
  if (!todo.length) return { checked: by.size, sent: 0 };
  const profiles = await profilesOf(todo.map((c) => c.uid));
  const texts = new Map<number, string>();
  try {
    const list = todo.map((c, i) => `${i + 1}. ${profiles.get(c.uid)?.firstName ?? "O‘quvchi"}: ${c.prev}% → ${c.last}% (${c.change > 0 ? "+" : ""}${c.change})`).join("\n");
    const ans = await askAgent(2, `Quyidagi o‘quvchilarning haftalik test natijasi keskin o‘zgardi. Har biri uchun o‘quvchining o‘ziga qaratilgan 2 gaplik iliq xabar yoz: o‘sgan bo‘lsa — maqtov va davom ettirish, tushgan bo‘lsa — dalda va aniq bitta maslahat. Javobni FAQAT shu formatda ber, har qator: "raqam|xabar".\n${list}`, 90_000);
    for (const line of ans.split("\n")) {
      const m = line.match(/^\s*(\d+)\s*[|.)-]\s*(.+)$/);
      if (m) texts.set(Number(m[1]) - 1, m[2].replace(/^\|/, "").trim().slice(0, 600));
    }
  } catch {
    // AI unavailable: fall back to a template below.
  }
  const out = todo.map((c, i) => {
    const up = c.change > 0;
    const name = profiles.get(c.uid)?.firstName ?? "";
    return {
      user_id: c.uid,
      kind: up ? "progress_up" : "progress_down",
      ref: c.ref,
      title: up ? `📈 ${name}, natijangiz +${c.change} ballga oshdi!` : `📉 ${name}, natija ${Math.abs(c.change)} ballga tushdi`,
      body: `${c.week}: ${c.prev}% → ${c.last}%.\n\n${texts.get(i) ?? (up ? "Ajoyib! Shu sur’atda davom eting — A+ sertifikat yaqin." : "Tushkunlikka tushmang: xatolaringizni ko‘rib chiqing va o‘qituvchingiz bilan bog‘laning. Keyingi hafta albatta yaxshiroq bo‘ladi.")}`,
    };
  });
  const sentRows = (must(await sb().from("app_inbox").insert(out).select("id, user_id, title, body"), "inbox insert") ?? []) as { id: string; user_id: string; title: string; body: string }[];
  await Promise.all(sentRows.map((r) => pushTo([r.user_id], { type: "inbox", id: r.id, title: r.title, body: r.body.slice(0, 300) })));
  return { checked: by.size, sent: out.length };
}

/* ------------------------------------------------------------ tests, inbox, presence */

export interface TestOut {
  id: string;
  groupId: string;
  groupName: string;
  title: string;
  startsAt: string;
}

/** Upcoming weekly tests (and ones that started in the last 3 hours) of a student's groups, plus their inbox. */
export async function liveFor(uid: string, groupIds: { id: string; name: string }[]) {
  const names = new Map(groupIds.map((g) => [g.id, g.name]));
  const [tests, inbox, lessons] = await Promise.all([
    groupIds.length
      ? sb().from("group_tests").select("id, group_id, title, starts_at").in("group_id", groupIds.map((g) => g.id)).gte("starts_at", new Date(Date.now() - 3 * 3600e3).toISOString()).order("starts_at").limit(10)
      : Promise.resolve({ data: [], error: null }),
    sb().from("app_inbox").select("id, kind, title, body, created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(30),
    groupIds.length
      ? sb().from("group_schedule").select("id, group_id, title, weekdays, at_time").in("group_id", groupIds.map((g) => g.id)).order("at_time").limit(40)
      : Promise.resolve({ data: [], error: null }),
  ]);
  return {
    tests: ((must(tests, "tests") ?? []) as { id: string; group_id: string; title: string; starts_at: string }[]).map((t) => ({ id: t.id, groupId: t.group_id, groupName: names.get(t.group_id) ?? "", title: t.title, startsAt: t.starts_at })),
    // Weekly lessons in Tashkent time (HH:MM); apps schedule the 1-hour and start reminders.
    lessons: ((lessons.error ? [] : (lessons.data ?? [])) as { id: string; group_id: string; title: string; weekdays: number[]; at_time: string }[]).map((l) => ({ id: l.id, groupId: l.group_id, groupName: names.get(l.group_id) ?? "", title: l.title, weekdays: l.weekdays, time: l.at_time.slice(0, 5) })),
    inbox: ((must(inbox, "inbox") ?? []) as { id: string; kind: string; title: string; body: string; created_at: string }[]).map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, createdAt: n.created_at })),
  };
}

export async function recordPresence(p: { uid: string; app: "student" | "parent" | "teacher"; platform?: string | null; version?: string | null; consent?: boolean; lat?: number | null; lng?: number | null; accuracy?: number | null }) {
  const cur = must(await sb().from("app_presence").select("opens").eq("user_id", p.uid).eq("app", p.app).maybeSingle(), "presence") as { opens: number } | null;
  const now = new Date().toISOString();
  const loc = p.app === "student" && p.consent && typeof p.lat === "number" && typeof p.lng === "number";
  must(
    await sb()
      .from("app_presence")
      .upsert({
        user_id: p.uid,
        app: p.app,
        platform: p.platform ?? null,
        version: p.version ?? null,
        opens: (cur?.opens ?? 0) + 1,
        last_seen_at: now,
        location_consent: p.app === "student" ? !!p.consent : false,
        // Consent withdrawn → the stored location is wiped.
        ...(loc ? { lat: p.lat, lng: p.lng, accuracy_m: p.accuracy ?? null, located_at: now } : p.consent ? {} : { lat: null, lng: null, accuracy_m: null, located_at: null }),
      }),
    "presence upsert",
  );
}

export interface TrackRow {
  id: string;
  name: string;
  candidateId: string;
  apps: { app: string; lastSeenAt: string; opens: number; platform: string | null; version: string | null }[];
  location: { lat: number; lng: number; accuracyM: number | null; at: string } | null;
}

/** Tracker rows for a set of users: when they last opened which app, and location only if they allowed it. */
export async function trackerFor(ids: string[]): Promise<TrackRow[]> {
  if (!ids.length) return [];
  const [profiles, pres] = await Promise.all([profilesOf(ids), sb().from("app_presence").select("*").in("user_id", ids)]);
  const rows = (must(pres, "presence") ?? []) as { user_id: string; app: string; last_seen_at: string; opens: number; platform: string | null; version: string | null; location_consent: boolean; lat: number | null; lng: number | null; accuracy_m: number | null; located_at: string | null }[];
  return ids
    .map((id) => {
      const p = profiles.get(id);
      const mine = rows.filter((r) => r.user_id === id);
      const st = mine.find((r) => r.app === "student" && r.location_consent && r.lat !== null && r.lng !== null);
      return {
        id,
        name: p ? fullName(p) : "—",
        candidateId: p?.candidateId ?? "",
        apps: mine.map((r) => ({ app: r.app, lastSeenAt: r.last_seen_at, opens: r.opens, platform: r.platform, version: r.version })).sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt)),
        location: st ? { lat: st.lat!, lng: st.lng!, accuracyM: st.accuracy_m, at: st.located_at ?? st.last_seen_at } : null,
      };
    })
    .sort((a, b) => (b.apps[0]?.lastSeenAt ?? "").localeCompare(a.apps[0]?.lastSeenAt ?? ""));
}

/** Admin app: bearer token issued after the admin code (same signed token as the web admin session). */
export function requireAdminBearer(req: Request): void {
  const h = req.headers.get("authorization") ?? "";
  if (!h.startsWith("Bearer ") || !verifyAdminToken(h.slice(7))) throw new ApiError(401, "unauthenticated", "Admin sessiyasi tugagan. Qayta kiring.");
}
