/*
 * AI-checked answer sheets: building the prompt, reading the AI's reply and grading it against
 * the answer key on the server (the key is never sent to the AI or to any app). No I/O.
 */

export const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

/** "acb d" / "A,C,B,D" / "1A 2C 3B" → ["A","C","B","D"]. */
export function parseKey(raw: string): string[] {
  const t = raw.toUpperCase().replace(/\d+\s*[).:-]?\s*/g, " ");
  return [...t].filter((c) => /[A-F]/.test(c));
}

export function sheetPrompt(variants: number, questions: number[]): string {
  return [
    "Rasmda o‘quvchining test javoblar varaqasi. Uni diqqat bilan o‘qi.",
    variants > 1 ? `Avval varaqda yozilgan yoki belgilangan VARIANT raqamini aniqla (1–${variants}). Topilmasa variant: null.` : "Testda faqat 1 ta variant bor.",
    `Har bir savol uchun o‘quvchi belgilagan javob harfini yoz (A–F). Savollar soni: ${variants > 1 ? questions.map((n, i) => `${i + 1}-variantda ${n}`).join(", ") : questions[0]}.`,
    "Belgilanmagan yoki o‘qib bo‘lmaydigan savolga \"\" yoz; bir nechta belgilangan bo‘lsa \"X\".",
    'Javobni FAQAT JSON qilib ber: {"variant":1,"answers":["A","C","","B"]}',
  ].join("\n");
}

export interface AiSheet {
  variant: number | null;
  answers: string[];
}

export function parseAiSheet(text: string): AiSheet | null {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  try {
    const o = JSON.parse(text.slice(s, e + 1)) as { variant?: unknown; answers?: unknown };
    if (!Array.isArray(o.answers)) return null;
    const v = typeof o.variant === "number" ? o.variant : typeof o.variant === "string" && /^\d$/.test(o.variant.trim()) ? Number(o.variant) : null;
    return { variant: v, answers: o.answers.map((a) => String(a ?? "").trim().toUpperCase().slice(0, 1)) };
  } catch {
    return null;
  }
}

export interface Graded {
  variant: number;
  correct: number;
  total: number;
  items: { q: number; given: string; right: string; ok: boolean }[];
}

/** Grades the AI's reading against the key of the detected variant (variant 1 when there is only one). */
export function gradeSheet(keys: string[][], sheet: AiSheet): Graded | { error: string } {
  const v = keys.length === 1 ? 1 : sheet.variant;
  if (!v || v < 1 || v > keys.length) return { error: "Varaqda variant raqami aniqlanmadi. Rasmni aniqroq oling yoki variantni yozib qo‘ying." };
  const key = keys[v - 1];
  const items = key.map((right, i) => {
    const given = sheet.answers[i] ?? "";
    return { q: i + 1, given, right, ok: given === right };
  });
  return { variant: v, correct: items.filter((x) => x.ok).length, total: key.length, items };
}
