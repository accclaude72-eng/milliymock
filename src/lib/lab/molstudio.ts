/*
 * Molecular Studio engine: molecular graph, valence validation, hydrogen filling, SMILES
 * (rings, branches, aromatic atoms, charges) read/write, Hill formula, molar mass, geometry
 * analysis and a small distance-geometry force field that relaxes a structure toward VSEPR
 * ideal geometry. Fidelity: LEVEL 2 (rule-based model) — not a quantum-chemical or
 * molecular-mechanics method; bond lengths come from covalent radii, angles from VSEPR.
 */

import { BY_SYMBOL, valenceElectrons } from "./elements";
import { hillKey } from "./formula";

export type BondOrder = 1 | 2 | 3 | 1.5;
export type Vec = [number, number, number];

export interface SAtom {
  id: number;
  el: string;
  charge: number;
  pos: Vec;
}
export interface SBond {
  a: number;
  b: number;
  order: BondOrder;
}
export interface SMol {
  atoms: SAtom[];
  bonds: SBond[];
}

export const STUDIO_ELEMENTS = ["H", "C", "N", "O", "F", "P", "S", "Cl", "Br", "I", "B", "Si", "Se", "Li", "Na", "K", "Mg", "Ca", "Al"];

/** Allowed (neutral) valences. Hypervalent P/S/Cl are allowed as in textbooks. */
const VALENCES: Record<string, number[]> = {
  H: [1], B: [3], C: [4], N: [3], O: [2], F: [1], Si: [4], P: [3, 5], S: [2, 4, 6], Cl: [1, 3, 5, 7], Br: [1], I: [1, 3, 5, 7], Se: [2, 4, 6],
  Li: [1], Na: [1], K: [1], Mg: [2], Ca: [2], Al: [3],
};

/** Valences allowed for an atom with a formal charge (isoelectronic rule). */
export function allowedValences(el: string, charge: number): number[] {
  const base = VALENCES[el] ?? [4];
  if (!charge) return base;
  const g = BY_SYMBOL[el]?.group ?? 14;
  if (g >= 15) return base.map((v) => v + charge).filter((v) => v >= 0); // N⁺ → 4, O⁻ → 1, O⁺ → 3
  if (g <= 2 || g === 13) return [Math.max(0, base[0] - Math.abs(charge))]; // metals/B⁻ … ionic
  return [Math.max(0, base[0] - Math.abs(charge))]; // C⁺ / C⁻ → 3
}

export function neighbors(m: SMol, id: number) {
  return m.bonds.filter((b) => b.a === id || b.b === id).map((b) => ({ id: b.a === id ? b.b : b.a, order: b.order }));
}

/** Sum of bond orders; aromatic bonds count 1.5. */
export function bondSum(m: SMol, id: number) {
  return neighbors(m, id).reduce((s, n) => s + n.order, 0);
}

export interface AtomStatus {
  id: number;
  status: "ok" | "incomplete" | "over";
  used: number;
  allowed: number[];
  missing: number;
}

/**
 * Valence actually used by an atom. Aromatic bonds are resolved as in a Kekulé structure:
 * each aromatic bond is a σ bond, plus one π bond for atoms that contribute a ring double bond
 * (carbon without an exocyclic C=X; pyridine-type N/P with only two neighbours). Pyrrole-type N
 * and furan/thiophene O/S contribute a lone pair instead.
 */
export function usedValence(m: SMol, a: SAtom) {
  const nb = neighbors(m, a.id);
  const arom = nb.filter((n) => n.order === 1.5).length;
  if (!arom) return bondSum(m, a.id);
  const other = nb.filter((n) => n.order !== 1.5).reduce((s, n) => s + n.order, 0);
  const exoDouble = nb.some((n) => n.order === 2 || n.order === 3);
  let pi = 0;
  if (a.el === "C" || a.el === "B") pi = exoDouble ? 0 : 1;
  else if (a.el === "N" || a.el === "P") pi = nb.length >= 3 || a.charge > 0 ? (a.charge > 0 ? 1 : 0) : 1;
  return arom + other + pi;
}

export function atomStatus(m: SMol, a: SAtom): AtomStatus {
  const used = usedValence(m, a);
  const allowed = allowedValences(a.el, a.charge);
  const fits = allowed.some((v) => Math.abs(v - used) < 1e-9);
  if (fits) return { id: a.id, status: "ok", used, allowed, missing: 0 };
  const higher = allowed.filter((v) => v > used);
  if (higher.length) return { id: a.id, status: "incomplete", used, allowed, missing: Math.round(Math.min(...higher) - used) };
  return { id: a.id, status: "over", used, allowed, missing: 0 };
}

export function validate(m: SMol) {
  const statuses = m.atoms.map((a) => atomStatus(m, a));
  const over = statuses.filter((s) => s.status === "over");
  const incomplete = statuses.filter((s) => s.status === "incomplete");
  const fragments = components(m).length;
  const messages: string[] = [];
  for (const s of over) {
    const a = m.atoms.find((x) => x.id === s.id)!;
    messages.push(`${a.el}${chargeText(a.charge)} (№${s.id}): ${fmt(s.used)} ta bog‘ — ruxsat etilgan valentlik ${s.allowed.join(" yoki ")}. Bunday tuzilish kimyoviy jihatdan mumkin emas.`);
  }
  for (const s of incomplete) {
    const a = m.atoms.find((x) => x.id === s.id)!;
    messages.push(`${a.el}${chargeText(a.charge)} (№${s.id}): yana ${s.missing} ta bog‘ kerak (radikal yoki tugallanmagan). «H bilan to‘ldirish» tugmasi yordam beradi.`);
  }
  if (fragments > 1) messages.push(`Tuzilma ${fragments} ta alohida bo‘lakdan iborat.`);
  return { ok: over.length === 0 && incomplete.length === 0, over, incomplete, fragments, messages, statuses };
}

const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace(".", ","));
export const chargeText = (c: number) => (c === 0 ? "" : `${Math.abs(c) > 1 ? Math.abs(c) : ""}${c > 0 ? "⁺" : "⁻"}`);

export function newId(m: SMol) {
  return Math.max(0, ...m.atoms.map((a) => a.id)) + 1;
}

export function addAtom(m: SMol, el: string, pos: Vec, charge = 0): SMol {
  return { atoms: [...m.atoms, { id: newId(m), el, charge, pos }], bonds: m.bonds };
}

export function removeAtom(m: SMol, id: number): SMol {
  return { atoms: m.atoms.filter((a) => a.id !== id), bonds: m.bonds.filter((b) => b.a !== id && b.b !== id) };
}

/** Creates a bond, or sets the order of an existing one. Order 0 removes it. */
export function setBond(m: SMol, a: number, b: number, order: BondOrder | 0): SMol {
  if (a === b) return m;
  const rest = m.bonds.filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a)));
  return { atoms: m.atoms, bonds: order ? [...rest, { a, b, order }] : rest };
}

export function findBond(m: SMol, a: number, b: number) {
  return m.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
}

/** Adds hydrogens so every heavy atom reaches its lowest sufficient valence. */
export function fillHydrogens(m: SMol): SMol {
  let out: SMol = { atoms: [...m.atoms], bonds: [...m.bonds] };
  for (const a of m.atoms) {
    if (a.el === "H" || ["Li", "Na", "K", "Mg", "Ca", "Al"].includes(a.el)) continue;
    const s = atomStatus(out, a);
    if (s.status !== "incomplete") continue;
    for (let k = 0; k < s.missing; k++) {
      const dir = randomUnit(a.id * 31 + k * 7);
      const pos: Vec = [a.pos[0] + dir[0], a.pos[1] + dir[1], a.pos[2] + dir[2]];
      out = addAtom(out, "H", pos);
      out = setBond(out, a.id, out.atoms[out.atoms.length - 1].id, 1);
    }
  }
  return out;
}

export function removeHydrogens(m: SMol): SMol {
  const hs = new Set(m.atoms.filter((a) => a.el === "H" && neighbors(m, a.id).every((n) => m.atoms.find((x) => x.id === n.id)?.el !== "H")).map((a) => a.id));
  return { atoms: m.atoms.filter((a) => !hs.has(a.id)), bonds: m.bonds.filter((b) => !hs.has(b.a) && !hs.has(b.b)) };
}

function randomUnit(seed: number): Vec {
  const r = (k: number) => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const u = r(1) * 2 - 1;
  const t = r(2) * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return [s * Math.cos(t), u, s * Math.sin(t)];
}

/* ---------------------------------------------------------------- properties */

export function counts(m: SMol) {
  const c: Record<string, number> = {};
  for (const a of m.atoms) c[a.el] = (c[a.el] ?? 0) + 1;
  return c;
}
export const totalCharge = (m: SMol) => m.atoms.reduce((s, a) => s + a.charge, 0);
export function formula(m: SMol) {
  if (!m.atoms.length) return "";
  return hillKey(counts(m), 0) + (totalCharge(m) ? chargeText(totalCharge(m)) : "");
}
export function molarMass(m: SMol) {
  return m.atoms.reduce((s, a) => s + (BY_SYMBOL[a.el]?.mass ?? 0), 0);
}

export function components(m: SMol) {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const a of m.atoms) {
    if (seen.has(a.id)) continue;
    const comp: number[] = [];
    const stack = [a.id];
    seen.add(a.id);
    while (stack.length) {
      const x = stack.pop()!;
      comp.push(x);
      for (const n of neighbors(m, x)) {
        if (seen.has(n.id)) continue;
        seen.add(n.id);
        stack.push(n.id);
      }
    }
    out.push(comp);
  }
  return out;
}

/** Lone pairs on a main-group atom (used for VSEPR). */
export function lonePairs(m: SMol, a: SAtom) {
  const ve = valenceElectrons(a.el);
  if (ve === null || a.el === "H") return 0;
  const used = bondSum(m, a.id);
  const rem = ve - a.charge - Math.round(used);
  return Math.max(0, Math.floor(rem / 2));
}

export function steric(m: SMol, a: SAtom) {
  const nb = neighbors(m, a.id);
  if (nb.some((n) => n.order === 1.5)) return 3; // aromatic → sp²
  return nb.length + lonePairs(m, a);
}

const GEOMETRY: Record<string, string> = {
  "2-0": "chiziqli (180°)",
  "3-0": "yassi uchburchak (120°)",
  "2-1": "burchakli (~118°)",
  "4-0": "tetraedr (109,5°)",
  "3-1": "uchburchakli piramida (~107°)",
  "2-2": "burchakli (~104,5°)",
  "5-0": "trigonal bipiramida",
  "6-0": "oktaedr",
  "4-2": "kvadrat yassi",
  "3-2": "T-shakl",
  "2-3": "chiziqli",
  "4-1": "«qayiqcha» (see-saw)",
  "5-1": "kvadrat piramida",
};
export function hybridization(st: number) {
  return st <= 2 ? "sp" : st === 3 ? "sp²" : st === 4 ? "sp³" : st === 5 ? "sp³d" : "sp³d²";
}
export function geometryOf(m: SMol, a: SAtom) {
  const nb = neighbors(m, a.id).length;
  const lp = neighbors(m, a.id).some((n) => n.order === 1.5) ? 0 : lonePairs(m, a);
  return nb >= 2 ? (GEOMETRY[`${nb}-${lp}`] ?? `${nb} bog‘, ${lp} juft`) : null;
}

/** Ideal bond angle (degrees) around an atom, with the usual lone-pair compression. */
export function idealAngle(m: SMol, a: SAtom) {
  const st = steric(m, a);
  const lp = neighbors(m, a.id).some((n) => n.order === 1.5) ? 0 : lonePairs(m, a);
  if (st <= 2) return 180;
  if (st === 3) return lp === 1 ? 118 : 120;
  if (st === 4) return lp === 0 ? 109.47 : lp === 1 ? 107 : 104.5;
  if (st === 5) return 90; // treated with 90°/120° mixed below
  return 90;
}

export function bondLength(m: SMol, b: SBond) {
  const A = m.atoms.find((x) => x.id === b.a)!;
  const B = m.atoms.find((x) => x.id === b.b)!;
  const f = b.order === 2 ? 0.87 : b.order === 3 ? 0.78 : b.order === 1.5 ? 0.92 : 1;
  return ((BY_SYMBOL[A.el]?.covalentRadius ?? 1) + (BY_SYMBOL[B.el]?.covalentRadius ?? 1)) * f;
}

/* ---------------------------------------------------------------- geometry */

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function distance(m: SMol, i: number, j: number) {
  const a = m.atoms.find((x) => x.id === i)!;
  const b = m.atoms.find((x) => x.id === j)!;
  return len(sub(a.pos, b.pos));
}
export function angle(m: SMol, i: number, j: number, k: number) {
  const P = (id: number) => m.atoms.find((x) => x.id === id)!.pos;
  const u = sub(P(i), P(j));
  const v = sub(P(k), P(j));
  return (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (len(u) * len(v) || 1)))) * 180) / Math.PI;
}
export function dihedral(m: SMol, i: number, j: number, k: number, l: number) {
  const P = (id: number) => m.atoms.find((x) => x.id === id)!.pos;
  const b0 = sub(P(i), P(j));
  const b1 = sub(P(k), P(j));
  const b2 = sub(P(l), P(k));
  const n1 = cross(b0, b1);
  const n2 = cross(b1, b2);
  const m1 = cross(n1, scaleV(b1, 1 / (len(b1) || 1)));
  return (Math.atan2(dot(m1, n2), dot(n1, n2)) * 180) / Math.PI;
}
const scaleV = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];

/**
 * Distance-geometry relaxation: springs for bonds (covalent radii), 1-3 distances from the
 * VSEPR ideal angle, a planarity term for sp² centres and soft repulsion between non-bonded
 * atoms. Returns a new molecule; never changes the graph.
 */
export function optimizeGeometry(m: SMol, iterations = 1500): SMol {
  if (m.atoms.length < 2) return m;
  const idx = new Map(m.atoms.map((a, i) => [a.id, i]));
  const P = m.atoms.map((a, i) => {
    const r = randomUnit(a.id * 3 + i);
    return [a.pos[0] + r[0] * 0.05, a.pos[1] + r[1] * 0.05, a.pos[2] + r[2] * 0.05] as Vec;
  });
  type Spring = { i: number; j: number; d: number; k: number; repulse?: boolean };
  const springs: Spring[] = [];
  const bonded = new Set<string>();
  const key = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`);
  for (const b of m.bonds) {
    const i = idx.get(b.a)!;
    const j = idx.get(b.b)!;
    springs.push({ i, j, d: bondLength(m, b), k: 1 });
    bonded.add(key(i, j));
  }
  const planar: { c: number; n: number[] }[] = [];
  const linear: { c: number; n: number[] }[] = [];
  for (const a of m.atoms) {
    const nb = neighbors(m, a.id);
    const st = steric(m, a);
    const th = (idealAngle(m, a) * Math.PI) / 180;
    for (let x = 0; x < nb.length; x++)
      for (let y = x + 1; y < nb.length; y++) {
        const bx = findBond(m, a.id, nb[x].id)!;
        const by = findBond(m, a.id, nb[y].id)!;
        const r1 = bondLength(m, bx);
        const r2 = bondLength(m, by);
        let t = th;
        if (st === 6 || (st === 5 && nb.length > 2)) t = Math.PI / 2; // octahedral/tbp: 90° neighbours dominate
        const d = Math.sqrt(r1 * r1 + r2 * r2 - 2 * r1 * r2 * Math.cos(t));
        const i = idx.get(nb[x].id)!;
        const j = idx.get(nb[y].id)!;
        if (!bonded.has(key(i, j))) springs.push({ i, j, d, k: st >= 5 ? 0.15 : st <= 2 ? 1.5 : 0.5 });
        bonded.add(key(i, j));
      }
    if (st === 3 && nb.length === 3) planar.push({ c: idx.get(a.id)!, n: nb.map((n) => idx.get(n.id)!) });
    if (st <= 2 && nb.length === 2) linear.push({ c: idx.get(a.id)!, n: nb.map((n) => idx.get(n.id)!) });
  }
  const n = P.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) if (!bonded.has(key(i, j))) springs.push({ i, j, d: 2.4, k: 0.08, repulse: true });

  let step = 0.08;
  for (let it = 0; it < iterations; it++) {
    const F: Vec[] = P.map(() => [0, 0, 0]);
    for (const s of springs) {
      const v = sub(P[s.j], P[s.i]);
      const d = len(v) || 1e-6;
      if (s.repulse && d >= s.d) continue;
      const f = s.k * (d - s.d);
      const u = scaleV(v, f / d);
      F[s.i] = [F[s.i][0] + u[0], F[s.i][1] + u[1], F[s.i][2] + u[2]];
      F[s.j] = [F[s.j][0] - u[0], F[s.j][1] - u[1], F[s.j][2] - u[2]];
    }
    // sp² planarity: pull the centre into the plane of its three neighbours
    for (const p of planar) {
      const [a, b, c] = p.n.map((k) => P[k]);
      const nrm = cross(sub(b, a), sub(c, a));
      const L = len(nrm);
      if (L < 1e-6) continue;
      const nn = scaleV(nrm, 1 / L);
      const off = dot(sub(P[p.c], a), nn);
      const corr = scaleV(nn, -0.5 * off);
      F[p.c] = [F[p.c][0] + corr[0], F[p.c][1] + corr[1], F[p.c][2] + corr[2]];
      for (const k of p.n) F[k] = [F[k][0] - corr[0] / 3, F[k][1] - corr[1] / 3, F[k][2] - corr[2] / 3];
    }
    // sp centres: pull the atom onto the line through its two neighbours
    for (const l of linear) {
      const [a, b] = l.n.map((k) => P[k]);
      const ab = sub(b, a);
      const L2 = dot(ab, ab) || 1e-9;
      const t = dot(sub(P[l.c], a), ab) / L2;
      const foot: Vec = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
      const corr = scaleV(sub(foot, P[l.c]), 0.5);
      F[l.c] = [F[l.c][0] + corr[0], F[l.c][1] + corr[1], F[l.c][2] + corr[2]];
      for (const k of l.n) F[k] = [F[k][0] - corr[0] / 2, F[k][1] - corr[1] / 2, F[k][2] - corr[2] / 2];
    }
    for (let i = 0; i < n; i++) {
      const f = F[i];
      const fl = len(f);
      const lim = fl > 0.3 ? 0.3 / fl : 1;
      P[i] = [P[i][0] + f[0] * step * lim, P[i][1] + f[1] * step * lim, P[i][2] + f[2] * step * lim];
    }
    if (it > iterations * 0.6) step *= 0.997;
  }
  // centre
  const c = P.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n] as Vec, [0, 0, 0] as Vec);
  return { atoms: m.atoms.map((a, i) => ({ ...a, pos: sub(P[i], c) })), bonds: m.bonds };
}

/** RMS deviation of bond lengths and angles from their ideal values (quality of the geometry). */
export function geometryError(m: SMol) {
  let sb = 0;
  for (const b of m.bonds) sb += (distance(m, b.a, b.b) - bondLength(m, b)) ** 2;
  let sa = 0;
  let na = 0;
  for (const a of m.atoms) {
    const nb = neighbors(m, a.id);
    if (nb.length < 2 || steric(m, a) > 4) continue;
    for (let x = 0; x < nb.length; x++)
      for (let y = x + 1; y < nb.length; y++) {
        sa += (angle(m, nb[x].id, a.id, nb[y].id) - idealAngle(m, a)) ** 2;
        na++;
      }
  }
  return { bondRms: Math.sqrt(sb / Math.max(1, m.bonds.length)), angleRms: Math.sqrt(sa / Math.max(1, na)) };
}

/* ---------------------------------------------------------------- SMILES */

const ORGANIC = ["Cl", "Br", "B", "C", "N", "O", "P", "S", "F", "I"];
const AROMATIC = ["c", "n", "o", "s", "p"];

export class SmilesError extends Error {}

/** SMILES reader with rings (1–9, %nn), branches, aromatic atoms and bracket atoms. Adds hydrogens. */
export function fromSmiles(smiles: string): SMol {
  const s = smiles.trim();
  if (!s) throw new SmilesError("SMILES bo‘sh");
  const atoms: (SAtom & { aromatic: boolean; hCount: number | null })[] = [];
  const bonds: SBond[] = [];
  const stack: (number | null)[] = [];
  const rings = new Map<number, { atom: number; order: BondOrder | null }>();
  let prev: number | null = null;
  let pending: BondOrder | null = null;
  let i = 0;
  const push = (el: string, aromatic: boolean, charge: number, hCount: number | null) => {
    const id = atoms.length + 1;
    atoms.push({ id, el, charge, pos: [0, 0, 0], aromatic, hCount });
    if (prev !== null) {
      const order: BondOrder = pending ?? (aromatic && atoms[prev - 1].aromatic ? 1.5 : 1);
      bonds.push({ a: prev, b: id, order });
    }
    pending = null;
    prev = id;
  };
  while (i < s.length) {
    const ch = s[i];
    if (ch === "[") {
      const end = s.indexOf("]", i);
      if (end < 0) throw new SmilesError("“]” yopilmagan");
      const body = s.slice(i + 1, end);
      const m = body.match(/^(\d+)?([A-Z][a-z]?|[cnosp])(@*)(H\d*)?([+-]\d*|[+]+|[-]+)?$/);
      if (!m) throw new SmilesError(`[${body}] tushunilmadi`);
      const aromatic = /^[cnosp]$/.test(m[2]);
      const el = aromatic ? m[2].toUpperCase() : m[2];
      if (!BY_SYMBOL[el]) throw new SmilesError(`“${el}” — noma’lum element`);
      let charge = 0;
      if (m[5]) charge = /\d/.test(m[5]) ? Number(m[5].slice(1)) * (m[5][0] === "+" ? 1 : -1) : m[5].length * (m[5][0] === "+" ? 1 : -1);
      const h = m[4] ? (m[4].length > 1 ? Number(m[4].slice(1)) : 1) : 0;
      push(el, aromatic, charge, h);
      i = end + 1;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === "Cl" || two === "Br") {
      push(two, false, 0, null);
      i += 2;
      continue;
    }
    if (ORGANIC.includes(ch)) {
      push(ch, false, 0, null);
      i++;
      continue;
    }
    if (AROMATIC.includes(ch)) {
      push(ch.toUpperCase(), true, 0, null);
      i++;
      continue;
    }
    if (ch === "(") {
      stack.push(prev);
      i++;
      continue;
    }
    if (ch === ")") {
      if (!stack.length) throw new SmilesError("ortiqcha “)”");
      prev = stack.pop()!;
      i++;
      continue;
    }
    if (ch === "-" || ch === "=" || ch === "#" || ch === ":") {
      pending = ch === "-" ? 1 : ch === "=" ? 2 : ch === "#" ? 3 : 1.5;
      i++;
      continue;
    }
    if (ch === "/" || ch === "\\") {
      i++; // stereo marks ignored
      continue;
    }
    if (ch === ".") {
      prev = null;
      i++;
      continue;
    }
    if (/\d/.test(ch) || ch === "%") {
      const num = ch === "%" ? Number(s.slice(i + 1, i + 3)) : Number(ch);
      i += ch === "%" ? 3 : 1;
      if (prev === null) throw new SmilesError("halqa raqami atomdan oldin kelgan");
      const open = rings.get(num);
      if (open) {
        const aro = atoms[prev - 1].aromatic && atoms[open.atom - 1].aromatic;
        bonds.push({ a: open.atom, b: prev, order: pending ?? open.order ?? (aro ? 1.5 : 1) });
        rings.delete(num);
        pending = null;
      } else {
        rings.set(num, { atom: prev, order: pending });
        pending = null;
      }
      continue;
    }
    throw new SmilesError(`“${ch}” belgisi qo‘llab-quvvatlanmaydi`);
  }
  if (rings.size) throw new SmilesError(`yopilmagan halqa: ${[...rings.keys()].join(", ")}`);
  if (stack.length) throw new SmilesError("“(” yopilmagan");
  let mol: SMol = { atoms: atoms.map(({ id, el, charge, pos }) => ({ id, el, charge, pos })), bonds };
  // implicit / bracket hydrogens
  for (const a of atoms) {
    let h = a.hCount;
    if (h === null) {
      if (a.aromatic) h = a.el === "C" && neighbors(mol, a.id).length < 3 ? 1 : 0;
      else {
        const used = bondSum(mol, a.id);
        const target = allowedValences(a.el, a.charge).find((v) => v >= used - 1e-9) ?? used;
        h = Math.max(0, Math.round(target - used));
      }
    }
    for (let k = 0; k < h; k++) {
      const nid = mol.atoms.length ? Math.max(...mol.atoms.map((x) => x.id)) + 1 : 1;
      mol = { atoms: [...mol.atoms, { id: nid, el: "H", charge: 0, pos: [0, 0, 0] }], bonds: [...mol.bonds, { a: a.id, b: nid, order: 1 }] };
    }
  }
  // initial layout: spread atoms on a helix-ish path so the optimiser starts untangled
  mol = { atoms: mol.atoms.map((a, k) => ({ ...a, pos: [Math.cos(k * 1.3) * (1 + k * 0.15), Math.sin(k * 0.7) * 1.2, Math.sin(k * 1.3) * (1 + k * 0.15)] as Vec })), bonds: mol.bonds };
  return optimizeGeometry(mol, 2500);
}

/** SMILES writer (hydrogens implicit where possible). Not canonical. */
export function toSmiles(m: SMol): string {
  const heavy = m.atoms.filter((a) => a.el !== "H");
  if (!heavy.length) return m.atoms.length === 1 ? "[H]" : m.atoms.length ? "[H][H]" : "";
  const heavyIds = new Set(heavy.map((a) => a.id));
  const visited = new Set<number>();
  const ringLabels = new Map<string, number>();
  let ringCounter = 1;
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  // find ring-closure edges with a DFS spanning tree
  const treeEdges = new Set<string>();
  const order: number[] = [];
  const dfs1 = (id: number, parent: number | null) => {
    visited.add(id);
    order.push(id);
    for (const n of neighbors(m, id)) {
      if (!heavyIds.has(n.id) || n.id === parent) continue;
      if (!visited.has(n.id)) {
        treeEdges.add(key(id, n.id));
        dfs1(n.id, id);
      }
    }
  };
  const parts: string[] = [];
  const done = new Set<number>();
  for (const start of heavy) {
    if (visited.has(start.id)) continue;
    dfs1(start.id, null);
  }
  const closures = new Map<number, string[]>();
  for (const b of m.bonds) {
    if (!heavyIds.has(b.a) || !heavyIds.has(b.b) || treeEdges.has(key(b.a, b.b))) continue;
    const label = ringCounter++;
    ringLabels.set(key(b.a, b.b), label);
    const sym = bondSym(b.order, m, b.a, b.b);
    const lab = label < 10 ? String(label) : `%${label}`;
    closures.set(b.a, [...(closures.get(b.a) ?? []), sym + lab]);
    closures.set(b.b, [...(closures.get(b.b) ?? []), sym + lab]);
  }
  const atomText = (a: SAtom) => {
    const h = neighbors(m, a.id).filter((n) => m.atoms.find((x) => x.id === n.id)?.el === "H").length;
    const aromatic = neighbors(m, a.id).some((n) => n.order === 1.5);
    const sym = aromatic && ["C", "N", "O", "S", "P"].includes(a.el) ? a.el.toLowerCase() : a.el;
    const heavyUsed = neighbors(m, a.id).filter((n) => heavyIds.has(n.id)).reduce((s, n) => s + n.order, 0);
    const organicOk = ORGANIC.includes(a.el) && a.charge === 0;
    const implicitH = (() => {
      if (!organicOk) return -1;
      const allowed = allowedValences(a.el, 0);
      if (aromatic) return a.el === "C" ? (neighbors(m, a.id).filter((n) => heavyIds.has(n.id)).length >= 3 ? 0 : 1) : 0;
      const v = allowed.find((x) => x >= heavyUsed) ?? heavyUsed;
      return Math.round(v - heavyUsed);
    })();
    if (organicOk && implicitH === h) return sym;
    return `[${sym}${h ? `H${h > 1 ? h : ""}` : ""}${a.charge ? (a.charge > 0 ? "+" : "-") + (Math.abs(a.charge) > 1 ? Math.abs(a.charge) : "") : ""}]`;
  };
  const write = (id: number, parent: number | null): string => {
    done.add(id);
    const a = m.atoms.find((x) => x.id === id)!;
    let out = atomText(a) + (closures.get(id) ?? []).join("");
    const kids = neighbors(m, id).filter((n) => heavyIds.has(n.id) && n.id !== parent && treeEdges.has(key(id, n.id)) && !done.has(n.id));
    kids.forEach((n, i) => {
      const sub = bondSym(n.order, m, id, n.id) + write(n.id, id);
      out += i < kids.length - 1 ? `(${sub})` : sub;
    });
    return out;
  };
  for (const start of order) if (!done.has(start)) parts.push(write(start, null));
  // free H2 / lone H atoms
  const lonelyH = m.atoms.filter((a) => a.el === "H" && neighbors(m, a.id).every((n) => m.atoms.find((x) => x.id === n.id)?.el === "H"));
  if (lonelyH.length) parts.push(...Array(Math.ceil(lonelyH.length / 2)).fill("[H][H]"));
  return parts.join(".");
}

function bondSym(order: BondOrder, m: SMol, a: number, b: number) {
  if (order === 2) return "=";
  if (order === 3) return "#";
  if (order === 1.5) {
    const arom = (id: number) => neighbors(m, id).some((n) => n.order === 1.5);
    return arom(a) && arom(b) ? "" : ":";
  }
  return "";
}

/* ---------------------------------------------------------------- functional groups */

export function functionalGroups(m: SMol): string[] {
  const el = (id: number) => m.atoms.find((a) => a.id === id)?.el;
  const found = new Set<string>();
  for (const a of m.atoms) {
    const nb = neighbors(m, a.id);
    if (a.el === "O") {
      const heavy = nb.filter((n) => el(n.id) !== "H");
      const hs = nb.filter((n) => el(n.id) === "H").length;
      if (heavy.length === 1 && hs === 1 && el(heavy[0].id) === "C") {
        const c = heavy[0].id;
        const carbonyl = neighbors(m, c).some((x) => el(x.id) === "O" && x.order === 2);
        found.add(carbonyl ? "karboksil guruh (–COOH)" : "gidroksil guruh (–OH, spirt/fenol)");
      }
      if (heavy.length === 2 && heavy.every((h) => el(h.id) === "C") && nb.every((n) => n.order === 1)) {
        const ester = heavy.some((h) => neighbors(m, h.id).some((x) => el(x.id) === "O" && x.order === 2));
        found.add(ester ? "murakkab efir (–COO–)" : "oddiy efir (C–O–C)");
      }
    }
    if (a.el === "C") {
      const dO = nb.find((n) => el(n.id) === "O" && n.order === 2);
      if (dO) {
        const others = nb.filter((n) => n !== dO);
        const hasOH = others.some((n) => el(n.id) === "O");
        const hasN = others.some((n) => el(n.id) === "N");
        if (hasN) found.add("amid (–CONH–)");
        else if (!hasOH) found.add(others.some((n) => el(n.id) === "H") ? "aldegid (–CHO)" : "keton (C=O)");
      }
      if (nb.some((n) => el(n.id) === "C" && n.order === 2)) found.add("alken (C=C)");
      if (nb.some((n) => el(n.id) === "C" && n.order === 3)) found.add("alkin (C≡C)");
      if (nb.some((n) => el(n.id) === "N" && n.order === 3)) found.add("nitril (–C≡N)");
      if (nb.some((n) => ["F", "Cl", "Br", "I"].includes(el(n.id) ?? ""))) found.add("galogenli birikma (C–X)");
    }
    if (a.el === "N" && nb.every((n) => n.order === 1) && !a.charge) {
      const c = nb.filter((n) => el(n.id) === "C");
      const isAmide = c.some((x) => neighbors(m, x.id).some((y) => el(y.id) === "O" && y.order === 2));
      if (c.length && !isAmide) found.add("amin (–NH₂ / –NHR)");
    }
  }
  if (m.bonds.some((b) => b.order === 1.5)) found.add("aromatik halqa");
  return [...found];
}

/* ---------------------------------------------------------------- library */

export const PRESETS: { name: string; smiles: string; note?: string }[] = [
  { name: "Suv", smiles: "O" },
  { name: "Karbonat angidrid", smiles: "O=C=O" },
  { name: "Metan", smiles: "C" },
  { name: "Ammiak", smiles: "N" },
  { name: "Vodorod peroksid", smiles: "OO" },
  { name: "Etilen", smiles: "C=C" },
  { name: "Atsetilen", smiles: "C#C" },
  { name: "Etanol", smiles: "CCO" },
  { name: "Dimetil efir", smiles: "COC" },
  { name: "Sirka kislota", smiles: "CC(=O)O" },
  { name: "Atseton", smiles: "CC(=O)C" },
  { name: "Formaldegid", smiles: "C=O" },
  { name: "Benzol", smiles: "c1ccccc1" },
  { name: "Fenol", smiles: "Oc1ccccc1" },
  { name: "Siklogeksan", smiles: "C1CCCCC1" },
  { name: "Glitsin", smiles: "NCC(=O)O" },
  { name: "Mochevina", smiles: "NC(=O)N" },
  { name: "Glyukoza (halqa)", smiles: "OCC1OC(O)C(O)C(O)C1O" },
  { name: "Kofein", smiles: "Cn1cnc2c1c(=O)n(C)c(=O)n2C", note: "aromatik geterohalqa" },
  { name: "Aspirin", smiles: "CC(=O)Oc1ccccc1C(=O)O" },
  { name: "Sulfat kislota", smiles: "OS(=O)(=O)O" },
  { name: "Nitrat ioni", smiles: "[O-][N+](=O)[O-]" },
  { name: "Ammoniy ioni", smiles: "[NH4+]" },
  { name: "Oltingugurt geksaftorid", smiles: "FS(F)(F)(F)(F)F" },
];

/** Known structures that match a molecular formula (isomers in the library). */
export function presetsForFormula(text: string) {
  const want = text.replace(/\s+/g, "");
  return PRESETS.filter((p) => {
    try {
      return formula(fromSmilesCached(p.smiles)) === want;
    } catch {
      return false;
    }
  });
}

const cache = new Map<string, SMol>();
export function fromSmilesCached(s: string) {
  if (!cache.has(s)) cache.set(s, fromSmiles(s));
  return cache.get(s)!;
}

/* ---------------------------------------------------------------- project file */

export interface StudioProject {
  format: "milliy-mock/molecular-studio";
  version: 1;
  name: string;
  savedAt: string;
  molecule: SMol;
}

export function toProject(name: string, m: SMol): StudioProject {
  return { format: "milliy-mock/molecular-studio", version: 1, name, savedAt: new Date().toISOString(), molecule: m };
}

export function fromProject(json: unknown): { name: string; molecule: SMol } {
  const p = json as Partial<StudioProject>;
  if (p?.format !== "milliy-mock/molecular-studio" || p.version !== 1 || !p.molecule) throw new Error("Bu Molecular Studio loyiha fayli emas");
  const atoms = (p.molecule.atoms ?? []).filter((a) => BY_SYMBOL[a.el] && Array.isArray(a.pos) && a.pos.length === 3 && a.pos.every(Number.isFinite));
  if (atoms.length > 400) throw new Error("Juda katta molekula (400 atomdan ko‘p)");
  const ids = new Set(atoms.map((a) => a.id));
  const bonds = (p.molecule.bonds ?? []).filter((b) => ids.has(b.a) && ids.has(b.b) && [1, 2, 3, 1.5].includes(b.order));
  return { name: String(p.name ?? "Molekula").slice(0, 80), molecule: { atoms: atoms.map((a) => ({ id: a.id, el: a.el, charge: Math.max(-3, Math.min(3, Math.round(a.charge || 0))), pos: a.pos })), bonds } };
}
