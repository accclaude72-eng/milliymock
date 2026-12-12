/*
 * From OMR marks to a graded sheet. Answer per slot: a letter, "-" (blank), "*" (several marks or a
 * crossed-out answer — always wrong) or "?" (doubtful: a person must decide before saving). Pure.
 */
import { slotsOf, type TestSpec } from "./layout";
import type { decideAll } from "./reader";

export interface SheetRead {
  /** 4-digit student number from the ID bubbles ("?" in a doubtful digit). */
  id: string;
  idOk: boolean;
  variant: number | null;
  answers: string[];
  /** Written task scores by task number; null = not filled or doubtful. */
  written: Record<string, number | null>;
  flags: string[];
}

export function interpret(A: ReturnType<typeof decideAll>, T: TestSpec): SheetRead {
  const X = slotsOf(T);
  const out: SheetRead = { id: "", idOk: true, variant: null, answers: [], written: {}, flags: [] };
  for (let r = 0; r < 4; r++) {
    const t = A[`id${r}`];
    if (t && t.mark.length === 1 && !"?*-".includes(t.mark)) out.id += t.mark;
    else {
      out.id += "?";
      out.idOk = false;
    }
  }
  if (T.nv > 1) {
    const n = parseInt((A.var ?? { mark: "?" }).mark, 10);
    out.variant = n >= 1 && n <= T.nv ? n : null;
    if (!out.variant) out.flags.push("Variant aniqlanmadi — tanlang");
  } else out.variant = 1;
  X.slots.forEach((s, i) => {
    let m = (A[`${s.ty === "S" ? "p" : "q"}${i + 1}`] ?? { mark: "?" }).mark;
    if (s.ty === "S" && m === "*") m = "?";
    out.answers.push(m);
    if (m === "*") out.flags.push(`${s.lab}: bir nechta belgi — xato hisoblanadi`);
    else if (m === "?") out.flags.push(`${s.lab}: shubhali — tekshiring`);
    else if (s.ty === "S" && m === "-") out.flags.push(`${s.lab}: o‘qituvchi belgilamagan`);
  });
  for (const w of X.wr) {
    const g = (n: string) => A[`w${w.q}${n}`] ?? { mark: "-" };
    const t = g("t");
    const u = g("u");
    const h = w.h ? g("h") : { mark: "-" };
    out.written[w.q] = null;
    if ([t, u, h].some((z) => z.mark === "?" || z.mark === "*")) {
      out.flags.push(`${w.q}-topshiriq bali shubhali — qo‘lda kiriting`);
      continue;
    }
    if (t.mark === "-" && u.mark === "-") {
      out.flags.push(`${w.q}-topshiriqqa ball qo‘yilmagan`);
      continue;
    }
    const v = (t.mark === "-" ? 0 : +t.mark) * 10 + (u.mark === "-" ? 0 : +u.mark) + (h.mark === "5" ? 0.5 : 0);
    if (v > w.m) {
      out.flags.push(`${w.q}-topshiriq: ${v} ball maksimaldan (${w.m}) katta — tekshiring`);
      continue;
    }
    out.written[w.q] = v;
  }
  return out;
}

export interface GradedItem {
  /** 0-based slot index. */
  i: number;
  lab: string;
  given: string;
  right: string;
  ok: boolean;
  /** A person changed the machine's verdict. */
  manual?: boolean;
}
export interface GradedSheet {
  items: GradedItem[];
  written: { q: number; score: number; max: number }[];
  correct: number;
  total: number;
  score: number;
  max: number;
}

/**
 * Grades answers against the key of the sheet's variant. `overrides[i]` = true/false is a reviewer's
 * own verdict for slot i. Throws when an answer is still "?" (doubtful) and has no verdict.
 */
export function gradeAnswers(T: TestSpec, key: string[], answers: string[], written: Record<string, number | null>, overrides: Record<string, boolean> = {}): GradedSheet {
  const X = slotsOf(T);
  if (key.length !== X.slots.length) throw new Error("Bu variant uchun kalit kiritilmagan.");
  const items = X.slots.map((s, i): GradedItem => {
    const given = (answers[i] ?? "-").toUpperCase();
    const right = key[i];
    const o = overrides[String(i)];
    if (given === "?" && o === undefined) throw new Error(`${s.lab}-savol shubhali: to‘g‘ri yoki xato ekanini belgilang.`);
    const auto = given.length === 1 && !"-*?".includes(given) && given === right;
    return { i, lab: s.lab, given, right, ok: o ?? auto, ...(o !== undefined && o !== auto ? { manual: true } : {}) };
  });
  const wr = X.wr.map((w) => {
    const v = written[String(w.q)];
    if (v === null || v === undefined || Number.isNaN(v)) throw new Error(`${w.q}-topshiriq (yozma) balini kiriting.`);
    if (v < 0 || v > w.m) throw new Error(`${w.q}-topshiriq: ball 0–${w.m} oralig‘ida bo‘lsin.`);
    return { q: w.q, score: Math.round(v * 2) / 2, max: w.m };
  });
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const score = r2(items.reduce((a, it) => a + (it.ok ? X.slots[it.i].p : 0), 0) + wr.reduce((a, w) => a + w.score, 0));
  const max = r2(X.slots.reduce((a, s) => a + s.p, 0) + wr.reduce((a, w) => a + w.max, 0));
  return { items, written: wr, correct: items.filter((x) => x.ok).length, total: items.length, score, max };
}
