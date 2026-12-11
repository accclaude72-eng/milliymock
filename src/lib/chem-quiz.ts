/*
 * Hourly chemistry quiz: pure helpers (prompt, parsing the AI answer, slots, streaks). No I/O.
 */

export interface QuizItem {
  topic: "organik" | "aralash";
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

/** Start of the hour (UTC ISO) that `t` falls in. */
export function slotOf(t: number | Date = Date.now()): string {
  const d = new Date(t);
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString();
}

const ORGANIC = [
  "alkanlar va izomeriya", "alkenlar va qo‘shilish reaksiyalari", "alkinlar", "arenlar (benzol)", "spirtlar", "fenollar",
  "aldegid va ketonlar", "karbon kislotalar", "murakkab efirlar va yog‘lar", "uglevodlar", "aminlar va aminokislotalar",
  "oqsillar", "polimerlar", "galogenli hosilalar", "organik moddalarni yonish masalalari", "IUPAC nomenklatura",
];
const MIXED = [
  "eritmalar konsentratsiyasi", "oksidlanish-qaytarilish", "kimyoviy muvozanat", "reaksiya tezligi", "elektroliz",
  "gidroliz", "atom tuzilishi", "kimyoviy bog‘lanish", "gaz qonunlari", "termokimyo", "metallar", "galogenlar",
];

/** Topics for one slot: 3 organic + 2 mixed, rotating so consecutive hours differ. */
export function slotTopics(slot: string): { organic: string[]; mixed: string[] } {
  const h = Math.floor(new Date(slot).getTime() / 3_600_000);
  const pick = (xs: string[], n: number, step: number) => Array.from({ length: n }, (_, i) => xs[(h * step + i * 5) % xs.length]);
  return { organic: pick(ORGANIC, 3, 3), mixed: pick(MIXED, 2, 2) };
}

export function quizPrompt(slot: string): string {
  const t = slotTopics(slot);
  return [
    "Kimyo bo‘yicha 5 ta yangi test savoli tuz (milliy sertifikat / DTM darajasi, o‘rtacha va qiyin).",
    `1–3-savollar ORGANIK kimyo: ${t.organic.join("; ")}.`,
    `4–5-savollar ARALASH (noorganik + organik, hisoblash masalasi bo‘lishi mumkin): ${t.mixed.join("; ")}.`,
    "Har bir savolda aniq 4 ta variant, faqat bittasi to‘g‘ri. To‘g‘ri javob o‘rnini aralashtir.",
    "Yechim (explanation) 1–3 gapda: nega aynan shu javob to‘g‘ri.",
    'Javobni FAQAT JSON massiv sifatida ber, boshqa hech narsa yozma: [{"topic":"organik","question":"...","options":["...","...","...","..."],"answer":0,"explanation":"..."}]',
    'topic qiymati faqat "organik" yoki "aralash"; answer — to‘g‘ri variant indeksi (0–3).',
  ].join("\n");
}

const LETTER: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };

/** Reads the agent's answer (may be wrapped in ``` fences or extra text). Returns only valid items, max 5. */
export function parseQuiz(text: string): QuizItem[] {
  const s = text.indexOf("[");
  const e = text.lastIndexOf("]");
  if (s < 0 || e <= s) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(s, e + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const out: QuizItem[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const question = typeof o.question === "string" ? o.question.trim() : "";
    const options = Array.isArray(o.options) ? o.options.map((x) => String(x ?? "").trim().replace(/^[A-Da-d][).]\s*/, "")) : [];
    const ans = typeof o.answer === "number" ? o.answer : typeof o.answer === "string" ? (LETTER[o.answer.trim().toLowerCase()] ?? Number(o.answer)) : NaN;
    if (question.length < 5 || question.length > 1500 || options.length !== 4 || options.some((x) => !x || x.length > 400)) continue;
    if (!Number.isInteger(ans) || ans < 0 || ans > 3) continue;
    if (new Set(options.map((x) => x.toLowerCase())).size !== 4) continue;
    const topic = o.topic === "aralash" ? "aralash" : out.length >= 3 && o.topic !== "organik" ? "aralash" : "organik";
    out.push({ topic, question, options, answer: ans, explanation: typeof o.explanation === "string" ? o.explanation.trim().slice(0, 3000) : "" });
    if (out.length === 5) break;
  }
  return out;
}

/** Consecutive days (Tashkent dates, newest first allowed in any order) ending today or yesterday. */
export function dayStreak(days: string[], today: string): number {
  const set = new Set(days);
  const prev = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  let d = set.has(today) ? today : prev(today);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = prev(d);
  }
  return n;
}

/** Points for a set of answers: 10 per correct, +10 bonus for a perfect hour (5/5). */
export function quizPoints(rows: { slot: string; correct: boolean }[]): number {
  const bySlot = new Map<string, number>();
  let pts = 0;
  for (const r of rows) {
    if (!r.correct) continue;
    pts += 10;
    bySlot.set(r.slot, (bySlot.get(r.slot) ?? 0) + 1);
  }
  for (const n of bySlot.values()) if (n >= 5) pts += 10;
  return pts;
}
