/*
 * Answer-sheet ("titul varaq") tests: sections, answer slots and the A4 sheet geometry.
 * Geometry is in mm; bubble centres are measured from the bottom-left corner (same as the OMR reader).
 * Ported from the centre's teacher tool (v2.4 sectioned tests). Pure — shared by server, web and (as JSON) Android.
 */

/** C — multiple choice, M — matching (k rows), F — True/False/Not Given, S — short answer (teacher marks +/−), W — written (teacher fills the score). */
export type SecType = "C" | "M" | "F" | "S" | "W";
export interface Section {
  ty: SecType;
  /** Number of tasks in the section. */
  n: number;
  /** Options, e.g. "ABCD" (C/M) or "TFN"/"TF" (F). */
  o?: string;
  /** Rows per task (M: 1–6) or parts per task (S: 1–2). */
  k?: number;
  /** Points per answer slot (C/M/F/S). */
  p?: number;
  /** Max points of each written task (W). */
  m?: number[];
  /** Written score may have ,5. */
  h?: boolean;
  /** Optional title. */
  t?: string;
}
export interface TestSpec {
  secs: Section[];
  /** Number of variants, 1–10. */
  nv: number;
  lang?: "uz" | "en";
}

export interface Slot {
  /** 1-based task number. */
  q: number;
  /** Section index. */
  si: number;
  ty: Exclude<SecType, "W">;
  o: string;
  p: number;
  lab: string;
}
export interface Written {
  q: number;
  si: number;
  m: number;
  h: boolean;
}

export const SEC_NAMES: Record<SecType, string> = { C: "Yopiq test", M: "Moslashtirish", F: "True / False / Not Given", S: "Qisqa javob", W: "Yozma ish" };
export const SEC_NAMES_EN: Record<SecType, string> = { C: "Multiple choice", M: "Matching", F: "True / False / Not Given", S: "Short answer", W: "Writing" };
export const OPTION_SETS = ["ABCD", "ABCDE", "ABCDEF", "ABCDEFG", "ABCDEFGH"];
export const MAX_VARIANTS = 10;

export const PRESETS: Record<string, { name: string; lang?: "en"; secs: Section[] }> = {
  oddiy: { name: "Oddiy test (30 ta, A–D)", secs: [{ ty: "C", n: 30, o: "ABCD", p: 1 }] },
  kimyo: { name: "Kimyo — Milliy sertifikat", secs: [{ ty: "C", n: 32, o: "ABCD", p: 1 }, { ty: "C", n: 3, o: "ABCDEF", p: 1, t: "Moslashtirish (A–F)" }, { ty: "S", n: 5, k: 2, p: 1 }, { ty: "W", n: 3, m: [25, 25, 25] }] },
  biologiya: { name: "Biologiya — Milliy sertifikat", secs: [{ ty: "C", n: 32, o: "ABCD", p: 1 }, { ty: "M", n: 3, k: 1, o: "ABCDEF", p: 1 }, { ty: "S", n: 5, k: 1, p: 1 }, { ty: "W", n: 3, m: [30, 35, 10] }] },
  matematika: { name: "Matematika — Milliy sertifikat", secs: [{ ty: "C", n: 32, o: "ABCD", p: 1 }, { ty: "M", n: 3, k: 1, o: "ABCDEF", p: 1 }, { ty: "S", n: 10, k: 2, p: 1 }] },
  fizika: { name: "Fizika — Milliy sertifikat", secs: [{ ty: "C", n: 32, o: "ABCD", p: 1 }, { ty: "M", n: 3, k: 1, o: "ABCDEF", p: 1 }, { ty: "S", n: 10, k: 2, p: 1 }] },
  tarix: { name: "Tarix — Milliy sertifikat", secs: [{ ty: "C", n: 32, o: "ABCD", p: 1 }, { ty: "M", n: 3, k: 1, o: "ABCDEF", p: 1 }, { ty: "S", n: 10, k: 2, p: 1 }] },
  onatili: { name: "Ona tili — Milliy sertifikat", secs: [{ ty: "C", n: 32, o: "ABCD", p: 1 }, { ty: "M", n: 3, k: 1, o: "ABCDEF", p: 1 }, { ty: "S", n: 9, k: 1, p: 1 }, { ty: "W", n: 1, m: [20], t: "Esse" }] },
  ingliz: { name: "Ingliz tili — Multilevel", lang: "en", secs: [{ ty: "C", n: 35, o: "ABCD", p: 1, t: "Listening" }, { ty: "C", n: 35, o: "ABCD", p: 1, t: "Reading" }, { ty: "W", n: 2, m: [30, 30], t: "Writing" }] },
};

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Cleans a section list coming from a form or the network. Throws a readable error. */
export function normalizeSpec(raw: { secs: unknown; nv: unknown; lang?: unknown }): TestSpec {
  if (!Array.isArray(raw.secs) || !raw.secs.length || raw.secs.length > 12) throw new Error("Kamida bitta (ko‘pi bilan 12 ta) bo‘lim kerak.");
  const secs: Section[] = raw.secs.map((x: Record<string, unknown>) => {
    const ty = String(x.ty) as SecType;
    if (!["C", "M", "F", "S", "W"].includes(ty)) throw new Error("Bo‘lim turi noto‘g‘ri.");
    const s: Section = { ty, n: Math.max(1, Math.min(99, Math.round(Number(x.n) || 1))) };
    if (ty === "C" || ty === "M") s.o = OPTION_SETS.includes(String(x.o)) ? String(x.o) : ty === "M" ? "ABCDEF" : "ABCD";
    if (ty === "F") s.o = x.o === "TF" ? "TF" : "TFN";
    if (ty === "M") s.k = Math.max(1, Math.min(6, Math.round(Number(x.k) || 1)));
    if (ty === "S") s.k = Number(x.k) === 2 ? 2 : 1;
    if (ty === "W") {
      const ms = (Array.isArray(x.m) ? x.m : [x.m]).map((v) => Math.max(1, Math.min(99, Math.round(Number(v) || 10))));
      s.m = ms.length ? ms : [10];
      s.h = !!x.h;
    } else s.p = Math.max(0.1, Math.min(20, r2(Number(x.p) || 1)));
    const t = typeof x.t === "string" ? x.t.trim().slice(0, 40) : "";
    if (t) s.t = t;
    return s;
  });
  const nv = Math.max(1, Math.min(MAX_VARIANTS, Math.round(Number(raw.nv) || 1)));
  return { secs, nv, lang: raw.lang === "en" ? "en" : "uz" };
}

export function slotsOf(T: TestSpec): { slots: Slot[]; wr: Written[]; tasks: number } {
  const slots: Slot[] = [];
  const wr: Written[] = [];
  let q = 1;
  T.secs.forEach((s, si) => {
    const n = Math.max(0, Math.round(+s.n || 0));
    const p = +(s.p ?? 1) || 1;
    for (let t = 0; t < n; t++, q++) {
      if (s.ty === "C") slots.push({ q, si, ty: "C", o: s.o || "ABCD", p, lab: String(q) });
      else if (s.ty === "F") slots.push({ q, si, ty: "F", o: s.o === "TF" ? "TF" : "TFN", p, lab: String(q) });
      else if (s.ty === "M") {
        const k = Math.max(1, Math.min(6, +(s.k ?? 1) || 1));
        for (let r = 0; r < k; r++) slots.push({ q, si, ty: "M", o: s.o || "ABCDEF", p, lab: k > 1 ? `${q}.${r + 1}` : String(q) });
      } else if (s.ty === "S") {
        const k = Math.max(1, Math.min(2, +(s.k ?? 1) || 1));
        for (let r = 0; r < k; r++) slots.push({ q, si, ty: "S", o: "YN", p, lab: k > 1 ? q + "abcd"[r] : String(q) });
      } else {
        const ms = s.m?.length ? s.m : [10];
        wr.push({ q, si, m: Math.max(1, Math.round(ms[t] ?? ms[ms.length - 1]) || 10), h: !!s.h });
      }
    }
  });
  return { slots, wr, tasks: q - 1 };
}

/** Slots the teacher types a key letter for (S slots are teacher-marked: key "Y"). */
export const keyableSlots = (T: TestSpec) => slotsOf(T).slots.filter((s) => s.ty !== "S");

/** Teacher's compact key (letters for C/M/F only) → one letter per slot. Validates letters. */
export function expandKey(T: TestSpec, compact: string): string[] {
  const letters = [...compact.toUpperCase().replace(/NG/g, "N").replace(/[^A-HTFN]/g, "")];
  const { slots } = slotsOf(T);
  let i = 0;
  const out: string[] = [];
  for (const s of slots) {
    if (s.ty === "S") {
      out.push("Y");
      continue;
    }
    const L = letters[i++];
    if (!L) throw new Error(`Kalit to‘liq emas: ${s.lab}-savolga javob yo‘q (${keyableSlots(T).length} ta harf kerak).`);
    if (!s.o.includes(L)) throw new Error(`${s.lab}-savol: «${L}» bu savol javoblari (${s.o}) ichida yo‘q.`);
    out.push(L);
  }
  if (i < letters.length) throw new Error(`Kalitda ortiqcha harflar bor: ${keyableSlots(T).length} ta kerak, ${letters.length} ta berildi.`);
  return out;
}
export const compactKey = (T: TestSpec, key: string[]) => key.filter((_, i) => slotsOf(T).slots[i]?.ty !== "S").join("");

export const testMax = (T: TestSpec) => {
  const X = slotsOf(T);
  return r2(X.slots.reduce((a, s) => a + s.p, 0) + X.wr.reduce((a, w) => a + w.m, 0));
};

/* ------------------------------------------------------------------ sheet geometry */

export type Bubble = [x: number, y: number, r: number];
export type Op =
  | ["b", number, number, number, string]
  | ["sec", number, number, number, number, string, string, SecType]
  | ["num", number, number, string]
  | ["wlab", number, number, string]
  | ["sep", number, number];
export interface SheetLayout {
  bubbles: Record<string, Bubble>;
  ops: Op[];
  P: number;
}

const XB = { top: 108, bottom: 273, bp: 6.6, r: 2.5 };

/** Where every bubble is on the A4 sheet. Returns { error } when the test does not fit. */
export function sheetLayout(T: TestSpec): SheetLayout | { error: string } {
  const X = slotsOf(T);
  const en = T.lang === "en";
  if (!X.slots.length && !X.wr.length) return { error: "Kamida bitta bo‘lim kerak" };
  for (const w of X.wr) {
    if (w.m > 99) return { error: `${w.q}-topshiriq: maksimal ball 99 dan oshmasin` };
    if (w.m >= 70 && w.h) return { error: `${w.q}-topshiriq: 70 balldan yuqori bo‘lsa yarim ball katagi sig‘maydi` };
  }
  type Blk = { si: number; s: Section; ws?: Written[]; sl?: (Slot & { i: number })[]; cols?: number; R?: number; h: (P: number) => number };
  const blocks = T.secs
    .map((s, si): Blk | null => {
      if (s.ty === "W") {
        const ws = X.wr.filter((w) => w.si === si);
        return { si, s, ws, h: () => 7 + ws.length * 7.6 + 1.5 };
      }
      const sl = X.slots.map((x, i) => ({ ...x, i: i + 1 })).filter((x) => x.si === si);
      if (!sl.length) return null;
      const L = s.ty === "S" ? 2 : sl[0].o.length;
      const need = 15 + L * XB.bp;
      const cols = Math.max(1, Math.min(6, Math.floor(170 / need)));
      const kk = s.ty === "M" ? Math.max(1, +(s.k ?? 1) || 1) : 1;
      const R = kk > 1 ? kk * Math.ceil(sl.length / kk / cols) : Math.ceil(sl.length / cols);
      return { si, s, sl, cols, R, h: (P) => 7 + R * P + 1.5 };
    })
    .filter((b): b is Blk => !!b);
  let P = 6.8;
  const avail = XB.bottom - XB.top;
  const tot = (p: number) => blocks.reduce((a, b) => a + b.h(p), 0);
  while (P > 5.85 && tot(P) > avail) P = r2(P - 0.2);
  if (tot(P) > avail) return { error: `Titulga sig‘maydi (taxminan ${Math.ceil(tot(P) - avail)} mm ortiqcha). Savollarni kamaytiring yoki testni ikkiga bo‘ling.` };
  const bubbles: Record<string, Bubble> = {};
  const ops: Op[] = [];
  const yb = (yt: number) => 297 - yt;
  const B = (x: number, yt: number, label: string, key: string, rr?: number) => {
    bubbles[key] = [r2(x), r2(yb(yt)), rr || XB.r];
    ops.push(["b", x, yt, rr || XB.r, label]);
  };
  for (let k = 0; k < 4; k++) for (let d = 0; d < 10; d++) B(37 + d * 7.1, 64 + 11.5 + k * 6.4, String(d), `id${k}_${d}`, 2.7);
  const nv = Math.max(1, Math.min(MAX_VARIANTS, T.nv || 1));
  if (nv > 1)
    for (let v = 1; v <= nv; v++) {
      const row = nv > 5 ? Math.floor((v - 1) / 5) : 0;
      const col = nv > 5 ? (v - 1) % 5 : v - 1;
      B(114.6 + col * 5.6, (nv > 5 ? 76.5 : 80) + row * 7.5, String(v), `var_${v}`, 2.3);
    }
  let y = XB.top;
  for (const b of blocks) {
    const s = b.s;
    const title = s.t || (en ? SEC_NAMES_EN : SEC_NAMES)[s.ty];
    if (s.ty === "W") {
      const ws = b.ws!;
      const q0 = ws[0]?.q ?? "";
      const q1 = ws.length ? ws[ws.length - 1].q : "";
      ops.push(["sec", 20, y, 170, b.h(P) - 1.5, `${q0 === q1 ? q0 : `${q0}–${q1}`} · ${title}`, en ? "teacher fills in: (max) · tens | units" : "o‘qituvchi bo‘yaydi: (maks. ball) · o‘nlik | birlik", "W"]);
      ws.forEach((w, j) => {
        const yt = y + 7 + j * 7.6 + 3.8;
        const T10 = Math.floor(w.m / 10);
        ops.push(["wlab", 22, yt, `${w.q} (${w.m})`]);
        let x = 47;
        for (let d = 0; d <= T10; d++) B(x + d * 6.2, yt, String(d), `w${w.q}t_${d}`);
        x += (T10 + 1) * 6.2 + 4;
        ops.push(["sep", x - 3.1, yt]);
        for (let d = 0; d <= 9; d++) B(x + d * 6.2, yt, String(d), `w${w.q}u_${d}`);
        if (w.h) {
          x += 10 * 6.2 + 4;
          ops.push(["sep", x - 3.1, yt]);
          B(x, yt, ",0", `w${w.q}h_0`);
          B(x + 6.2, yt, ",5", `w${w.q}h_5`);
        }
      });
    } else {
      const sl = b.sl!;
      const colw = 170 / b.cols!;
      const lab0 = sl[0].q;
      const lab1 = sl[sl.length - 1].q;
      const note = s.ty === "S" ? (en ? "teacher marks: + correct, − wrong" : "o‘qituvchi belgilaydi: + to‘g‘ri, − xato") : s.ty === "M" && (+(s.k ?? 1) || 1) > 1 ? (en ? "one letter in each row" : "har qatorga bitta harf") : "";
      const range = (s.ty === "C" || s.ty === "M") && !/[A-H]–[A-H]/.test(title) ? ` (${sl[0].o[0]}–${sl[0].o.slice(-1)})` : "";
      ops.push(["sec", 20, y, 170, b.h(P) - 1.5, `${lab0 === lab1 ? lab0 : `${lab0}–${lab1}`} · ${title}${range}`, note, s.ty]);
      sl.forEach((x, j) => {
        const c = Math.floor(j / b.R!);
        const rr = j % b.R!;
        const x0 = 20 + c * colw;
        const yt = y + 7 + rr * P + P / 2;
        ops.push(["num", x0 + 11.5, yt, x.lab]);
        const labs = s.ty === "S" ? ["+", "−"] : s.ty === "F" ? (x.o === "TF" ? ["T", "F"] : ["T", "F", "NG"]) : [...x.o];
        const keys = s.ty === "S" ? ["Y", "N"] : [...x.o];
        keys.forEach((K, jj) => B(x0 + 15 + jj * XB.bp, yt, labs[jj], `${s.ty === "S" ? "p" : "q"}${x.i}_${K}`));
      });
    }
    y += b.h(P);
  }
  return { bubbles, ops, P };
}
