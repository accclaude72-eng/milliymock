import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { ApiError } from "@/lib/server/http";
import { pushTo } from "@/lib/server/push";
import { audit } from "@/lib/server/repo";
import { fullName, profilesOf } from "@/lib/server/school";
import { smsParents } from "@/lib/server/sms";
import { type Staff, staffGroup } from "@/lib/server/staff";
import { readUrl } from "@/lib/server/storage";
import { must, sb } from "@/lib/server/supabase";
import { type GradedItem, gradeAnswers } from "@/lib/omr/grade";
import { compactKey, expandKey, normalizeSpec, sheetLayout, slotsOf, testMax, type TestSpec } from "@/lib/omr/layout";
import { type RaschResult, raschFit } from "@/lib/rasch";

/**
 * Answer-sheet ("titul") tests. The teacher builds the test (sections, 1–10 variants) and enters one key
 * per variant; sheets are printed; the assistant scans them (the OMR reader runs on the phone or in the
 * browser and never guesses — doubtful marks come back as "?"), resolves every doubtful answer and may
 * overrule any verdict; the server grades against the key. When the whole test is checked the teacher
 * uploads the solutions, looks at Rasch and releases: students then see their mistakes with the right
 * answer and solution, parents see only the number right and the percent, and both get a notification.
 */
const BUCKET = "sheets";
const uuid = /^[0-9a-f-]{36}$/i;

interface TRow {
  id: string;
  group_id: string;
  extra_groups: string[];
  topic_id: string | null;
  title: string;
  variants: number;
  keys: string[][];
  layout: TestSpec;
  kind: "topic" | "daily" | "weekly";
  rmode: "oddiy" | "ikkala" | "rasch";
  held_on: string | null;
  solutions: string[];
  rasch: Snapshot | null;
  released_at: string | null;
  created_at: string;
}
interface SRow {
  id: string;
  test_id: string;
  student_id: string;
  image_path: string | null;
  status: "pending" | "checking" | "review" | "done" | "error";
  variant: number | null;
  answers: GradedItem[] | null;
  omr: { answers: string[]; written: Record<string, number | null>; flags: string[] } | null;
  overrides: Record<string, boolean> | null;
  written: { q: number; score: number; max: number }[] | null;
  correct: number | null;
  total: number | null;
  score: number | null;
  max_score: number | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
}
/** Fixed at release. `final` is what ranks students: the Rasch score, or the percent in "oddiy" mode. */
interface Snapshot {
  rel: number | null;
  nP: number;
  error: string | null;
  persons: Record<string, { ball: number; lvl: string; th: number; se: number }>;
  flagged: string[];
  summary: Record<string, { rank: number; of: number; final: number; percent: number; groupId: string }>;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const pct = (a: number | null, b: number | null) => (a !== null && b ? r1((a / b) * 100) : null);
const groupsOf = (t: Pick<TRow, "group_id" | "extra_groups">) => [t.group_id, ...(t.extra_groups ?? [])];

async function memberships(groupIds: string[]) {
  return (must(await sb().from("group_students").select("group_id, user_id").in("group_id", groupIds), "members") ?? []) as { group_id: string; user_id: string }[];
}

/* ================================================================ 4-digit sheet numbers */

/** Every student gets one fixed 4-digit number (1000–9999) to fill in on every answer sheet. */
export async function omrNumbers(userIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(userIds)];
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const rows = (must(await sb().from("omr_ids").select("user_id, no").in("user_id", ids), "omr ids") ?? []) as { user_id: string; no: number }[];
  for (const r of rows) out.set(r.user_id, r.no);
  for (const id of ids.filter((x) => !out.has(x))) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const no = randomInt(1000, 10000);
      const { error } = await sb().from("omr_ids").insert({ user_id: id, no });
      if (!error) {
        out.set(id, no);
        break;
      }
      if (error.code !== "23505") throw new ApiError(500, "db_error", "Varaq raqamini berib bo‘lmadi.");
      const again = (await sb().from("omr_ids").select("no").eq("user_id", id).maybeSingle()).data as { no: number } | null;
      if (again) {
        out.set(id, again.no);
        break;
      }
    }
  }
  return out;
}

/* ================================================================ tests */

export interface NewTitul {
  groupId: string;
  extraGroups: string[];
  title: string;
  topicId: string | null;
  kind: TRow["kind"];
  rmode: TRow["rmode"];
  heldOn: string | null;
  spec: { secs: unknown; nv: unknown; lang?: unknown };
}

export async function createTitul(s: Staff, b: NewTitul) {
  for (const g of new Set([b.groupId, ...b.extraGroups])) await staffGroup(s, g);
  let spec: TestSpec;
  try {
    spec = normalizeSpec(b.spec);
  } catch (e) {
    throw new ApiError(400, "bad_spec", (e as Error).message);
  }
  const L = sheetLayout(spec);
  if ("error" in L) throw new ApiError(400, "bad_spec", L.error);
  if (b.topicId) {
    const tp = must(await sb().from("group_topics").select("group_id").eq("id", b.topicId).maybeSingle(), "topic") as { group_id: string } | null;
    if (tp?.group_id !== b.groupId) throw new ApiError(400, "bad_topic", "Mavzu bu guruhga tegishli emas.");
  }
  const r = must(
    await sb()
      .from("graded_tests")
      .insert({
        group_id: b.groupId,
        extra_groups: [...new Set(b.extraGroups.filter((g) => g !== b.groupId))],
        topic_id: b.topicId,
        title: b.title,
        variants: spec.nv,
        keys: [],
        layout: spec,
        kind: b.kind,
        rmode: b.rmode,
        held_on: b.heldOn,
        solutions: [],
        created_by: s.actor,
      })
      .select("id")
      .single(),
    "titul",
  ) as { id: string };
  await audit("titul.create", `groups/${b.groupId}`, { title: b.title, kind: b.kind, variants: spec.nv, slots: slotsOf(spec).slots.length }, s.actor);
  return r;
}

async function ownTitul(s: Staff, id: string): Promise<TRow> {
  if (!uuid.test(id)) throw new ApiError(404, "not_found", "Test topilmadi.");
  const t = must(await sb().from("graded_tests").select("*").eq("id", id).maybeSingle(), "titul") as TRow | null;
  if (!t || !t.layout) throw new ApiError(404, "not_found", "Test topilmadi.");
  await staffGroup(s, t.group_id);
  return t;
}
const unlocked = (t: TRow) => {
  if (t.released_at) throw new ApiError(409, "released", "Natijalar e’lon qilingan — test qulflangan.");
};

export async function listTituls(s: Staff, groupId: string) {
  await staffGroup(s, groupId);
  const tests = (must(
    await sb().from("graded_tests").select("id, title, variants, keys, layout, kind, rmode, held_on, topic_id, group_id, extra_groups, solutions, released_at, created_at").not("layout", "is", null).or(`group_id.eq.${groupId},extra_groups.cs.{${groupId}}`).order("created_at", { ascending: false }).limit(60),
    "tituls",
  ) ?? []) as TRow[];
  const sheets = tests.length ? ((must(await sb().from("graded_sheets").select("test_id, status, score, max_score").in("test_id", tests.map((t) => t.id)), "sheets") ?? []) as Pick<SRow, "test_id" | "status" | "score" | "max_score">[]) : [];
  return tests.map((t) => {
    const mine = sheets.filter((x) => x.test_id === t.id);
    const done = mine.filter((x) => x.status === "done");
    return {
      id: t.id,
      title: t.title,
      kind: t.kind,
      rmode: t.rmode,
      heldOn: t.held_on,
      topicId: t.topic_id,
      variants: t.variants,
      questions: slotsOf(t.layout).slots.length,
      keysReady: Array.from({ length: t.variants }, (_, i) => (t.keys[i]?.length ?? 0) > 0),
      solutionsReady: Array.from({ length: t.variants }, (_, i) => !!t.solutions[i]?.trim()),
      groups: groupsOf(t).length,
      sheets: mine.length,
      review: mine.filter((x) => x.status === "review").length,
      done: done.length,
      average: done.length ? r1(done.reduce((a, x) => a + (pct(x.score, x.max_score) ?? 0), 0) / done.length) : null,
      releasedAt: t.released_at,
      createdAt: t.created_at,
    };
  });
}

/** Everything the scanner and the review screen need: layout bubbles, slots, keys, students with their numbers and sheets. */
export async function titulDetail(s: Staff, id: string) {
  const t = await ownTitul(s, id);
  const L = sheetLayout(t.layout);
  if ("error" in L) throw new ApiError(500, "bad_spec", L.error);
  const mem = await memberships(groupsOf(t));
  const ids = [...new Set(mem.map((m) => m.user_id))];
  const [profiles, nums, sheetsQ, groups] = await Promise.all([
    profilesOf(ids),
    omrNumbers(ids),
    sb().from("graded_sheets").select("*").eq("test_id", id),
    sb().from("school_groups").select("id, name").in("id", groupsOf(t)),
  ]);
  const gName = new Map(((must(groups, "groups") ?? []) as { id: string; name: string }[]).map((g) => [g.id, g.name]));
  const byStudent = new Map(((must(sheetsQ, "sheets") ?? []) as SRow[]).map((x) => [x.student_id, x]));
  const urls = new Map<string, string | null>();
  await Promise.all([...byStudent.values()].filter((x) => x.image_path).map(async (x) => urls.set(x.student_id, await readUrl(BUCKET, x.image_path!, 600).catch(() => null))));
  const X = slotsOf(t.layout);
  return {
    id: t.id,
    title: t.title,
    kind: t.kind,
    rmode: t.rmode,
    heldOn: t.held_on,
    topicId: t.topic_id,
    spec: t.layout,
    max: testMax(t.layout),
    bubbles: L.bubbles,
    slots: X.slots.map((x) => ({ lab: x.lab, ty: x.ty, o: x.o, p: x.p })),
    written: X.wr,
    /** Staff see the key: the review screen shows right / wrong / where the right answer was. */
    keys: Array.from({ length: t.variants }, (_, i) => t.keys[i] ?? null),
    compactKeys: Array.from({ length: t.variants }, (_, i) => (t.keys[i] ? compactKey(t.layout, t.keys[i]) : "")),
    solutions: Array.from({ length: t.variants }, (_, i) => t.solutions[i] ?? ""),
    releasedAt: t.released_at,
    rasch: t.rasch,
    canRelease: s.role === "teacher",
    groups: groupsOf(t).map((g) => ({ id: g, name: gName.get(g) ?? "Guruh" })),
    students: ids
      .map((sid) => {
        const x = byStudent.get(sid);
        const p = profiles.get(sid);
        return {
          studentId: sid,
          name: p ? fullName(p) : "O‘quvchi",
          no: nums.get(sid) ?? null,
          groupId: mem.find((m) => m.user_id === sid)!.group_id,
          status: x?.status ?? null,
          variant: x?.variant ?? null,
          omr: x?.omr ?? null,
          overrides: x?.overrides ?? {},
          items: x?.answers ?? null,
          writtenScores: x?.written ?? null,
          correct: x?.correct ?? null,
          total: x?.total ?? null,
          score: x?.score ?? null,
          maxScore: x?.max_score ?? null,
          percent: pct(x?.score ?? null, x?.max_score ?? null),
          reviewedBy: x?.reviewed_by ?? null,
          imageUrl: urls.get(sid) ?? null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function setKey(s: Staff, id: string, variant: number, compact: string) {
  const t = await ownTitul(s, id);
  unlocked(t);
  if (variant < 1 || variant > t.variants) throw new ApiError(400, "bad_variant", "Variant noto‘g‘ri.");
  let key: string[];
  try {
    key = expandKey(t.layout, compact);
  } catch (e) {
    throw new ApiError(400, "bad_key", (e as Error).message);
  }
  const keys = Array.from({ length: t.variants }, (_, i) => (i === variant - 1 ? key : (t.keys[i] ?? [])));
  must(await sb().from("graded_tests").update({ keys }).eq("id", id), "key");
  // Sheets of this variant are graded again with the new key.
  const rows = (must(await sb().from("graded_sheets").select("*").eq("test_id", id).eq("variant", variant), "sheets") ?? []) as SRow[];
  for (const r of rows) if (r.omr) await storeGrade(t, r.student_id, variant, r.omr, r.overrides ?? {}, writtenOf(r), r.reviewed_by ?? s.actor, r.image_path, r.status === "done");
  await audit("titul.key", `tests/${id}`, { variant, regraded: rows.length }, s.actor);
  return { ok: true, regraded: rows.length };
}

export async function setSolution(s: Staff, id: string, variant: number, text: string) {
  const t = await ownTitul(s, id);
  unlocked(t);
  if (variant < 1 || variant > t.variants) throw new ApiError(400, "bad_variant", "Variant noto‘g‘ri.");
  const solutions = Array.from({ length: t.variants }, (_, i) => (i === variant - 1 ? text : (t.solutions[i] ?? "")));
  must(await sb().from("graded_tests").update({ solutions }).eq("id", id), "solution");
  await audit("titul.solution", `tests/${id}`, { variant, len: text.length }, s.actor);
  return { ok: true };
}

const writtenOf = (r: SRow) => Object.fromEntries((r.written ?? []).map((w) => [String(w.q), w.score])) as Record<string, number | null>;

async function storeGrade(t: TRow, studentId: string, variant: number, omr: NonNullable<SRow["omr"]>, overrides: Record<string, boolean>, written: Record<string, number | null>, actor: string, imagePath: string | null, confirmed: boolean) {
  const key = t.keys[variant - 1];
  const base = { test_id: t.id, student_id: studentId, variant, omr, overrides, image_path: imagePath, source: "omr", created_by: actor, reviewed_by: actor, reviewed_at: new Date().toISOString(), checked_at: new Date().toISOString(), error: null };
  let row: Record<string, unknown>;
  try {
    if (!key?.length) throw new Error(`${variant}-variant kaliti hali kiritilmagan.`);
    const g = gradeAnswers(t.layout, key, omr.answers, written, overrides);
    row = { ...base, status: confirmed ? "done" : "review", answers: g.items, written: g.written, correct: g.correct, total: g.total, score: g.score, max_score: g.max };
  } catch (e) {
    row = { ...base, status: "review", answers: null, written: null, correct: null, total: null, score: null, max_score: null, error: (e as Error).message.slice(0, 300) };
  }
  must(await sb().from("graded_sheets").upsert(row, { onConflict: "test_id,student_id" }), "sheet");
  return row;
}

export async function sheetUpload(s: Staff, id: string, studentId: string) {
  const t = await ownTitul(s, id);
  if (!(await memberships(groupsOf(t))).some((m) => m.user_id === studentId)) throw new ApiError(404, "not_found", "O‘quvchi bu testning guruhlarida emas.");
  const path = `${t.group_id}/${id}/${studentId}-${randomBytes(4).toString("hex")}.jpg`;
  const { data, error } = await sb().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new ApiError(500, "storage_error", "Rasm yuklash uchun ruxsat olinmadi.");
  return { path: data.path, uploadUrl: data.signedUrl };
}

export interface SheetIn {
  studentId: string;
  variant: number;
  answers: string[];
  written: Record<string, number | null>;
  flags: string[];
  overrides: Record<string, boolean>;
  imagePath: string | null;
  /** The reviewer confirmed the sheet; otherwise it waits in "review". */
  confirm: boolean;
}

/** Saves a scanned (or hand-entered) sheet. It is graded at once; doubtful answers keep it in review. */
export async function saveSheet(s: Staff, id: string, b: SheetIn) {
  const t = await ownTitul(s, id);
  unlocked(t);
  if (!(await memberships(groupsOf(t))).some((m) => m.user_id === b.studentId)) throw new ApiError(404, "not_found", "O‘quvchi bu testning guruhlarida emas.");
  if (b.variant < 1 || b.variant > t.variants) throw new ApiError(400, "bad_variant", "Variantni tanlang.");
  const n = slotsOf(t.layout).slots.length;
  if (b.answers.length !== n || b.answers.some((a) => !/^([A-H]|[TFNY]|-|\*|\?)$/.test(a))) throw new ApiError(400, "bad_answers", `Javoblar soni ${n} ta bo‘lishi kerak.`);
  if (b.imagePath && !b.imagePath.startsWith(`${t.group_id}/${id}/${b.studentId}-`)) throw new ApiError(400, "bad_path", "Rasm topilmadi.");
  const old = (await sb().from("graded_sheets").select("image_path").eq("test_id", id).eq("student_id", b.studentId).maybeSingle()).data as { image_path: string | null } | null;
  const row = await storeGrade(t, b.studentId, b.variant, { answers: b.answers, written: b.written, flags: b.flags.slice(0, 200) }, b.overrides, b.written, s.actor, b.imagePath ?? old?.image_path ?? null, b.confirm);
  await audit("titul.sheet", `tests/${id}`, { studentId: b.studentId, status: row.status, score: row.score, overrides: Object.keys(b.overrides).length }, s.actor);
  return { status: row.status as string, error: (row.error as string | null) ?? null, score: row.score as number | null, maxScore: row.max_score as number | null, correct: row.correct as number | null, total: row.total as number | null };
}

export async function deleteSheet(s: Staff, id: string, studentId: string) {
  const t = await ownTitul(s, id);
  unlocked(t);
  must(await sb().from("graded_sheets").delete().eq("test_id", id).eq("student_id", studentId), "sheet delete");
  await audit("titul.sheet.delete", `tests/${id}`, { studentId }, s.actor);
  return { ok: true };
}

/* ================================================================ Rasch and release */

/** Items are (variant, slot) pairs — the same position in another variant is a different question; written tasks are shared. */
function raschOf(t: TRow, done: SRow[]): RaschResult {
  const X = slotsOf(t.layout);
  const items = [
    ...Array.from({ length: t.variants }, (_, v) => X.slots.map((sl) => ({ id: `${v + 1}:${sl.lab}`, m: 1 }))).flat(),
    ...X.wr.map((w) => ({ id: `W${w.q}`, m: w.m })),
  ];
  const persons = done.map((r) => {
    const x: (number | null)[] = new Array(items.length).fill(null);
    const v = (r.variant ?? 1) - 1;
    (r.answers ?? []).forEach((it) => (x[v * X.slots.length + it.i] = it.ok ? 1 : 0));
    X.wr.forEach((w, j) => (x[t.variants * X.slots.length + j] = r.written?.find((z) => z.q === w.q)?.score ?? null));
    return { id: r.student_id, x };
  });
  return raschFit(items, persons);
}

export async function raschPreview(s: Staff, id: string) {
  const t = await ownTitul(s, id);
  if (t.rasch) return { snapshot: t.rasch, fixed: true };
  const done = ((must(await sb().from("graded_sheets").select("*").eq("test_id", id).eq("status", "done"), "done") ?? []) as SRow[]);
  const r = raschOf(t, done);
  const profiles = await profilesOf(done.map((d) => d.student_id));
  if (!r.ok) return { fixed: false, ok: false, error: r.error, n: done.length };
  return {
    fixed: false,
    ok: true,
    n: done.length,
    rel: r.rel,
    approximate: r.nP < 30,
    tooFew: r.nP < 15,
    persons: done
      .map((d) => ({ studentId: d.student_id, name: profiles.get(d.student_id) ? fullName(profiles.get(d.student_id)!) : "O‘quvchi", score: d.score, maxScore: d.max_score, percent: pct(d.score, d.max_score), ball: r.persons[d.student_id]?.ball ?? null, level: r.persons[d.student_id]?.lvl ?? null }))
      .sort((a, b) => (b.ball ?? 0) - (a.ball ?? 0)),
    items: r.items.filter((i) => i.n > 0).map((i) => ({ id: i.id, p: i.p, b: i.b ?? null, flag: i.flag, used: i.used })),
  };
}

const monday = (d: string) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
};

export async function releaseTitul(s: Staff, id: string) {
  if (s.role !== "teacher") throw new ApiError(403, "no_permission", "Natijalarni faqat ustoz e’lon qiladi.");
  const t = await ownTitul(s, id);
  unlocked(t);
  const all = ((must(await sb().from("graded_sheets").select("*").eq("test_id", id), "sheets") ?? []) as SRow[]);
  const waiting = all.filter((x) => x.status !== "done");
  if (waiting.length) throw new ApiError(409, "not_checked", `${waiting.length} ta varaq hali tekshirilmagan yoki tasdiqlanmagan.`);
  if (!all.length) throw new ApiError(409, "no_sheets", "Hali birorta varaq tekshirilmagan.");
  const used = [...new Set(all.map((x) => x.variant ?? 1))];
  const noSol = used.filter((v) => !t.solutions[v - 1]?.trim());
  if (noSol.length) throw new ApiError(409, "no_solutions", `Avval ${noSol.join(", ")}-variant javoblarini yechimlari bilan yuklang.`);
  let rr: RaschResult | null = null;
  if (t.rmode !== "oddiy") {
    rr = raschOf(t, all);
    if (!rr.ok && t.rmode === "rasch") throw new ApiError(409, "rasch_failed", `${rr.error}. Hisoblash rejimini «Oddiy + Rasch» yoki «Oddiy» qiling.`);
  }
  const mem = await memberships(groupsOf(t));
  const groupOf = new Map(mem.map((m) => [m.user_id, m.group_id]));
  const finalOf = (x: SRow) => (rr?.ok && t.rmode === "rasch" ? (rr.persons[x.student_id]?.ball ?? 0) : (pct(x.score, x.max_score) ?? 0));
  const summary: Snapshot["summary"] = {};
  for (const g of groupsOf(t)) {
    const inG = all.filter((x) => groupOf.get(x.student_id) === g).sort((a, b) => finalOf(b) - finalOf(a));
    inG.forEach((x, i) => {
      const rank = i > 0 && finalOf(inG[i - 1]) === finalOf(x) ? summary[inG[i - 1].student_id].rank : i + 1;
      summary[x.student_id] = { rank, of: inG.length, final: finalOf(x), percent: pct(x.score, x.max_score) ?? 0, groupId: g };
    });
  }
  const snap: Snapshot = {
    rel: rr?.ok ? rr.rel : null,
    nP: rr?.ok ? rr.nP : 0,
    error: rr && !rr.ok ? rr.error : null,
    persons: rr?.ok ? Object.fromEntries(Object.entries(rr.persons).map(([k, p]) => [k, { ball: p.ball, lvl: p.lvl, th: p.th, se: p.se }])) : {},
    flagged: rr?.ok ? rr.items.filter((i) => i.flag).map((i) => i.id) : [],
    summary,
  };
  const now = new Date().toISOString();
  const claimed = (must(await sb().from("graded_tests").update({ released_at: now, released_by: s.actor, rasch: snap }).eq("id", id).is("released_at", null).select("id"), "release") ?? []) as unknown[];
  if (!claimed.length) throw new ApiError(409, "released", "Natijalar allaqachon e’lon qilingan.");

  // Weekly (Sunday) tests also land in the weekly results every app already shows.
  if (t.kind === "weekly") {
    const week = monday(t.held_on ?? now.slice(0, 10));
    const rows = all.map((x) => {
      const ras = snap.persons[x.student_id];
      const rasch = t.rmode === "rasch" && ras;
      return { group_id: groupOf.get(x.student_id) ?? t.group_id, student_id: x.student_id, week_start: week, title: t.title.slice(0, 120), score: rasch ? ras.ball : Number(x.score ?? 0), max_score: rasch ? 100 : Number(x.max_score ?? 1), note: ras ? `Rasch: ${ras.ball} (${ras.lvl})` : null, teacher_id: s.teacher.user_id, updated_at: now };
    });
    must(await sb().from("weekly_results").upsert(rows, { onConflict: "group_id,student_id,week_start,title" }), "weekly results");
  }

  // Students: score, rank and that mistakes + solutions are open. Parents: only how many right and the percent.
  for (const x of all) {
    const sm = summary[x.student_id];
    const ras = snap.persons[x.student_id];
    const title = `🧪 ${t.title}: ${x.correct}/${x.total} (${sm.percent}%)`;
    const body = `Guruhda ${sm.rank}-o‘rin (${sm.of} ta).${ras ? ` Rasch balli: ${ras.ball} (${ras.lvl}).` : ""} Xato savollaringiz, to‘g‘ri javoblar va yechimlar ilovada.`;
    const ins = await sb().from("app_inbox").insert({ user_id: x.student_id, kind: "note", title, body, ref: `titul:${id}:${x.student_id}` }).select("id").single();
    if (ins.data) await pushTo([x.student_id], { type: "inbox", id: (ins.data as { id: string }).id, title, body }, ["student"]);
    await pushTo([x.student_id], { type: "note", title: `🧪 ${t.title}`, body: `Farzandingiz ${x.correct}/${x.total} ta to‘g‘ri topdi (${sm.percent}%).` }, ["parent"]);
  }
  const g0 = await staffGroup(s, t.group_id);
  const sms = await smsParents(
    all.map((x) => x.student_id),
    "test",
    (sid) => {
      const x = all.find((z) => z.student_id === sid)!;
      return { guruh: g0.name, mavzu: t.title, ball: x.correct, jami: x.total, foiz: summary[sid].percent };
    },
    s.actor,
  ).catch(() => ({ queued: 0, missing: [] as string[] }));
  await audit("titul.release", `tests/${id}`, { students: all.length, rasch: !!rr?.ok, sms: sms.queued }, s.actor);
  return { ok: true, students: all.length, sms: sms.queued, smsMissing: sms.missing.length };
}

/* ================================================================ what students and parents see */

/** Released tests only. Students: answers, mistakes with the right answer and the solution. Parents: count and percent. */
export async function titulFor(studentId: string, forParent: boolean) {
  const sheets = ((must(await sb().from("graded_sheets").select("test_id, variant, answers, correct, total, score, max_score, status").eq("student_id", studentId).eq("source", "omr").eq("status", "done"), "my sheets") ?? []) as SRow[]);
  if (!sheets.length) return [];
  const tests = ((must(await sb().from("graded_tests").select("id, title, kind, held_on, released_at, solutions, rasch, rmode").in("id", sheets.map((x) => x.test_id)).not("released_at", "is", null).order("released_at", { ascending: false }), "my tests") ?? []) as TRow[]);
  return tests.slice(0, 40).map((t) => {
    const x = sheets.find((z) => z.test_id === t.id)!;
    const sm = t.rasch?.summary?.[studentId];
    const ras = t.rasch?.persons?.[studentId];
    const base = { id: t.id, title: t.title, kind: t.kind, heldOn: t.held_on, releasedAt: t.released_at, correct: x.correct, total: x.total, percent: pct(x.score, x.max_score) };
    if (forParent) return base;
    return {
      ...base,
      score: x.score,
      maxScore: x.max_score,
      rank: sm?.rank ?? null,
      of: sm?.of ?? null,
      rasch: ras ? { ball: ras.ball, level: ras.lvl } : null,
      variant: x.variant,
      mistakes: (x.answers ?? []).filter((a) => !a.ok).map((a) => ({ q: a.lab, given: a.given === "-" ? "" : a.given === "*" ? "2+" : a.given, right: a.right === "Y" ? "+" : a.right })),
      solution: t.solutions[(x.variant ?? 1) - 1] ?? "",
    };
  });
}

/** The student's own 4-digit sheet number. */
export async function myOmrNumber(studentId: string) {
  return (await omrNumbers([studentId])).get(studentId) ?? null;
}

/* ================================================================ progress report */

/** Sends every student (app) and parent (app + SMS) the mastery percent, the rank in the group and topic mastery. */
export async function shareProgress(s: Staff, groupId: string) {
  const g = await staffGroup(s, groupId);
  const ids = (await memberships([groupId])).map((m) => m.user_id);
  if (!ids.length) throw new ApiError(400, "empty", "Guruhda o‘quvchi yo‘q.");
  const tests = ((must(await sb().from("graded_tests").select("id, topic_id, released_at, layout").or(`group_id.eq.${groupId},extra_groups.cs.{${groupId}}`), "tests") ?? []) as Pick<TRow, "id" | "topic_id" | "released_at" | "layout">[]).filter((t) => !t.layout || t.released_at);
  if (!tests.length) throw new ApiError(400, "no_scores", "Hali e’lon qilingan natija yo‘q.");
  const sheets = ((must(await sb().from("graded_sheets").select("test_id, student_id, score, max_score, correct, total").in("test_id", tests.map((t) => t.id)).in("student_id", ids).eq("status", "done"), "sheets") ?? []) as SRow[]);
  const topics = ((must(await sb().from("group_topics").select("id, title").eq("group_id", groupId), "topics") ?? []) as { id: string; title: string }[]);
  const topicOf = new Map(tests.map((t) => [t.id, t.topic_id]));
  const val = (x: SRow) => (x.max_score ? pct(x.score, x.max_score) : pct(x.correct, x.total)) ?? 0;
  const per = ids
    .map((id) => {
      const mine = sheets.filter((x) => x.student_id === id);
      const avg = mine.length ? r1(mine.reduce((a, x) => a + val(x), 0) / mine.length) : null;
      const byTopic = topics
        .map((tp) => {
          const xs = mine.filter((x) => topicOf.get(x.test_id) === tp.id);
          return xs.length ? { title: tp.title, percent: r1(xs.reduce((a, x) => a + val(x), 0) / xs.length) } : null;
        })
        .filter((x): x is { title: string; percent: number } => !!x);
      return { id, avg, byTopic };
    })
    .filter((x): x is { id: string; avg: number; byTopic: { title: string; percent: number }[] } => x.avg !== null)
    .sort((a, b) => b.avg - a.avg);
  if (!per.length) throw new ApiError(400, "no_scores", "Hali tekshirilgan natija yo‘q.");
  const rank = new Map<string, number>();
  per.forEach((p, i) => rank.set(p.id, i > 0 && per[i - 1].avg === p.avg ? rank.get(per[i - 1].id)! : i + 1));
  const topicText = (p: (typeof per)[number]) =>
    p.byTopic
      .slice(-3)
      .map((x) => `${x.title}: ${x.percent}%`)
      .join("; ");
  for (const p of per) {
    const title = `📈 O‘zlashtirish: ${p.avg}% · ${rank.get(p.id)}-o‘rin`;
    const body = `${g.name}: guruhda ${rank.get(p.id)}-o‘rin (${per.length} ta).${p.byTopic.length ? ` Mavzular: ${topicText(p)}.` : ""}`;
    const ins = await sb().from("app_inbox").insert({ user_id: p.id, kind: "note", title, body, ref: `progress:${groupId}:${p.id}:${Date.now()}` }).select("id").single();
    if (ins.data) await pushTo([p.id], { type: "inbox", id: (ins.data as { id: string }).id, title, body }, ["student"]);
    await pushTo([p.id], { type: "note", title, body }, ["parent"]);
  }
  const by = new Map(per.map((p) => [p.id, p]));
  const sms = await smsParents(
    per.map((p) => p.id),
    "progress",
    (id) => ({ guruh: g.name, foiz: by.get(id)!.avg, orin: rank.get(id)!, jami: per.length, mavzular: topicText(by.get(id)!) }),
    s.actor,
  );
  await audit("progress.share", `groups/${groupId}`, { students: per.length, sms: sms.queued }, s.actor);
  return { students: per.length, sms: sms.queued, smsMissing: sms.missing.length, preview: sms.preview };
}

/* ================================================================ admin (CEO) — full control */

/** The admin acts as the group's own teacher (every action, release included), recorded as "admin" in the audit log. */
export async function adminStaffForGroup(groupId: string): Promise<Staff> {
  if (!uuid.test(groupId)) throw new ApiError(404, "not_found", "Guruh topilmadi.");
  const g = must(await sb().from("school_groups").select("teacher_id").eq("id", groupId).maybeSingle(), "group") as { teacher_id: string | null } | null;
  if (!g?.teacher_id) throw new ApiError(400, "no_teacher", "Bu guruhga o‘qituvchi biriktirilmagan.");
  const t = must(await sb().from("teachers").select("*").eq("user_id", g.teacher_id).maybeSingle(), "teacher") as Staff["teacher"] | null;
  if (!t) throw new ApiError(404, "not_found", "Guruh o‘qituvchisi topilmadi.");
  return { teacher: t, assistant: null, actor: "admin", name: "Admin", role: "teacher", can: () => true };
}

export async function adminStaffForTest(id: string): Promise<Staff> {
  if (!uuid.test(id)) throw new ApiError(404, "not_found", "Test topilmadi.");
  const t = must(await sb().from("graded_tests").select("group_id").eq("id", id).maybeSingle(), "titul") as { group_id: string } | null;
  if (!t) throw new ApiError(404, "not_found", "Test topilmadi.");
  return adminStaffForGroup(t.group_id);
}

/** Every teacher's groups with their answer-sheet test counts — the admin's starting point. */
export async function adminOverview() {
  const [groups, teachers, tests] = await Promise.all([
    sb().from("school_groups").select("id, name, subject, teacher_id").order("name"),
    sb().from("teachers").select("user_id, first_name, last_name, subject, active"),
    sb().from("graded_tests").select("id, group_id, extra_groups, released_at").not("layout", "is", null),
  ]);
  const ts = (must(tests, "tests") ?? []) as { id: string; group_id: string; extra_groups: string[]; released_at: string | null }[];
  const ids = ts.map((t) => t.id);
  const review = ids.length ? ((must(await sb().from("graded_sheets").select("test_id").in("test_id", ids).eq("status", "review"), "review") ?? []) as { test_id: string }[]) : [];
  const tName = new Map(((must(teachers, "teachers") ?? []) as { user_id: string; first_name: string; last_name: string; subject: string | null }[]).map((t) => [t.user_id, `${t.first_name} ${t.last_name}`]));
  return ((must(groups, "groups") ?? []) as { id: string; name: string; subject: string | null; teacher_id: string | null }[]).map((g) => {
    const mine = ts.filter((t) => t.group_id === g.id || (t.extra_groups ?? []).includes(g.id));
    return {
      id: g.id,
      name: g.name,
      subject: g.subject,
      teacher: g.teacher_id ? (tName.get(g.teacher_id) ?? null) : null,
      tests: mine.length,
      released: mine.filter((t) => t.released_at).length,
      review: review.filter((r) => mine.some((t) => t.id === r.test_id)).length,
    };
  });
}
