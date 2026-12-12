import "server-only";
import { randomBytes } from "node:crypto";
import { ApiError } from "@/lib/server/http";
import { pushTo } from "@/lib/server/push";
import { audit } from "@/lib/server/repo";
import { fullName, profilesOf } from "@/lib/server/school";
import { askAgent } from "@/lib/server/school-live";
import { smsParents } from "@/lib/server/sms";
import { type Staff, staffGroup } from "@/lib/server/staff";
import { readUrl } from "@/lib/server/storage";
import { must, sb } from "@/lib/server/supabase";
import { gradeSheet, parseAiSheet, sheetPrompt } from "@/lib/sheet-check";

/**
 * AI-checked tests: staff enter the topic, the number of variants and one answer key per variant,
 * then photograph each student's sheet. The AI reads the variant number and the marked answers;
 * the server grades against the key (the key is never sent to the AI or to any app).
 */
export const SHEET_BUCKET = "sheets";

interface TestRow {
  id: string;
  group_id: string;
  topic_id: string | null;
  title: string;
  variants: number;
  keys: string[][];
  created_by: string;
  created_at: string;
}
interface SheetRow {
  id: string;
  test_id: string;
  student_id: string;
  image_path: string;
  status: "pending" | "checking" | "done" | "error";
  variant: number | null;
  answers: { q: number; given: string; right: string; ok: boolean }[] | null;
  correct: number | null;
  total: number | null;
  error: string | null;
  created_at: string;
  checked_at: string | null;
}

const members = async (groupId: string) => ((must(await sb().from("group_students").select("user_id").eq("group_id", groupId), "members") ?? []) as { user_id: string }[]).map((m) => m.user_id);
const pctOf = (c: number | null, t: number | null) => (c !== null && t ? Math.round((c / t) * 1000) / 10 : null);

/* ================================================================ topics */

export async function topicsWithMastery(s: Staff, groupId: string) {
  await staffGroup(s, groupId);
  const [topics, tests, ids] = await Promise.all([
    sb().from("group_topics").select("id, title, planned_on, created_at").eq("group_id", groupId).order("planned_on", { ascending: true, nullsFirst: false }),
    sb().from("graded_tests").select("id, topic_id, layout, released_at").eq("group_id", groupId),
    members(groupId),
  ]);
  // Answer-sheet tests count only after the teacher released them.
  const tRows = ((must(tests, "tests") ?? []) as { id: string; topic_id: string | null; layout: unknown; released_at: string | null }[]).filter((t) => !t.layout || t.released_at);
  const sheets = tRows.length ? ((must(await sb().from("graded_sheets").select("test_id, student_id, correct, total").in("test_id", tRows.map((t) => t.id)).eq("status", "done"), "sheets") ?? []) as { test_id: string; student_id: string; correct: number; total: number }[]) : [];
  const profiles = await profilesOf(ids);
  const topicOf = new Map(tRows.map((t) => [t.id, t.topic_id]));
  return ((must(topics, "topics") ?? []) as { id: string; title: string; planned_on: string | null; created_at: string }[]).map((tp) => {
    const mine = sheets.filter((x) => topicOf.get(x.test_id) === tp.id);
    const per = ids.map((id) => {
      const xs = mine.filter((x) => x.student_id === id);
      const c = xs.reduce((a, x) => a + x.correct, 0);
      const t = xs.reduce((a, x) => a + x.total, 0);
      const p = profiles.get(id);
      return { studentId: id, name: p ? fullName(p) : "O‘quvchi", percent: t ? pctOf(c, t) : null };
    });
    const scored = per.filter((x) => x.percent !== null) as { studentId: string; name: string; percent: number }[];
    return {
      id: tp.id,
      title: tp.title,
      plannedOn: tp.planned_on,
      tests: tRows.filter((t) => t.topic_id === tp.id).length,
      mastery: scored.length ? Math.round((scored.reduce((a, x) => a + x.percent, 0) / scored.length) * 10) / 10 : null,
      checked: scored.length,
      students: per.sort((a, b) => (a.percent ?? -1) - (b.percent ?? -1)),
    };
  });
}

export async function createTopic(s: Staff, groupId: string, title: string, plannedOn: string | null) {
  await staffGroup(s, groupId);
  const r = must(await sb().from("group_topics").insert({ group_id: groupId, title, planned_on: plannedOn, created_by: s.actor }).select("id").single(), "topic") as { id: string };
  await audit("topic.create", `groups/${groupId}`, { title }, s.actor);
  return r;
}

export async function deleteTopic(s: Staff, id: string) {
  const t = must(await sb().from("group_topics").select("id, group_id, title").eq("id", id).maybeSingle(), "topic") as { id: string; group_id: string; title: string } | null;
  if (!t) throw new ApiError(404, "not_found", "Mavzu topilmadi.");
  await staffGroup(s, t.group_id);
  must(await sb().from("group_topics").delete().eq("id", id), "topic delete");
  await audit("topic.delete", `groups/${t.group_id}`, { title: t.title }, s.actor);
  return { ok: true };
}

/** SMS to every parent: how well their child mastered this topic. */
export async function smsMastery(s: Staff, topicId: string, note: string) {
  const t = must(await sb().from("group_topics").select("id, group_id, title").eq("id", topicId).maybeSingle(), "topic") as { id: string; group_id: string; title: string } | null;
  if (!t) throw new ApiError(404, "not_found", "Mavzu topilmadi.");
  const g = await staffGroup(s, t.group_id);
  const all = await topicsWithMastery(s, t.group_id);
  const row = all.find((x) => x.id === topicId)!;
  const scored = row.students.filter((x) => x.percent !== null);
  if (!scored.length) throw new ApiError(400, "no_scores", "Bu mavzu bo‘yicha hali tekshirilgan test yo‘q.");
  const by = new Map(scored.map((x) => [x.studentId, x.percent]));
  const r = await smsParents(scored.map((x) => x.studentId), "mastery", (id) => ({ guruh: g.name, mavzu: t.title, foiz: by.get(id) ?? 0, izoh: note }), s.actor);
  await audit("sms.mastery", `groups/${t.group_id}`, { topic: t.title, queued: r.queued }, s.actor);
  return r;
}

/* ================================================================ tests */

export async function createTest(s: Staff, groupId: string, title: string, topicId: string | null, keys: string[][]) {
  await staffGroup(s, groupId);
  if (keys.length < 1 || keys.length > 3) throw new ApiError(400, "bad_keys", "Variantlar soni 1 dan 3 gacha bo‘lishi kerak.");
  if (keys.some((k) => k.length < 1 || k.length > 200)) throw new ApiError(400, "bad_keys", "Har bir variant kaliti 1–200 ta javobdan iborat bo‘lsin.");
  if (topicId) {
    const tp = must(await sb().from("group_topics").select("group_id").eq("id", topicId).maybeSingle(), "topic") as { group_id: string } | null;
    if (tp?.group_id !== groupId) throw new ApiError(400, "bad_topic", "Mavzu bu guruhga tegishli emas.");
  }
  const r = must(await sb().from("graded_tests").insert({ group_id: groupId, topic_id: topicId, title, variants: keys.length, keys, created_by: s.actor }).select("id").single(), "test") as { id: string };
  await audit("aitest.create", `groups/${groupId}`, { title, variants: keys.length, questions: keys.map((k) => k.length) }, s.actor);
  return r;
}

async function ownTest(s: Staff, id: string): Promise<TestRow> {
  const t = must(await sb().from("graded_tests").select("*").eq("id", id).maybeSingle(), "test") as TestRow | null;
  if (!t) throw new ApiError(404, "not_found", "Test topilmadi.");
  await staffGroup(s, t.group_id);
  return t;
}

export async function listTests(s: Staff, groupId: string) {
  await staffGroup(s, groupId);
  const tests = (must(await sb().from("graded_tests").select("id, title, variants, keys, topic_id, created_at").eq("group_id", groupId).is("layout", null).order("created_at", { ascending: false }).limit(50), "tests") ?? []) as TestRow[];
  const sheets = tests.length ? ((must(await sb().from("graded_sheets").select("test_id, status, correct, total").in("test_id", tests.map((t) => t.id)), "sheets") ?? []) as Pick<SheetRow, "test_id" | "status" | "correct" | "total">[]) : [];
  return tests.map((t) => {
    const mine = sheets.filter((x) => x.test_id === t.id);
    const done = mine.filter((x) => x.status === "done");
    const avg = done.length ? Math.round((done.reduce((a, x) => a + (pctOf(x.correct, x.total) ?? 0), 0) / done.length) * 10) / 10 : null;
    return { id: t.id, title: t.title, variants: t.variants, questions: t.keys.map((k) => k.length), topicId: t.topic_id, createdAt: t.created_at, sheets: mine.length, done: done.length, average: avg };
  });
}

export async function testDetail(s: Staff, id: string) {
  const t = await ownTest(s, id);
  const ids = await members(t.group_id);
  const [profiles, sheets] = await Promise.all([profilesOf(ids), sb().from("graded_sheets").select("*").eq("test_id", id)]);
  const byStudent = new Map(((must(sheets, "sheets") ?? []) as SheetRow[]).map((x) => [x.student_id, x]));
  const urls = await Promise.all(ids.map((sid) => (byStudent.get(sid) ? readUrl(SHEET_BUCKET, byStudent.get(sid)!.image_path, 60).catch(() => null) : Promise.resolve(null))));
  return {
    id: t.id,
    title: t.title,
    variants: t.variants,
    questions: t.keys.map((k) => k.length),
    // Teachers see the key (to double-check the AI); assistants don't need it after entering it.
    keys: s.role === "teacher" ? t.keys : null,
    students: ids
      .map((sid, i) => {
        const x = byStudent.get(sid);
        const p = profiles.get(sid);
        return {
          studentId: sid,
          name: p ? fullName(p) : "O‘quvchi",
          status: x?.status ?? null,
          variant: x?.variant ?? null,
          correct: x?.correct ?? null,
          total: x?.total ?? null,
          percent: pctOf(x?.correct ?? null, x?.total ?? null),
          wrong: x?.answers?.filter((a) => !a.ok).map((a) => `${a.q}: ${a.given || "—"} → ${a.right}`) ?? [],
          error: x?.error ?? null,
          imageUrl: urls[i],
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function sheetUploadUrl(s: Staff, testId: string, studentId: string) {
  const t = await ownTest(s, testId);
  if (!(await members(t.group_id)).includes(studentId)) throw new ApiError(404, "not_found", "O‘quvchi bu guruhda emas.");
  const path = `${t.group_id}/${testId}/${studentId}-${randomBytes(4).toString("hex")}.jpg`;
  const { data, error } = await sb().storage.from(SHEET_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new ApiError(500, "storage_error", "Rasm yuklash uchun ruxsat olinmadi.");
  return { path: data.path, uploadUrl: data.signedUrl };
}

/** Saves the photo for checking (a new photo replaces the old result). */
export async function submitSheet(s: Staff, testId: string, studentId: string, path: string) {
  const t = await ownTest(s, testId);
  if (!path.startsWith(`${t.group_id}/${testId}/${studentId}-`)) throw new ApiError(400, "bad_path", "Rasm topilmadi.");
  must(
    await sb().from("graded_sheets").upsert(
      { test_id: testId, student_id: studentId, image_path: path, status: "pending", variant: null, answers: null, correct: null, total: null, error: null, created_by: s.actor, created_at: new Date().toISOString(), checked_at: null },
      { onConflict: "test_id,student_id" },
    ),
    "sheet",
  );
  await audit("aitest.sheet", `tests/${testId}`, { studentId }, s.actor);
  return { ok: true };
}

/** The AI agent checks waiting sheets (called right after an upload and by the 15-minute tick). */
export async function checkSheets(max = 4): Promise<number> {
  const stale = new Date(Date.now() - 10 * 60_000).toISOString();
  const rows = (must(await sb().from("graded_sheets").select("*").or(`status.eq.pending,and(status.eq.checking,checked_at.lt."${stale}")`).order("created_at").limit(max), "pending sheets") ?? []) as SheetRow[];
  let done = 0;
  for (const r of rows) {
    const claim = (must(await sb().from("graded_sheets").update({ status: "checking", checked_at: new Date().toISOString() }).eq("id", r.id).eq("status", r.status).select("id"), "claim") ?? []) as unknown[];
    if (!claim.length) continue;
    try {
      const t = must(await sb().from("graded_tests").select("*").eq("id", r.test_id).single(), "test") as TestRow;
      const url = await readUrl(SHEET_BUCKET, r.image_path, 30);
      const reply = await askAgent(1, `${sheetPrompt(t.variants, t.keys.map((k) => k.length))}\nRasm: ${url}`, 150_000, [url]);
      const parsed = parseAiSheet(reply);
      const g = parsed ? gradeSheet(t.keys, parsed) : { error: "AI varaqni o‘qiy olmadi. Rasmni yorug‘ joyda, to‘g‘ri burchakda qayta oling." };
      if ("error" in g) {
        await sb().from("graded_sheets").update({ status: "error", error: g.error, checked_at: new Date().toISOString() }).eq("id", r.id);
        continue;
      }
      await sb().from("graded_sheets").update({ status: "done", variant: g.variant, answers: g.items, correct: g.correct, total: g.total, error: null, checked_at: new Date().toISOString() }).eq("id", r.id);
      const title = `🧪 ${t.title}: ${g.correct}/${g.total}`;
      const body = `Test AI tomonidan tekshirildi (${g.variant}-variant). ${g.correct} ta to‘g‘ri, ${g.total - g.correct} ta xato.`;
      const ins = await sb().from("app_inbox").insert({ user_id: r.student_id, kind: "note", title, body, ref: `sheet:${r.id}:${Date.now()}` }).select("id").single();
      if (ins.data) await pushTo([r.student_id], { type: "inbox", id: (ins.data as { id: string }).id, title, body });
      done++;
    } catch (e) {
      console.error("[aitest] check", e);
      await sb().from("graded_sheets").update({ status: "pending" }).eq("id", r.id).eq("status", "checking");
    }
  }
  return done;
}

/** SMS with the test result to the parents of every checked student. */
export async function smsTestResults(s: Staff, testId: string) {
  const t = await ownTest(s, testId);
  const g = await staffGroup(s, t.group_id);
  const done = ((must(await sb().from("graded_sheets").select("student_id, correct, total").eq("test_id", testId).eq("status", "done"), "done") ?? []) as { student_id: string; correct: number; total: number }[]);
  if (!done.length) throw new ApiError(400, "no_scores", "Hali tekshirilgan varaq yo‘q.");
  const by = new Map(done.map((d) => [d.student_id, d]));
  const r = await smsParents(done.map((d) => d.student_id), "test", (id) => ({ guruh: g.name, mavzu: t.title, ball: by.get(id)!.correct, jami: by.get(id)!.total, foiz: pctOf(by.get(id)!.correct, by.get(id)!.total) }), s.actor);
  await audit("sms.test", `tests/${testId}`, { queued: r.queued }, s.actor);
  return r;
}
