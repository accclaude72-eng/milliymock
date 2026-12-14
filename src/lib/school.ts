/*
 * Pure helpers shared by the school API (teachers, groups, weekly results), the web panels
 * and the tests. No I/O here.
 */

/* ------------------------------------------------------------------ logins */

const TRANSLIT: Record<string, string> = { "o‘": "o", "g‘": "g", "o'": "o", "g'": "g", sh: "sh", ch: "ch", "ʻ": "", "’": "", "'": "", "‘": "" };
const CYR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "s", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h",
};

/** "Dilnoza", "O‘rinova" → "dilnoza.orinova" (latin, lower-case, 3–32 chars). */
export function loginBase(first: string, last: string): string {
  const clean = (s: string) => {
    let t = s.normalize("NFKC").toLowerCase();
    for (const [k, v] of Object.entries(TRANSLIT)) t = t.split(k).join(v);
    t = [...t].map((c) => CYR[c] ?? c).join("");
    return t.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");
  };
  const base = [clean(first), clean(last)].filter(Boolean).join(".").slice(0, 32);
  return base.length >= 3 ? base : `oqituvchi${base}`.slice(0, 32);
}

/** Next free login: base, base2, base3… */
export function uniqueLogin(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  for (let i = 2; i < 10_000; i++) if (!set.has(`${base}${i}`)) return `${base}${i}`;
  throw new Error("no free login");
}

/** Synthetic auth e-mail behind a teacher login (never shown, no mail is sent to it). */
export const teacherEmail = (login: string) => `${login}@oqituvchi.milliymock.vercel.app`;

const PW_LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const PW_DIGITS = "23456789";

/** Readable random password (no 0/O/1/l/I): 4 letters, 4 digits, 2 letters → e.g. "kPwa-4827-Tm". */
export function makePassword(random: Uint8Array): string {
  if (random.length < 10) throw new Error("need 10 random bytes");
  const pick = (alpha: string, b: number) => alpha[b % alpha.length];
  const r = [...random];
  const a = r.slice(0, 4).map((b) => pick(PW_LETTERS, b)).join("");
  const d = r.slice(4, 8).map((b) => pick(PW_DIGITS, b)).join("");
  const e = r.slice(8, 10).map((b) => pick(PW_LETTERS, b)).join("");
  return `${a}-${d}-${e}`;
}

/* ------------------------------------------------------------ short logins */

/** Latin letters of a name ("O‘rinova" → "orinova"), same rules as loginBase. */
export function nameSlug(s: string): string {
  return loginBase(s, "").replace(/^oqituvchi/, "").replace(/\./g, "");
}

/**
 * Short login from a first name: students "dilnoza482", teachers "t.dilnoza42".
 * The digits come from `random`; callers retry with fresh bytes when the login is taken.
 */
export function shortLogin(first: string, last: string, role: "student" | "teacher" | "assistant", random: Uint8Array, long = false): string {
  const a = nameSlug(first) || nameSlug(last) || "user";
  if (role === "student") {
    // Students type it on a phone: up to 5 letters of the first name + 2 digits ("ali27", "dilno48").
    // `long` (after a clash) adds a third digit; very short names always get 3 so the login has 4+ chars.
    const head = a.slice(0, 5);
    const n = long || head.length < 2 ? 3 : 2;
    return head + [...random.slice(0, n)].map((x) => String(x % 10)).join("");
  }
  const b = nameSlug(last).slice(0, 1);
  const head = `${a.slice(0, 8)}${b}`;
  const n = 2;
  const digits = [...random.slice(0, n)].map((x) => String(x % 10)).join("");
  return `${role === "teacher" ? "t." : role === "assistant" ? "a." : ""}${head}${digits}`;
}

const SHORT_LETTERS = "abcdefghjkmnpqrstuvwxyz";
const SHORT_DIGITS = "23456789";

/** Short readable password: 3 letters + 3 digits, e.g. "kmr482" (no 0/o/1/l/i). Teachers and assistants. */
export function shortPassword(random: Uint8Array): string {
  if (random.length < 6) throw new Error("need 6 random bytes");
  const r = [...random];
  return r.slice(0, 3).map((b) => SHORT_LETTERS[b % SHORT_LETTERS.length]).join("") + r.slice(3, 6).map((b) => SHORT_DIGITS[b % SHORT_DIGITS.length]).join("");
}

/** Student password: 6 digits — quickest to type on a phone keypad (6 is the sign-in minimum). */
export function studentPassword(random: Uint8Array): string {
  if (random.length < 6) throw new Error("need 6 random bytes");
  return [...random.slice(0, 6)].map((b) => String(b % 10)).join("");
}

/** Synthetic auth e-mail behind a generated student login (never shown, no mail is sent to it). */
export const studentEmail = (login: string) => `${login}@oquvchi.milliymock.vercel.app`;

/** Synthetic auth e-mail behind an assistant login. */
export const assistantEmail = (login: string) => `${login}@assistent.milliymock.vercel.app`;

/** True for logins made by shortLogin (not an e-mail and not a candidate ID). */
export const isShortLogin = (l: string) => /^(t\.)?[a-z0-9]{4,22}$/.test(l);

/* ------------------------------------------------------------------- weeks */

/** ISO date (YYYY-MM-DD) of the Monday of the week containing `d` (UTC). */
export function mondayOf(d: Date | string | number): string {
  const t = new Date(typeof d === "string" ? `${d.slice(0, 10)}T00:00:00Z` : d);
  const day = (t.getUTCDay() + 6) % 7; // Monday = 0
  const m = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - day));
  return m.toISOString().slice(0, 10);
}

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

/** "2026-12-07" → "7–13 dekabr" (or "28 dekabr – 3 yanvar"). */
export function weekLabel(monday: string): string {
  const a = new Date(`${monday}T00:00:00Z`);
  const b = new Date(a.getTime() + 6 * 86_400_000);
  const da = a.getUTCDate(), db = b.getUTCDate();
  return a.getUTCMonth() === b.getUTCMonth() ? `${da}–${db} ${MONTHS[b.getUTCMonth()]}` : `${da} ${MONTHS[a.getUTCMonth()]} – ${db} ${MONTHS[b.getUTCMonth()]}`;
}

/* ----------------------------------------------------------------- results */

export interface WeeklyResult {
  id: string;
  groupId: string;
  groupName: string;
  weekStart: string;
  title: string;
  score: number;
  maxScore: number;
  percent: number;
  note: string | null;
}

export const pct = (score: number, max: number) => (max > 0 ? Math.round((score / max) * 1000) / 10 : 0);

export interface WeekPoint {
  weekStart: string;
  label: string;
  percent: number;
  count: number;
}

/** Average percent per week, oldest first. */
export function weeklySeries(results: Pick<WeeklyResult, "weekStart" | "percent">[]): WeekPoint[] {
  const by = new Map<string, number[]>();
  for (const r of results) by.set(r.weekStart, [...(by.get(r.weekStart) ?? []), r.percent]);
  return [...by.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([w, xs]) => ({ weekStart: w, label: weekLabel(w), percent: Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10, count: xs.length }));
}

export interface ResultSummary {
  average: number | null;
  last: number | null;
  change: number | null;
  best: number | null;
  tests: number;
  trend: "up" | "down" | "flat" | "none";
}

/** Headline numbers for a student/parent dashboard. */
export function summarizeResults(results: Pick<WeeklyResult, "weekStart" | "percent">[]): ResultSummary {
  const s = weeklySeries(results);
  if (!s.length) return { average: null, last: null, change: null, best: null, tests: 0, trend: "none" };
  const avg = Math.round((results.reduce((a, r) => a + r.percent, 0) / results.length) * 10) / 10;
  const last = s[s.length - 1].percent;
  const prev = s.length > 1 ? s[s.length - 2].percent : null;
  const change = prev === null ? null : Math.round((last - prev) * 10) / 10;
  const trend = change === null ? "flat" : change > 2 ? "up" : change < -2 ? "down" : "flat";
  return { average: avg, last, change, best: Math.max(...results.map((r) => r.percent)), tests: results.length, trend };
}

/* -------------------------------------------------------------- A+ pathway */

export const A_PLUS = 95;
export const A_LEVEL = 85;

export interface MockScore {
  subjectCode: string;
  title: string;
  percent: number;
  score: number;
  max: number;
  at: number;
}

export interface SubjectPath {
  subjectCode: string;
  mocks: number;
  best: MockScore;
  last: MockScore;
  /** Raw points still missing on the best attempt to reach 95 %. */
  pointsToAPlus: number;
  stage: "A+" | "A" | "B" | "C" | "D";
}

export interface APlusStep {
  id: "profile" | "mocks" | "a" | "aplus" | "weekly";
  title: string;
  detail: string;
  done: boolean;
  progress: number; // 0..1
}

export interface APlusPath {
  steps: APlusStep[];
  subjects: SubjectPath[];
  earned: boolean;
  progress: number; // 0..1, overall
  nextHint: string;
}

const stageOf = (p: number): SubjectPath["stage"] => (p >= A_PLUS ? "A+" : p >= A_LEVEL ? "A" : p >= 70 ? "B" : p >= 50 ? "C" : "D");

/**
 * The road to an A+ certificate: a published full mock at 95 %+ earns it.
 * Steps before that are milestones that show the student how close they are.
 */
export function aPlusPath(mocks: MockScore[], weekly: Pick<WeeklyResult, "weekStart" | "percent">[], hasProfile = true): APlusPath {
  const bySubject = new Map<string, MockScore[]>();
  for (const m of mocks) bySubject.set(m.subjectCode, [...(bySubject.get(m.subjectCode) ?? []), m]);
  const subjects: SubjectPath[] = [...bySubject.entries()]
    .map(([code, xs]) => {
      const sorted = [...xs].sort((a, b) => a.at - b.at);
      const best = xs.reduce((a, b) => (b.percent > a.percent ? b : a));
      return { subjectCode: code, mocks: xs.length, best, last: sorted[sorted.length - 1], pointsToAPlus: Math.max(0, Math.ceil((A_PLUS / 100) * best.max - best.score - 1e-9)), stage: stageOf(best.percent) };
    })
    .sort((a, b) => b.best.percent - a.best.percent);

  const top = subjects[0]?.best.percent ?? 0;
  const recent = weeklySeries(weekly).slice(-4);
  const weeklyAvg = recent.length ? recent.reduce((s, w) => s + w.percent, 0) / recent.length : null;

  const steps: APlusStep[] = [
    { id: "profile", title: "Profilni to‘ldirish", detail: "Ism, familiya va maktab ma’lumotlari sertifikatga yoziladi.", done: hasProfile, progress: hasProfile ? 1 : 0 },
    { id: "mocks", title: "3 ta to‘liq mock topshirish", detail: `${Math.min(mocks.length, 3)} / 3 ta to‘liq variant topshirildi.`, done: mocks.length >= 3, progress: Math.min(1, mocks.length / 3) },
    { id: "a", title: `A darajasi (${A_LEVEL}%+)`, detail: top ? `Eng yaxshi natijangiz: ${top}%.` : "Hali to‘liq mock natijasi yo‘q.", done: top >= A_LEVEL, progress: Math.min(1, top / A_LEVEL) },
    {
      id: "weekly",
      title: "Haftalik testlarda barqarorlik (90%+)",
      detail: weeklyAvg === null ? "Guruhingizdagi haftalik testlar shu yerda hisoblanadi." : `So‘nggi ${recent.length} hafta o‘rtachasi: ${Math.round(weeklyAvg * 10) / 10}%.`,
      done: weeklyAvg !== null && weeklyAvg >= 90,
      progress: weeklyAvg === null ? 0 : Math.min(1, weeklyAvg / 90),
    },
    { id: "aplus", title: `A+ sertifikat (${A_PLUS}%+)`, detail: "E’lon qilingan to‘liq mockda 95% va undan yuqori natija A+ sertifikat beradi.", done: top >= A_PLUS, progress: Math.min(1, top / A_PLUS) },
  ];
  const earned = top >= A_PLUS;
  const progress = Math.round((steps.reduce((s, x) => s + x.progress, 0) / steps.length) * 100) / 100;
  const lead = subjects[0];
  const nextHint = earned
    ? "Tabriklaymiz! A+ sertifikatingizni kabinetdagi natijalar bo‘limidan yuklab oling."
    : !mocks.length
      ? "Birinchi to‘liq mock imtihonni topshiring — yo‘l xaritangiz shundan boshlanadi."
      : lead
        ? `A+ uchun eng yaxshi natijangizga yana ${lead.pointsToAPlus} ball kerak. Xatolar daftarini ko‘rib chiqing va yana bir variant ishlang.`
        : "Yana bir to‘liq mock topshiring.";
  return { steps, subjects, earned, progress, nextHint };
}
