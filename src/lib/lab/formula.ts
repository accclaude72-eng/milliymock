/*
 * Chemical formula tokenizer + recursive-descent parser.
 * Accepts keyboard notation (H2SO4, Ca(OH)2, CuSO4*5H2O, SO4^2-, Na+, Fe^3+, H2O(l), CO2↑, AgCl↓)
 * and formatted notation (H₂SO₄, SO₄²⁻, CuSO₄·5H₂O).
 */

import { BY_SYMBOL } from "./elements";

export type StateSymbol = "s" | "l" | "g" | "aq";

export interface Formula {
  /** Input as written (trimmed). */
  raw: string;
  /** Normalised keyboard form, e.g. "SO4^2-", "CuSO4*5H2O". */
  text: string;
  counts: Record<string, number>;
  charge: number;
  state: StateSymbol | null;
  /** ↑ (gas released) / ↓ (precipitate) marks written by the student. */
  mark: "gas" | "precipitate" | null;
}

export class ChemError extends Error {
  constructor(
    message: string,
    public at?: number,
  ) {
    super(message);
  }
}

const SUB: Record<string, string> = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-" };

/** Unicode sub/superscripts → keyboard notation; superscript runs become "^…". */
export function normalizeScripts(s: string) {
  let out = "";
  let inSup = false;
  for (const ch of s) {
    if (ch in SUB) {
      inSup = false;
      out += SUB[ch];
    } else if (ch in SUP) {
      if (!inSup) out += "^";
      inSup = true;
      out += SUP[ch];
    } else {
      inSup = false;
      out += ch === "−" || ch === "–" ? "-" : ch;
    }
  }
  return out;
}

const STATE_RE = /\((s|l|g|aq|k|c|q|tv|suyuq|gaz|eritma)\)\s*$/i;
const STATE_MAP: Record<string, StateSymbol> = { s: "s", k: "s", c: "s", q: "s", tv: "s", l: "l", suyuq: "l", g: "g", gaz: "g", aq: "aq", eritma: "aq" };

export function parseFormula(input: string): Formula {
  const raw = input.trim();
  if (!raw) throw new ChemError("Formula bo‘sh");
  let s = normalizeScripts(raw).replace(/\s+/g, "");
  let mark: Formula["mark"] = null;
  let state: StateSymbol | null = null;

  // trailing marks and state symbols, in any order: CO2(g)↑, AgCl↓(s)
  for (let guard = 0; guard < 3; guard++) {
    if (/[↑]$/.test(s)) {
      mark = "gas";
      s = s.slice(0, -1);
      continue;
    }
    if (/[↓]$/.test(s)) {
      mark = "precipitate";
      s = s.slice(0, -1);
      continue;
    }
    const m = s.match(STATE_RE);
    if (m) {
      state = STATE_MAP[m[1].toLowerCase()];
      s = s.slice(0, m.index);
      continue;
    }
    break;
  }

  // charge: ^2+, ^+, ^3-, {2+}, trailing + / - (single charge)
  let charge = 0;
  const sup = s.match(/\^(\d*)([+-])$/) ?? s.match(/\^([+-])(\d*)$/);
  const brace = s.match(/\{(\d*)([+-])\}$/);
  if (sup) {
    const both = sup[1] + sup[2];
    const digits = both.replace(/[+-]/g, "");
    const sign = both.replace(/\d/g, "");
    charge = (digits ? Number(digits) : 1) * (sign === "+" ? 1 : -1);
    s = s.slice(0, sup.index);
  } else if (brace) {
    charge = (brace[1] ? Number(brace[1]) : 1) * (brace[2] === "+" ? 1 : -1);
    s = s.slice(0, brace.index);
  } else {
    const t = s.match(/([+-]+)$/);
    if (t) {
      const signs = t[1];
      if (/^(\+)+$|^(-)+$/.test(signs)) {
        charge = signs.length * (signs[0] === "+" ? 1 : -1);
        s = s.slice(0, t.index);
      } else throw new ChemError(`“${raw}”: zaryad noto‘g‘ri yozilgan`);
    }
  }
  if (/[+\-^]/.test(s)) throw new ChemError(`“${raw}”: zaryadni oxirida yozing, masalan SO4^2- yoki Fe^3+`);

  const counts = parseBody(s, raw);
  if (Object.keys(counts).length === 0) throw new ChemError(`“${raw}”: hech qanday element topilmadi`);
  const text = s + (charge ? `^${Math.abs(charge) === 1 ? "" : Math.abs(charge)}${charge > 0 ? "+" : "-"}` : "");
  return { raw, text, counts, charge, state, mark };
}

/** Body grammar: part ( ('*'|'·'|'.') coef? part )*  — hydrates and adducts. */
function parseBody(s: string, raw: string): Record<string, number> {
  const pieces = s.split(/[*·•.]/);
  const total: Record<string, number> = {};
  pieces.forEach((piece, idx) => {
    if (!piece) throw new ChemError(`“${raw}”: kristallogidrat qismi bo‘sh`);
    let p = piece;
    let mult = 1;
    if (idx > 0) {
      const m = p.match(/^(\d+)/);
      if (m) {
        mult = Number(m[1]);
        p = p.slice(m[1].length);
      }
    } else if (/^\d/.test(p)) {
      throw new ChemError(`“${raw}”: formula raqam bilan boshlanmaydi (koeffitsiyentni formuladan oldin probel bilan yozing)`);
    }
    const parser = new BodyParser(p, raw);
    const c = parser.parseSequence();
    if (parser.pos < p.length) throw new ChemError(`“${raw}”: “${p[parser.pos]}” belgisini tushunmadim`, parser.pos);
    for (const [el, n] of Object.entries(c)) total[el] = (total[el] ?? 0) + n * mult;
  });
  return total;
}

class BodyParser {
  pos = 0;
  constructor(
    private s: string,
    private raw: string,
  ) {}

  parseSequence(closing?: string): Record<string, number> {
    const counts: Record<string, number> = {};
    while (this.pos < this.s.length) {
      const ch = this.s[this.pos];
      if (closing && ch === closing) return counts;
      let group: Record<string, number>;
      if (ch === "(" || ch === "[") {
        const close = ch === "(" ? ")" : "]";
        this.pos++;
        group = this.parseSequence(close);
        if (this.s[this.pos] !== close) throw new ChemError(`“${this.raw}”: qavs yopilmagan`);
        this.pos++;
        if (Object.keys(group).length === 0) throw new ChemError(`“${this.raw}”: bo‘sh qavs`);
      } else if (/[A-Z]/.test(ch)) {
        group = { [this.element()]: 1 };
      } else if (/[a-z]/.test(ch)) {
        throw new ChemError(`“${this.raw}”: “${ch}” kichik harf bilan boshlangan. Element belgisi bosh harf bilan yoziladi (masalan Cl, Na, Cu)`, this.pos);
      } else if (ch === ")" || ch === "]") {
        throw new ChemError(`“${this.raw}”: ortiqcha yopuvchi qavs`);
      } else {
        throw new ChemError(`“${this.raw}”: “${ch}” belgisini tushunmadim`, this.pos);
      }
      const n = this.number();
      if (n === 0) throw new ChemError(`“${this.raw}”: indeks 0 bo‘lishi mumkin emas`);
      for (const [el, k] of Object.entries(group)) counts[el] = (counts[el] ?? 0) + k * n;
    }
    if (closing) throw new ChemError(`“${this.raw}”: qavs yopilmagan`);
    return counts;
  }

  element(): string {
    const one = this.s[this.pos];
    const two = one + (this.s[this.pos + 1] ?? "");
    if (/^[A-Z][a-z]$/.test(two) && BY_SYMBOL[two]) {
      this.pos += 2;
      return two;
    }
    if (BY_SYMBOL[one]) {
      if (/[a-z]/.test(this.s[this.pos + 1] ?? "")) {
        throw new ChemError(this.unknown(two), this.pos);
      }
      this.pos += 1;
      return one;
    }
    throw new ChemError(this.unknown(/[a-z]/.test(two[1] ?? "") ? two : one), this.pos);
  }

  unknown(sym: string) {
    return `${this.raw === sym ? "" : `“${this.raw}”: `}“${sym}” — bunday kimyoviy element yo‘q`;
  }

  number(): number {
    const m = this.s.slice(this.pos).match(/^\d+/);
    if (!m) return 1;
    this.pos += m[0].length;
    return Number(m[0]);
  }
}

/** Hill-order key used to identify a substance regardless of how it was written. */
export function hillKey(counts: Record<string, number>, charge = 0) {
  const els = Object.keys(counts);
  const order = els.includes("C")
    ? ["C", ...(els.includes("H") ? ["H"] : []), ...els.filter((e) => e !== "C" && e !== "H").sort()]
    : [...els].sort();
  const body = order.map((e) => e + (counts[e] === 1 ? "" : counts[e])).join("");
  return charge ? `${body}${charge > 0 ? "+" : "-"}${Math.abs(charge)}` : body;
}

/** Split a keyboard formula into display segments (subscripts / superscripts). */
export function formulaSegments(text: string): { t: "n" | "sub" | "sup"; v: string }[] {
  const out: { t: "n" | "sub" | "sup"; v: string }[] = [];
  const push = (t: "n" | "sub" | "sup", v: string) => {
    const last = out[out.length - 1];
    if (last && last.t === t) last.v += v;
    else out.push({ t, v });
  };
  let i = 0;
  let afterDot = false;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "^") {
      push("sup", text.slice(i + 1).replace("-", "−"));
      break;
    }
    if (ch === "*" || ch === "·") {
      push("n", "·");
      afterDot = true;
      i++;
      continue;
    }
    if (/\d/.test(ch)) {
      push(afterDot ? "n" : "sub", ch);
    } else {
      afterDot = false;
      push("n", ch);
    }
    i++;
  }
  return out;
}

/** Plain-text pretty form with Unicode subscripts: H2SO4 → H₂SO₄, SO4^2- → SO₄²⁻. */
export function prettyFormula(text: string) {
  const sub = "₀₁₂₃₄₅₆₇₈₉";
  const sup: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻" };
  return formulaSegments(text)
    .map((s) => (s.t === "sub" ? [...s.v].map((d) => sub[Number(d)]).join("") : s.t === "sup" ? [...s.v.replace("−", "-")].map((c) => sup[c] ?? c).join("") : s.v))
    .join("");
}
