import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { type Session, type SupabaseClient, createClient } from "@supabase/supabase-js";
import { aPlusPath, makePassword, pct, teacherEmail, type MockScore, type WeeklyResult } from "@/lib/school";
import type { Attempt, Profile } from "@/lib/types";
import { ApiError } from "./http";
import { accessFor } from "./lab-access";
import { getProfile } from "./repo";
import { readUrl } from "./storage";
import { T, must, sb } from "./supabase";

/*
 * School features: teachers (admin-created logins), groups, weekly results and lessons.
 * Used by the web panels and by the three Android apps through the same JSON API.
 *
 *  - Students and teachers sign in with Supabase Auth (password grant done on the server,
 *    so the apps carry no keys) and call the API with `Authorization: Bearer <access token>`.
 *  - Parents sign in with their child's login + password, but never receive the child's
 *    Supabase session: the server issues a signed, READ-ONLY parent token ("p1.…") that
 *    only opens the weekly results endpoint. It cannot be used in the student app or site.
 */

export const LESSON_BUCKET = "lessons";
export const MAX_LESSON_BYTES = 50 * 1024 * 1024;

/* ----------------------------------------------------------- auth client */

function authClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new ApiError(503, "supabase_not_configured", "Supabase sozlanmagan.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export function webStorageKey(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  try {
    return url ? `sb-${new URL(url).hostname.split(".")[0]}-auth-token` : null;
  } catch {
    return null;
  }
}

export interface AppSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  expires_in: number;
  token_type: string;
  user: Session["user"];
}

const asApp = (s: Session): AppSession => ({
  access_token: s.access_token,
  refresh_token: s.refresh_token,
  expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + s.expires_in,
  expires_in: s.expires_in,
  token_type: s.token_type,
  user: s.user,
});

async function passwordGrant(email: string, password: string): Promise<Session> {
  const { data, error } = await authClient().auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    if (error?.code === "email_not_confirmed") throw new ApiError(401, "email_not_confirmed", "Email hali tasdiqlanmagan. Pochtangizdagi havolani bosing.");
    if (error?.code === "user_banned") throw new ApiError(403, "suspended", "Hisob bloklangan. Administrator bilan bog‘laning.");
    throw new ApiError(401, "bad_credentials", "Login yoki parol noto‘g‘ri.");
  }
  return data.session;
}

export async function refreshSession(refreshToken: string): Promise<AppSession> {
  const { data, error } = await authClient().auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session) throw new ApiError(401, "unauthenticated", "Sessiya muddati tugagan. Qayta kiring.");
  return asApp(data.session);
}

/** Student login: e-mail or candidate ID (MM-26-000123). */
async function studentEmail(login: string): Promise<string | null> {
  const l = login.trim();
  if (l.includes("@")) return l.toLowerCase();
  const r = must(await sb().from(T.profiles).select("doc").eq("candidate_id", l.toUpperCase()).maybeSingle(), "profile by candidate id");
  return r ? ((r.doc as Profile).email ?? null) : null;
}

async function activeStudent(uid: string): Promise<Profile> {
  const p = await getProfile(uid);
  if (!p) throw new ApiError(409, "profile_required", "Avval saytda profilingizni to‘ldiring.");
  if (p.status !== "active") throw new ApiError(403, "suspended", "Hisob bloklangan. Administrator bilan bog‘laning.");
  return p;
}

export async function loginStudent(login: string, password: string): Promise<{ session: AppSession; name: string }> {
  const email = await studentEmail(login);
  if (!email) throw new ApiError(401, "bad_credentials", "Login yoki parol noto‘g‘ri.");
  const s = await passwordGrant(email, password);
  const p = await activeStudent(s.user.id);
  return { session: asApp(s), name: fullName(p) };
}

export async function loginTeacher(login: string, password: string): Promise<{ session: AppSession; name: string }> {
  const row = must(await sb().from("teachers").select("*").eq("login", login.trim().toLowerCase()).maybeSingle(), "teacher by login") as TeacherRow | null;
  if (!row) throw new ApiError(401, "bad_credentials", "Login yoki parol noto‘g‘ri.");
  if (!row.active) throw new ApiError(403, "suspended", "Hisobingiz o‘chirilgan. Administrator bilan bog‘laning.");
  const s = await passwordGrant(teacherEmail(row.login), password);
  return { session: asApp(s), name: `${row.first_name} ${row.last_name}` };
}

/** Parent login: checks the child's credentials, then hands out a read-only parent token. */
export async function loginParent(login: string, password: string): Promise<{ token: string; expiresAt: number; childName: string }> {
  const email = await studentEmail(login);
  if (!email) throw new ApiError(401, "bad_credentials", "Farzandingiz logini yoki paroli noto‘g‘ri.");
  let s: Session;
  try {
    s = await passwordGrant(email, password);
  } catch (e) {
    if (e instanceof ApiError && e.code === "bad_credentials") throw new ApiError(401, "bad_credentials", "Farzandingiz logini yoki paroli noto‘g‘ri.");
    throw e;
  }
  const p = await activeStudent(s.user.id);
  // The child's session is not returned and is ended right away.
  await sb().auth.admin.signOut(s.access_token, "local").catch(() => undefined);
  const { token, exp } = signParentToken(s.user.id);
  return { token, expiresAt: exp, childName: fullName(p) };
}

/* ---------------------------------------------------------- parent tokens */

const PARENT_DAYS = 30;

function parentKey(): Buffer {
  const s = process.env.ADMIN_SESSION_SECRET;
  if (!s || s.length < 32) throw new ApiError(503, "not_configured", "Server sozlanmagan (ADMIN_SESSION_SECRET).");
  return createHmac("sha256", s).update("milliy-mock/parent-token/v1").digest();
}

export function signParentToken(childId: string, now = Date.now(), key = parentKey()): { token: string; exp: number } {
  const exp = now + PARENT_DAYS * 86_400_000;
  const payload = Buffer.from(JSON.stringify({ c: childId, exp, n: randomBytes(6).toString("hex") })).toString("base64url");
  const sig = createHmac("sha256", key).update(payload).digest("base64url");
  return { token: `p1.${payload}.${sig}`, exp };
}

export function verifyParentToken(token: string, now = Date.now(), key = parentKey()): string | null {
  const [v, payload, sig] = token.split(".");
  if (v !== "p1" || !payload || !sig) return null;
  const want = createHmac("sha256", key).update(payload).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const { c, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { c: string; exp: number };
    return typeof c === "string" && typeof exp === "number" && exp > now ? c : null;
  } catch {
    return null;
  }
}

export function requireParent(req: Request): string {
  const h = req.headers.get("authorization") ?? "";
  const child = h.startsWith("Bearer p1.") ? verifyParentToken(h.slice(7)) : null;
  if (!child) throw new ApiError(401, "unauthenticated", "Qayta kiring.");
  return child;
}

/* ------------------------------------------------------------- teachers */

export interface TeacherRow {
  user_id: string;
  login: string;
  first_name: string;
  last_name: string;
  subject: string | null;
  phone: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export const newPassword = () => makePassword(randomBytes(10));

/** Bearer user must be an active teacher. */
export async function requireTeacher(req: Request): Promise<TeacherRow> {
  const h = req.headers.get("authorization") ?? "";
  if (!h.startsWith("Bearer ") || h.startsWith("Bearer p1.")) throw new ApiError(401, "unauthenticated", "Avval tizimga kiring.");
  const { data, error } = await sb().auth.getUser(h.slice(7));
  if (error || !data.user) throw new ApiError(401, "unauthenticated", "Sessiya muddati tugagan. Qayta kiring.");
  const row = must(await sb().from("teachers").select("*").eq("user_id", data.user.id).maybeSingle(), "teacher") as TeacherRow | null;
  if (!row) throw new ApiError(403, "not_teacher", "Bu hisob o‘qituvchi hisobi emas.");
  if (!row.active) throw new ApiError(403, "suspended", "Hisobingiz o‘chirilgan.");
  return row;
}

export async function assertTeachesGroup(teacherId: string, groupId: string): Promise<GroupRow> {
  const g = must(await sb().from("school_groups").select("*").eq("id", groupId).maybeSingle(), "group") as GroupRow | null;
  if (!g || g.teacher_id !== teacherId) throw new ApiError(404, "not_found", "Guruh topilmadi.");
  return g;
}

/* ---------------------------------------------------------------- groups */

export interface GroupRow {
  id: string;
  name: string;
  subject: string | null;
  teacher_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

interface ResultRow {
  id: string;
  group_id: string;
  student_id: string;
  week_start: string;
  title: string;
  score: number | string;
  max_score: number | string;
  note: string | null;
  created_at: string;
}

interface LessonRow {
  id: string;
  group_id: string;
  title: string;
  body: string | null;
  kind: "video" | "file" | "link" | "text" | "test";
  url: string | null;
  storage_path: string | null;
  file_name: string | null;
  mime: string | null;
  size_bytes: number | null;
  solution_path: string | null;
  solution_name: string | null;
  solution_mime: string | null;
  solution_text: string | null;
  created_at: string;
}

export const fullName = (p: Pick<Profile, "firstName" | "lastName" | "email">) => `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() || p.email;

function toResult(r: ResultRow, groups: Map<string, GroupRow>): WeeklyResult {
  const score = Number(r.score), max = Number(r.max_score);
  return { id: r.id, groupId: r.group_id, groupName: groups.get(r.group_id)?.name ?? "", weekStart: r.week_start, title: r.title, score, maxScore: max, percent: pct(score, max), note: r.note };
}

export interface LessonOut {
  id: string;
  groupId: string;
  groupName: string;
  title: string;
  body: string | null;
  kind: LessonRow["kind"];
  url: string | null;
  hasFile: boolean;
  fileName: string | null;
  mime: string | null;
  size: number | null;
  hasSolution: boolean;
  solutionName: string | null;
  solutionText: string | null;
  createdAt: string;
}

const toLesson = (l: LessonRow, groups: Map<string, GroupRow>): LessonOut => ({
  id: l.id,
  groupId: l.group_id,
  groupName: groups.get(l.group_id)?.name ?? "",
  title: l.title,
  body: l.body,
  kind: l.kind,
  url: l.url,
  hasFile: !!l.storage_path,
  fileName: l.file_name,
  mime: l.mime,
  size: l.size_bytes,
  hasSolution: !!l.solution_path,
  solutionName: l.solution_name,
  solutionText: l.solution_text,
  createdAt: l.created_at,
});

async function teacherNames(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = must(await sb().from("teachers").select("user_id, first_name, last_name").in("user_id", ids), "teacher names") as Pick<TeacherRow, "user_id" | "first_name" | "last_name">[];
  return new Map(rows.map((t) => [t.user_id, `${t.first_name} ${t.last_name}`]));
}

async function groupsOfStudent(uid: string): Promise<GroupRow[]> {
  const mem = must(await sb().from("group_students").select("group_id").eq("user_id", uid), "memberships") as { group_id: string }[];
  if (!mem.length) return [];
  return must(await sb().from("school_groups").select("*").in("id", mem.map((m) => m.group_id)), "groups") as GroupRow[];
}

async function resultsOfStudent(uid: string, groups: GroupRow[], limit = 200): Promise<WeeklyResult[]> {
  const gm = new Map(groups.map((g) => [g.id, g]));
  const rows = must(await sb().from("weekly_results").select("*").eq("student_id", uid).order("week_start", { ascending: false }).limit(limit), "results") as ResultRow[];
  // Results of groups the student has since left are still theirs to see.
  return rows.map((r) => toResult(r, gm));
}

/** Published full mocks of a student (for the A+ path). */
export async function mockScores(uid: string): Promise<MockScore[]> {
  const rows = must(await sb().from(T.attempts).select("doc").eq("user_id", uid).eq("status", "published").order("created_ms", { ascending: false }).limit(200), "attempts") as { doc: Attempt }[];
  return rows
    .map((r) => r.doc)
    .filter((a) => a.mode === "full" && a.grading?.summary)
    .map((a) => ({ subjectCode: a.subjectCode, title: a.materialTitle, percent: Math.round(a.grading!.summary.percent * 10) / 10, score: a.grading!.summary.score, max: a.grading!.summary.max, at: a.publishedAt ?? a.createdAt }));
}

/* ------------------------------------------------------------ dashboards */

export async function studentDashboard(uid: string) {
  const profile = await activeStudent(uid);
  const groups = await groupsOfStudent(uid);
  const gm = new Map(groups.map((g) => [g.id, g]));
  const [results, lessons, names, mocks, access, reviews] = await Promise.all([
    resultsOfStudent(uid, groups),
    groups.length
      ? (must(await sb().from("group_lessons").select("*").in("group_id", groups.map((g) => g.id)).order("created_at", { ascending: false }).limit(100), "lessons") as LessonRow[])
      : Promise.resolve([] as LessonRow[]),
    teacherNames(groups.map((g) => g.teacher_id).filter((x): x is string => !!x)),
    mockScores(uid),
    accessFor(uid),
    reviewsFor({ student: uid }, gm),
  ]);
  return {
    me: { name: fullName(profile), candidateId: profile.candidateId, firstName: profile.firstName },
    groups: groups.map((g) => ({ id: g.id, name: g.name, subject: g.subject, teacher: g.teacher_id ? (names.get(g.teacher_id) ?? null) : null })),
    results,
    lessons: lessons.map((l) => toLesson(l, gm)),
    labs: access.labs,
    aPlus: aPlusPath(mocks, results, true),
    reviews,
    /** localStorage key the website uses for its Supabase session (lets the app open the 3D labs signed in). */
    webStorageKey: webStorageKey(),
  };
}

/** What a parent sees: weekly results only (no lessons, no account actions). */
export async function parentDashboard(childId: string) {
  const profile = await activeStudent(childId);
  const groups = await groupsOfStudent(childId);
  const [results, names, mocks] = await Promise.all([resultsOfStudent(childId, groups), teacherNames(groups.map((g) => g.teacher_id).filter((x): x is string => !!x)), mockScores(childId)]);
  return {
    child: { name: fullName(profile), candidateId: profile.candidateId, firstName: profile.firstName },
    groups: groups.map((g) => ({ id: g.id, name: g.name, subject: g.subject, teacher: g.teacher_id ? (names.get(g.teacher_id) ?? null) : null })),
    results,
    mocks: mocks.slice(0, 20),
  };
}

export async function teacherDashboard(t: TeacherRow) {
  const groups = must(await sb().from("school_groups").select("*").eq("teacher_id", t.user_id).order("name"), "teacher groups") as GroupRow[];
  const ids = groups.map((g) => g.id);
  const members = ids.length ? (must(await sb().from("group_students").select("group_id, user_id").in("group_id", ids), "members") as { group_id: string; user_id: string }[]) : [];
  const profiles = await profilesOf([...new Set(members.map((m) => m.user_id))]);
  return {
    me: { name: `${t.first_name} ${t.last_name}`, login: t.login, subject: t.subject },
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      subject: g.subject,
      note: g.note,
      students: members
        .filter((m) => m.group_id === g.id)
        .map((m) => profiles.get(m.user_id))
        .filter((p): p is Profile => !!p)
        .map((p) => ({ id: p.uid, name: fullName(p), candidateId: p.candidateId }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })),
  };
}

export async function teacherGroupDetail(t: TeacherRow, groupId: string) {
  const g = await assertTeachesGroup(t.user_id, groupId);
  const gm = new Map([[g.id, g]]);
  const [results, lessons, reviews] = await Promise.all([
    sb().from("weekly_results").select("*").eq("group_id", g.id).order("week_start", { ascending: false }).limit(1000),
    sb().from("group_lessons").select("*").eq("group_id", g.id).order("created_at", { ascending: false }).limit(200),
    reviewsFor({ group: g.id }, gm),
  ]);
  return {
    reviews,
    results: ((must(results, "group results") ?? []) as ResultRow[]).map((r) => ({ ...toResult(r, gm), studentId: r.student_id })),
    lessons: ((must(lessons, "group lessons") ?? []) as LessonRow[]).map((l) => toLesson(l, gm)),
  };
}

export async function profilesOf(ids: string[]): Promise<Map<string, Profile>> {
  if (!ids.length) return new Map();
  const out = new Map<string, Profile>();
  for (let i = 0; i < ids.length; i += 200) {
    const rows = must(await sb().from(T.profiles).select("id, doc").in("id", ids.slice(i, i + 200)), "profiles") as { id: string; doc: Profile }[];
    for (const r of rows) out.set(r.id, { ...r.doc, uid: r.id });
  }
  return out;
}

/** Signed link for an uploaded lesson file — only for group members and the group's teacher. */
export async function lessonFileUrl(lessonId: string, viewer: { student?: string; teacher?: string }, part: "file" | "solution" = "file"): Promise<string> {
  const l = must(await sb().from("group_lessons").select("*").eq("id", lessonId).maybeSingle(), "lesson") as LessonRow | null;
  if (!l) throw new ApiError(404, "not_found", "Dars topilmadi.");
  let allowed = false;
  if (viewer.teacher) {
    const g = must(await sb().from("school_groups").select("teacher_id").eq("id", l.group_id).maybeSingle(), "lesson group") as { teacher_id: string | null } | null;
    allowed = g?.teacher_id === viewer.teacher;
  }
  if (!allowed && viewer.student) {
    const m = must(await sb().from("group_students").select("user_id").eq("group_id", l.group_id).eq("user_id", viewer.student).maybeSingle(), "lesson member");
    allowed = !!m;
  }
  if (!allowed) throw new ApiError(404, "not_found", "Dars topilmadi.");
  if (part === "solution") {
    if (l.solution_path) return readUrl(LESSON_BUCKET, l.solution_path, 180);
    throw new ApiError(404, "no_file", "Yechim fayli yo‘q.");
  }
  if (l.storage_path) return readUrl(LESSON_BUCKET, l.storage_path, 180);
  if (l.url) return l.url;
  throw new ApiError(404, "no_file", "Bu darsda fayl yo‘q.");
}

/* -------------------------------------------------------- answer reviews */

export interface ReviewItem {
  q: string;
  ok: boolean;
  correct: string | null;
  note: string | null;
  image: string | null;
}

interface ReviewRow {
  id: string;
  group_id: string;
  student_id: string;
  title: string;
  sheets: string[];
  items: ReviewItem[];
  created_at: string;
}

/** Signs many private storage paths at once (1 h). */
export async function signPaths(paths: string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(paths.filter(Boolean))];
  if (!uniq.length) return new Map();
  const { data, error } = await sb().storage.from(LESSON_BUCKET).createSignedUrls(uniq, 3600);
  if (error) console.error("[school] sign urls", error);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

/** Answer reviews with signed image links, for one student or one group. */
export async function reviewsFor(by: { student?: string; group?: string }, groups: Map<string, GroupRow>) {
  let q = sb().from("answer_reviews").select("*").order("created_at", { ascending: false }).limit(100);
  q = by.student ? q.eq("student_id", by.student) : q.eq("group_id", by.group!);
  const rows = (must(await q, "reviews") ?? []) as ReviewRow[];
  const urls = await signPaths(rows.flatMap((r) => [...r.sheets, ...r.items.map((i) => i.image ?? "")]));
  return rows.map((r) => {
    const wrong = r.items.filter((i) => !i.ok).length;
    return {
      id: r.id,
      groupId: r.group_id,
      groupName: groups.get(r.group_id)?.name ?? "",
      studentId: r.student_id,
      title: r.title,
      sheets: r.sheets.map((p) => urls.get(p)).filter((u): u is string => !!u),
      items: r.items.map((i) => ({ q: i.q, ok: i.ok, correct: i.correct, note: i.note, image: i.image ? (urls.get(i.image) ?? null) : null })),
      correct: r.items.length - wrong,
      wrong,
      createdAt: r.created_at,
    };
  });
}
