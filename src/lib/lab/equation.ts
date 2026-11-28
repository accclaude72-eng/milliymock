/*
 * Chemical equation parser: arrows (→, ->, =, ⇌, <=>), reaction conditions written over the arrow
 * (->[t, MnO2], -[kat: Pt]->, →t° …), coefficients (2, 1/2), "+" as separator vs. ionic charge.
 */

import { ChemError, normalizeScripts, parseFormula, type Formula } from "./formula";
import { balance } from "./balance";

export interface Term {
  coef: number;
  /** true when the student wrote the coefficient explicitly */
  explicit: boolean;
  formula: Formula;
}

export interface Condition {
  kind: "heat" | "light" | "catalyst" | "pressure" | "electrolysis" | "concentrated" | "dilute" | "note";
  label: string;
  formula?: string;
}

export interface ParsedEquation {
  input: string;
  reactants: Term[];
  products: Term[];
  arrow: "forward" | "reversible" | "none";
  conditions: Condition[];
}

export interface BalanceCheck {
  balanced: boolean;
  /** element → [left, right] totals */
  atoms: { element: string; left: number; right: number }[];
  charge: { left: number; right: number };
  onlyOneSide: string[];
}

const ARROWS: [RegExp, "forward" | "reversible"][] = [
  [/<=+>|<-+>|⇌|⇄|↔|⟷|⇋/, "reversible"],
  [/-+\[[^\]]*\]-*>/, "forward"],
  [/-{1,2}>|→|⟶|⟹|=+>|=/, "forward"],
];

export function parseEquation(input: string): ParsedEquation {
  const src = normalizeScripts(input).replace(/\s+/g, " ").trim();
  if (!src) throw new ChemError("Tenglama bo‘sh. Masalan: 2H2 + O2 -> 2H2O");

  let arrow: ParsedEquation["arrow"] = "none";
  let left = src;
  let right = "";
  const conditions: Condition[] = [];

  for (const [re, kind] of ARROWS) {
    const g = new RegExp(re.source, "g");
    const all = [...src.matchAll(g)];
    if (all.length === 0) continue;
    if (all.length > 1) throw new ChemError("Tenglamada faqat bitta strelka bo‘lishi kerak");
    const m = all[0];
    arrow = kind;
    left = src.slice(0, m.index).trim();
    right = src.slice(m.index! + m[0].length).trim();
    const inner = m[0].match(/\[([^\]]*)\]/);
    if (inner) conditions.push(...parseConditions(inner[1]));
    break;
  }

  if (arrow !== "none") {
    // conditions right after the arrow: ->[t, Pt] or →t° / →hv
    const bracket = right.match(/^\[([^\]]*)\]\s*/);
    if (bracket) {
      conditions.push(...parseConditions(bracket[1]));
      right = right.slice(bracket[0].length);
    }
    const word = right.match(/^(t°?|Δ|hv|hν|kat\.?)\s+/i);
    if (word) {
      conditions.push(...parseConditions(word[1]));
      right = right.slice(word[0].length);
    }
    if (!left) throw new ChemError("Strelkadan oldin reaksiyaga kirishuvchi moddalarni yozing");
  }

  const reactants = parseSide(left, "chap");
  const products = right ? parseSide(right, "o‘ng") : [];
  return { input: input.trim(), reactants, products, arrow, conditions };
}

export function parseConditions(text: string): Condition[] {
  return text
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p): Condition => {
      if (/^(t°?|t\s*°c?|δ|Δ|heat|qizdirish|isitish)$/i.test(p)) return { kind: "heat", label: "Qizdirish (t°)" };
      if (/^(hv|hν|light|yorug‘?'?lik|nur)$/i.test(p)) return { kind: "light", label: "Yorug‘lik (hν)" };
      if (/^(p|bosim|pressure|yuqori bosim)$/i.test(p)) return { kind: "pressure", label: "Bosim (p)" };
      if (/^(elektroliz|el\.?\s*tok|electrolysis)$/i.test(p)) return { kind: "electrolysis", label: "Elektroliz" };
      if (/^(kons\.?|konts\.?|conc\.?|konsentrlangan)$/i.test(p)) return { kind: "concentrated", label: "Konsentrlangan" };
      if (/^(suyul\.?|dil\.?|suyultirilgan)$/i.test(p)) return { kind: "dilute", label: "Suyultirilgan" };
      try {
        const f = parseFormula(p.replace(/^kat(alizator)?\.?:?\s*/i, ""));
        return { kind: "catalyst", label: `Katalizator: ${f.text}`, formula: f.text };
      } catch {
        return { kind: "note", label: p };
      }
    });
}

/** Split one side into terms. A "+" is a charge when it directly follows a formula character and is
 *  followed by another "+", a state symbol, a space+"+", or the end of the side. */
function splitTerms(side: string): string[] {
  const parts: string[] = [];
  let cur = "";
  for (let i = 0; i < side.length; i++) {
    const ch = side[i];
    if (ch !== "+") {
      cur += ch;
      continue;
    }
    const prev = side[i - 1] ?? "";
    const rest = side.slice(i + 1);
    const nextNonSpace = rest.trimStart()[0] ?? "";
    const attached = /[A-Za-z0-9)\]^+]/.test(prev);
    const chargeLike = prev === "^" || (attached && (nextNonSpace === "" || nextNonSpace === "+" || /^\((s|l|g|aq)\)/i.test(rest) || /^[↑↓]/.test(rest)));
    if (chargeLike) cur += ch;
    else {
      parts.push(cur);
      cur = "";
    }
  }
  parts.push(cur);
  return parts.map((p) => p.trim());
}

function parseSide(side: string, name: string): Term[] {
  const pieces = splitTerms(side);
  if (pieces.some((p) => !p)) throw new ChemError(`Tenglamaning ${name} tomonida ortiqcha “+” bor`);
  return pieces.map((p) => {
    const m = p.match(/^(\d+\/\d+|\d+(?:[.,]\d+)?)\s*(?=[A-Z([])/);
    let coef = 1;
    let explicit = false;
    let rest = p;
    if (m) {
      const c = m[1].replace(",", ".");
      coef = c.includes("/") ? Number(c.split("/")[0]) / Number(c.split("/")[1]) : Number(c);
      if (!(coef > 0) || !Number.isFinite(coef)) throw new ChemError(`“${p}”: koeffitsiyent musbat son bo‘lishi kerak`);
      explicit = true;
      rest = p.slice(m[0].length);
    } else if (/^\d/.test(p)) {
      throw new ChemError(`“${p}”: koeffitsiyentdan keyin modda formulasi bo‘lishi kerak`);
    }
    return { coef, explicit, formula: parseFormula(rest) };
  });
}

export function checkBalance(eq: ParsedEquation): BalanceCheck {
  const sum = (terms: Term[]) => {
    const out: Record<string, number> = {};
    let charge = 0;
    for (const t of terms) {
      for (const [el, n] of Object.entries(t.formula.counts)) out[el] = (out[el] ?? 0) + n * t.coef;
      charge += t.formula.charge * t.coef;
    }
    return { out, charge };
  };
  const L = sum(eq.reactants);
  const R = sum(eq.products);
  const elements = [...new Set([...Object.keys(L.out), ...Object.keys(R.out)])];
  const atoms = elements.map((element) => ({ element, left: round(L.out[element] ?? 0), right: round(R.out[element] ?? 0) }));
  const onlyOneSide = elements.filter((e) => !L.out[e] || !R.out[e]);
  const charge = { left: round(L.charge), right: round(R.charge) };
  const balanced = atoms.every((a) => Math.abs(a.left - a.right) < 1e-9) && Math.abs(charge.left - charge.right) < 1e-9;
  return { balanced, atoms, charge, onlyOneSide };
}

const round = (x: number) => Math.round(x * 1e6) / 1e6;

/** Balanced copy of the equation (the original object is never modified). */
export function autoBalance(eq: ParsedEquation): { ok: true; equation: ParsedEquation; unique: boolean } | { ok: false; message: string } {
  const all = [...eq.reactants, ...eq.products];
  const sides = [...eq.reactants.map(() => -1 as const), ...eq.products.map(() => 1 as const)];
  const res = balance(
    all.map((t) => ({ counts: t.formula.counts, charge: t.formula.charge })),
    sides,
  );
  if (!res.ok) return { ok: false, message: res.message };
  const c = res.coefficients;
  return {
    ok: true,
    unique: res.unique,
    equation: {
      ...eq,
      reactants: eq.reactants.map((t, i) => ({ ...t, coef: c[i], explicit: c[i] !== 1 })),
      products: eq.products.map((t, i) => ({ ...t, coef: c[eq.reactants.length + i], explicit: c[eq.reactants.length + i] !== 1 })),
    },
  };
}

const STATE_TXT = (f: Formula) => (f.state ? `(${f.state})` : "") + (f.mark === "gas" ? "↑" : f.mark === "precipitate" ? "↓" : "");

export function termText(t: Term, withState = true) {
  const c = t.coef === 1 ? "" : Number.isInteger(t.coef) ? String(t.coef) : String(t.coef);
  return `${c}${t.formula.text}${withState ? STATE_TXT(t.formula) : ""}`;
}

export function equationText(eq: ParsedEquation, withState = true) {
  const arrow = eq.arrow === "reversible" ? " ⇌ " : " → ";
  const l = eq.reactants.map((t) => termText(t, withState)).join(" + ");
  if (eq.arrow === "none" && eq.products.length === 0) return l;
  return l + arrow + eq.products.map((t) => termText(t, withState)).join(" + ");
}
