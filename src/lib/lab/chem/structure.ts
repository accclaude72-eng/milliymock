/*
 * Structure files → a neutral molecular graph, plus measurable structural validation.
 *  - MDL Molfile/SDF V2000 (PubChem 2D/3D records): atoms, bonds, M  CHG charges, and PubChem's
 *    PUBCHEM_BONDANNOTATIONS (annotation 8 = aromatic) so aromatic bonds are known even though the
 *    bond block itself is Kekulé.
 *  - PDB (RCSB): ATOM/HETATM of the first model, first alternate location only, CONECT records;
 *    remaining covalent bonds are inferred from distances (covalent radii + 0.45 Å tolerance) with a
 *    spatial hash, as molecular viewers (Jmol, Mol*) do for files that omit standard-residue bonds.
 * Nothing here invents atoms: every atom comes from the file.
 */

import { BY_SYMBOL } from "../elements";
import { allowedValences } from "../molstudio";

export interface MAtom {
  i: number;
  el: string;
  x: number;
  y: number;
  z: number;
  charge: number;
  /** PDB only */
  name?: string;
  res?: string;
  resSeq?: number;
  chain?: string;
  hetero?: boolean;
}
export interface MBond {
  a: number;
  b: number;
  /** 1, 2, 3 (file order; aromatic bonds keep their Kekulé order) */
  order: 1 | 2 | 3;
  aromatic: boolean;
  inferred: boolean;
}
export interface Structure {
  atoms: MAtom[];
  bonds: MBond[];
  dim: 2 | 3;
  kind: "small" | "macro";
}

export class StructureError extends Error {}

const CHG_CODE: Record<number, number> = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };

function normEl(s: string) {
  const t = s.trim();
  if (!t) return "";
  return t[0].toUpperCase() + t.slice(1).toLowerCase();
}

/** First record of an SDF / Molfile (V2000). */
export function parseSdf(text: string): Structure {
  const rec = text.split(/\r?\n\$\$\$\$/)[0];
  const lines = rec.split(/\r?\n/);
  const ci = lines.findIndex((l) => /V2000|V3000/.test(l));
  if (ci < 0) throw new StructureError("Molfile sarlavhasi topilmadi");
  if (/V3000/.test(lines[ci])) throw new StructureError("V3000 formati qo‘llab-quvvatlanmaydi");
  const nA = parseInt(lines[ci].slice(0, 3), 10);
  const nB = parseInt(lines[ci].slice(3, 6), 10);
  if (!Number.isFinite(nA) || !Number.isFinite(nB) || nA < 1) throw new StructureError("Atomlar soni noto‘g‘ri");
  const atoms: MAtom[] = [];
  for (let k = 0; k < nA; k++) {
    const l = lines[ci + 1 + k];
    if (l === undefined) throw new StructureError("Atomlar bloki to‘liq emas");
    const el = normEl(l.slice(31, 34));
    const code = parseInt(l.slice(36, 39), 10) || 0;
    atoms.push({ i: k, el, x: parseFloat(l.slice(0, 10)), y: parseFloat(l.slice(10, 20)), z: parseFloat(l.slice(20, 30)), charge: CHG_CODE[code] ?? 0 });
  }
  const bonds: MBond[] = [];
  for (let k = 0; k < nB; k++) {
    const l = lines[ci + 1 + nA + k];
    if (l === undefined) throw new StructureError("Bog‘lar bloki to‘liq emas");
    const a = parseInt(l.slice(0, 3), 10) - 1;
    const b = parseInt(l.slice(3, 6), 10) - 1;
    const t = parseInt(l.slice(6, 9), 10);
    if (!(a >= 0 && a < nA && b >= 0 && b < nA)) throw new StructureError(`Bog‘ ${k + 1}: atom raqami noto‘g‘ri`);
    bonds.push({ a, b, order: t === 2 ? 2 : t === 3 ? 3 : 1, aromatic: t === 4, inferred: false });
  }
  // properties block: M  CHG overrides the atom-block charge codes
  let chgSeen = false;
  for (let k = ci + 1 + nA + nB; k < lines.length; k++) {
    const l = lines[k];
    if (l.startsWith("M  END")) break;
    if (l.startsWith("M  CHG")) {
      if (!chgSeen) atoms.forEach((a) => (a.charge = 0));
      chgSeen = true;
      const parts = l.slice(6).trim().split(/\s+/).map(Number);
      for (let p = 1; p + 1 < parts.length; p += 2) {
        const at = atoms[parts[p] - 1];
        if (at) at.charge = parts[p + 1];
      }
    }
  }
  // PubChem aromatic annotations
  const ann = rec.match(/> {1,2}<PUBCHEM_BONDANNOTATIONS>\r?\n([\s\S]*?)(\r?\n\r?\n|$)/);
  if (ann) {
    for (const row of ann[1].split(/\r?\n/)) {
      const [a, b, t] = row.trim().split(/\s+/).map(Number);
      if (t !== 8) continue;
      const bd = bonds.find((x) => (x.a === a - 1 && x.b === b - 1) || (x.a === b - 1 && x.b === a - 1));
      if (bd) bd.aromatic = true;
    }
  }
  // header line 2 declares the dimensionality (cols 21-22, "2D"/"3D"); planar molecules such as
  // benzene have z = 0 in a genuine 3D record, so the coordinates alone cannot decide
  const declared = lines[ci - 2]?.slice(20, 22);
  const flat = declared === "3D" ? false : declared === "2D" ? true : atoms.every((a) => Math.abs(a.z) < 1e-3);
  return { atoms, bonds, dim: flat ? 2 : 3, kind: "small" };
}

/** Reads an SDF data field (`> <NAME>`). */
export function sdfField(text: string, name: string): string | null {
  const m = text.match(new RegExp(`> {1,2}<${name}>\\r?\\n([\\s\\S]*?)(\\r?\\n\\r?\\n|$)`));
  return m ? m[1].trim() : null;
}

/** PDB → structure (first model, alt-loc ' ' or 'A', waters optional). */
export function parsePdb(text: string, opts: { water?: boolean } = {}): Structure {
  const atoms: MAtom[] = [];
  const serial = new Map<number, number>();
  const conect: [number, number][] = [];
  for (const l of text.split(/\r?\n/)) {
    const rec = l.slice(0, 6);
    if (rec === "ENDMDL") break;
    if (rec === "ATOM  " || rec === "HETATM") {
      const alt = l[16];
      if (alt !== " " && alt !== "A" && alt !== undefined) continue;
      const res = l.slice(17, 20).trim();
      if (!opts.water && (res === "HOH" || res === "WAT" || res === "DOD")) continue;
      const name = l.slice(12, 16).trim();
      let el = normEl(l.slice(76, 78));
      if (!el || !BY_SYMBOL[el]) el = normEl(name.replace(/[^A-Za-z]/g, "").slice(0, 1));
      const x = parseFloat(l.slice(30, 38));
      const y = parseFloat(l.slice(38, 46));
      const z = parseFloat(l.slice(46, 54));
      const chg = l.slice(78, 80).trim();
      const charge = chg ? (parseInt(chg, 10) || 0) * (chg.endsWith("-") ? -1 : 1) : 0;
      serial.set(parseInt(l.slice(6, 11), 10), atoms.length);
      atoms.push({ i: atoms.length, el, x, y, z, charge, name, res, resSeq: parseInt(l.slice(22, 26), 10), chain: l[21]?.trim() || "A", hetero: rec === "HETATM" });
    } else if (rec === "CONECT") {
      const from = parseInt(l.slice(6, 11), 10);
      for (const s of [11, 16, 21, 26]) {
        const to = parseInt(l.slice(s, s + 5), 10);
        if (Number.isFinite(to)) conect.push([from, to]);
      }
    }
  }
  if (!atoms.length) throw new StructureError("PDB faylida atom topilmadi");
  const seen = new Set<string>();
  const bonds: MBond[] = [];
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  for (const [s1, s2] of conect) {
    const a = serial.get(s1);
    const b = serial.get(s2);
    if (a === undefined || b === undefined || a === b || seen.has(key(a, b))) continue;
    seen.add(key(a, b));
    bonds.push({ a, b, order: 1, aromatic: false, inferred: false });
  }
  for (const [a, b] of inferBondPairs(atoms)) {
    if (seen.has(key(a, b))) continue;
    // CONECT already describes hetero groups; avoid adding protein–ligand contacts as bonds
    if (atoms[a].hetero !== atoms[b].hetero && conect.length) continue;
    seen.add(key(a, b));
    bonds.push({ a, b, order: 1, aromatic: false, inferred: true });
  }
  return { atoms, bonds, dim: 3, kind: "macro" };
}

const rcov = (el: string) => BY_SYMBOL[el]?.covalentRadius ?? 1.5;

/** Covalent contacts by distance using a spatial hash (O(n)). */
export function inferBondPairs(atoms: MAtom[], tol = 0.45): [number, number][] {
  const cell = 2.4;
  const grid = new Map<string, number[]>();
  const k3 = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  atoms.forEach((a, i) => {
    const k = k3(a.x, a.y, a.z);
    const arr = grid.get(k);
    if (arr) arr.push(i);
    else grid.set(k, [i]);
  });
  const out: [number, number][] = [];
  atoms.forEach((a, i) => {
    const cx = Math.floor(a.x / cell);
    const cy = Math.floor(a.y / cell);
    const cz = Math.floor(a.z / cell);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!arr) continue;
          for (const j of arr) {
            if (j <= i) continue;
            const b = atoms[j];
            if (a.el === "H" && b.el === "H") continue;
            const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
            if (d > 0.4 && d < rcov(a.el) + rcov(b.el) + tol) out.push([i, j]);
          }
        }
  });
  return out;
}

/* ---------- formulas ---------- */

export function elementCounts(atoms: { el: string }[]) {
  const c: Record<string, number> = {};
  for (const a of atoms) c[a.el] = (c[a.el] ?? 0) + 1;
  return c;
}

/** Hill order: C, H, then alphabetical (alphabetical throughout when there is no carbon). */
export function hill(c: Record<string, number>) {
  const keys = Object.keys(c);
  const order = c.C ? ["C", ...(c.H ? ["H"] : []), ...keys.filter((k) => k !== "C" && k !== "H").sort()] : keys.sort();
  return order.map((k) => `${k}${c[k] > 1 ? c[k] : ""}`).join("");
}

/** Element counts of a formula string such as "C8H10N4O2", "C2H3O2-", "ClNa" or "C6H12O6.H2O". */
export function parseFormulaCounts(f: string): Record<string, number> | null {
  const c: Record<string, number> = {};
  for (const part of f.replace(/[+-]\d*$/, "").split(".")) {
    const m = part.match(/^(\d*)(.*)$/)!;
    const mult = m[1] ? parseInt(m[1], 10) : 1;
    const body = m[2];
    if (!/^([A-Z][a-z]?\d*)+$/.test(body)) return null;
    for (const t of body.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
      if (!BY_SYMBOL[t[1]]) return null;
      c[t[1]] = (c[t[1]] ?? 0) + (t[2] ? parseInt(t[2], 10) : 1) * mult;
    }
  }
  return c;
}

export function sameCounts(a: Record<string, number>, b: Record<string, number>) {
  const ka = Object.keys(a).filter((k) => a[k]);
  const kb = Object.keys(b).filter((k) => b[k]);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
}

/* ---------- graph helpers ---------- */

export function adjacency(s: Structure) {
  const adj: number[][] = s.atoms.map(() => []);
  for (const b of s.bonds) {
    adj[b.a].push(b.b);
    adj[b.b].push(b.a);
  }
  return adj;
}

export function componentCount(s: Structure) {
  const adj = adjacency(s);
  const seen = new Uint8Array(s.atoms.length);
  let n = 0;
  for (let i = 0; i < s.atoms.length; i++) {
    if (seen[i]) continue;
    n++;
    const st = [i];
    seen[i] = 1;
    while (st.length) {
      const v = st.pop()!;
      for (const w of adj[v])
        if (!seen[w]) {
          seen[w] = 1;
          st.push(w);
        }
    }
  }
  return n;
}

export const dist = (a: MAtom, b: MAtom) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Bounding sphere (centre + radius incl. a van der Waals margin). */
export function bounds(s: Structure) {
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const a of s.atoms) {
    cx += a.x;
    cy += a.y;
    cz += a.z;
  }
  const n = s.atoms.length || 1;
  cx /= n;
  cy /= n;
  cz /= n;
  let r = 0;
  for (const a of s.atoms) r = Math.max(r, Math.hypot(a.x - cx, a.y - cy, a.z - cz) + (BY_SYMBOL[a.el]?.vdwRadius ?? 1.8));
  return { center: [cx, cy, cz] as [number, number, number], radius: r };
}

/* ---------- validation ---------- */

export type CheckStatus = "pass" | "warn" | "fail" | "skip";
export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

/**
 * Measurable checks of a structure. `expected` comes from the identity record (e.g. PubChem
 * properties); nothing is assumed when it is missing.
 */
export function validateStructure(s: Structure, expected: { formula?: string; charge?: number } = {}): Check[] {
  const out: Check[] = [];
  const bad = s.atoms.filter((a) => ![a.x, a.y, a.z].every(Number.isFinite));
  out.push({ id: "coords", label: "Koordinatalar", status: bad.length ? "fail" : "pass", detail: bad.length ? `${bad.length} ta atomda koordinata yo‘q` : `${s.atoms.length} ta atom, hammasi chekli son` });
  const unknown = s.atoms.filter((a) => !BY_SYMBOL[a.el]);
  out.push({ id: "elements", label: "Elementlar", status: unknown.length ? "fail" : "pass", detail: unknown.length ? `Noma’lum belgi: ${[...new Set(unknown.map((a) => a.el || "?"))].join(", ")}` : "Barcha belgilar davriy jadvalda bor" });

  const counts = elementCounts(s.atoms);
  if (expected.formula) {
    const exp = parseFormulaCounts(expected.formula);
    if (!exp) out.push({ id: "formula", label: "Formula mosligi", status: "skip", detail: `Manba formulasi o‘qilmadi: ${expected.formula}` });
    else {
      const ok = sameCounts(exp, counts);
      out.push({ id: "formula", label: "Formula mosligi", status: ok ? "pass" : "fail", detail: ok ? `${hill(counts)} = manbadagi ${expected.formula}` : `Tuzilma ${hill(counts)}, manba ${expected.formula}` });
    }
  }
  const q = s.atoms.reduce((t, a) => t + a.charge, 0);
  if (expected.charge !== undefined)
    out.push({ id: "charge", label: "Umumiy zaryad", status: q === expected.charge ? "pass" : "fail", detail: `Atom zaryadlari yig‘indisi ${q > 0 ? "+" : ""}${q}, manba ${expected.charge > 0 ? "+" : ""}${expected.charge}` });

  if (s.kind === "small") {
    const sum = s.atoms.map(() => 0);
    for (const b of s.bonds) {
      sum[b.a] += b.order;
      sum[b.b] += b.order;
    }
    const viol: string[] = [];
    let checked = 0;
    s.atoms.forEach((a, i) => {
      const allowed = allowedValences(a.el, a.charge);
      if (!allowed.length) return;
      checked++;
      // ions such as Na⁺ / Cl⁻ legitimately have no bonds
      if (sum[i] === 0 && a.charge !== 0) return;
      if (!allowed.includes(sum[i])) viol.push(`${a.el}${i + 1} (${sum[i]})`);
    });
    out.push({
      id: "valence",
      label: "Valentlik",
      status: !checked ? "skip" : viol.length ? "fail" : "pass",
      detail: !checked ? "Bu elementlar uchun valentlik qoidasi yo‘q" : viol.length ? `Ruxsat etilmagan: ${viol.slice(0, 6).join(", ")}` : `${checked} ta atom tekshirildi`,
    });
  }

  if (s.dim === 3) {
    let outl = 0;
    const worst: string[] = [];
    for (const b of s.bonds) {
      const A = s.atoms[b.a];
      const B = s.atoms[b.b];
      const ratio = dist(A, B) / (rcov(A.el) + rcov(B.el));
      if (ratio < 0.7 || ratio > 1.35) {
        outl++;
        if (worst.length < 4) worst.push(`${A.el}${b.a + 1}–${B.el}${b.b + 1} ${dist(A, B).toFixed(2)} Å`);
      }
    }
    const frac = s.bonds.length ? outl / s.bonds.length : 0;
    out.push({
      id: "bondlen",
      label: "Bog‘ uzunliklari",
      status: !s.bonds.length ? "skip" : outl === 0 ? "pass" : frac < 0.02 ? "warn" : "fail",
      detail: !s.bonds.length ? "Bog‘ yo‘q" : outl ? `${outl} ta g‘ayrioddiy: ${worst.join("; ")}` : `${s.bonds.length} ta bog‘ kovalent radiuslar oralig‘ida`,
    });
    // steric clashes between atoms that are not bonded
    const bonded = new Set(s.bonds.map((b) => (b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`)));
    let clashes = 0;
    for (const [i, j] of inferBondPairs(s.atoms, -0.2)) {
      if (bonded.has(`${i}-${j}`)) continue;
      // 1-3 neighbours legitimately come closer than the sum of covalent radii only in tiny rings
      if (dist(s.atoms[i], s.atoms[j]) < 0.75 * (rcov(s.atoms[i].el) + rcov(s.atoms[j].el))) clashes++;
    }
    out.push({ id: "clash", label: "To‘qnashuvlar", status: clashes ? (s.kind === "macro" ? "warn" : "fail") : "pass", detail: clashes ? `${clashes} juft bog‘lanmagan atom haddan tashqari yaqin` : "Bog‘lanmagan atomlar ustma-ust tushmaydi" });
  } else out.push({ id: "dim", label: "Uch o‘lchamlilik", status: "warn", detail: "Faqat tekis (2D) koordinatalar" });

  const comps = componentCount(s);
  out.push({ id: "parts", label: "Bog‘langan qismlar", status: "pass", detail: comps === 1 ? "Yagona bog‘langan tuzilma" : `${comps} ta alohida qism (ionlar, zanjirlar yoki ligandlar)` });
  return out;
}

export const validationOk = (c: Check[]) => !c.some((x) => x.status === "fail");
