/*
 * Minimal SMILES reader (organic subset, bracket atoms, branches, bond orders, "." fragments; no rings)
 * and a VSEPR-based 3D coordinate generator. Geometry is an idealised educational model: bond
 * lengths come from covalent radii, angles from the electron-domain geometry (109.5°, 120°, 180°…).
 */

import { BY_SYMBOL, valenceElectrons } from "./elements";

export interface MolAtom {
  el: string;
  charge: number;
  pos: [number, number, number];
  frag: number;
  lonePairs: number;
  degree: number;
}
export interface MolBond {
  a: number;
  b: number;
  order: number;
}
export interface Molecule {
  atoms: MolAtom[];
  bonds: MolBond[];
  /** true when the substance is ionic and shown as one formula unit of ions */
  ionic: boolean;
}

interface RawAtom {
  el: string;
  charge: number;
  hCount: number | null; // null → implicit (organic subset)
  frag: number;
}

const ORGANIC_VALENCE: Record<string, number[]> = { B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1] };

export function parseSmiles(smiles: string): { atoms: RawAtom[]; bonds: MolBond[] } {
  const atoms: RawAtom[] = [];
  const bonds: MolBond[] = [];
  const stack: number[] = [];
  let prev: number | null = null;
  let order = 1;
  let frag = 0;
  let i = 0;
  const add = (a: RawAtom) => {
    atoms.push(a);
    const idx = atoms.length - 1;
    if (prev !== null) bonds.push({ a: prev, b: idx, order });
    order = 1;
    prev = idx;
  };
  while (i < smiles.length) {
    const ch = smiles[i];
    if (ch === "[") {
      const end = smiles.indexOf("]", i);
      if (end < 0) throw new Error(`SMILES: ] yo‘q (${smiles})`);
      const body = smiles.slice(i + 1, end);
      const m = body.match(/^([A-Z][a-z]?)(H(\d*))?([+-]+|[+-]\d+)?$/);
      if (!m || !BY_SYMBOL[m[1]]) throw new Error(`SMILES: atom tushunilmadi [${body}]`);
      let charge = 0;
      if (m[4]) charge = /\d/.test(m[4]) ? Number(m[4].slice(1)) * (m[4][0] === "+" ? 1 : -1) : m[4].length * (m[4][0] === "+" ? 1 : -1);
      add({ el: m[1], charge, hCount: m[2] ? (m[3] ? Number(m[3]) : 1) : 0, frag });
      i = end + 1;
      continue;
    }
    const two = smiles.slice(i, i + 2);
    if (two === "Cl" || two === "Br") {
      add({ el: two, charge: 0, hCount: null, frag });
      i += 2;
      continue;
    }
    if ("BCNOPSFI".includes(ch)) {
      add({ el: ch, charge: 0, hCount: null, frag });
      i++;
      continue;
    }
    if (ch === "(") stack.push(prev!);
    else if (ch === ")") prev = stack.pop() ?? null;
    else if (ch === "-") order = 1;
    else if (ch === "=") order = 2;
    else if (ch === "#") order = 3;
    else if (ch === ".") {
      prev = null;
      frag++;
    } else throw new Error(`SMILES: “${ch}” qo‘llab-quvvatlanmaydi (${smiles})`);
    i++;
  }
  return { atoms, bonds };
}

type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => scale(a, 1 / (len(a) || 1));

function domainDirections(n: number): V[] {
  const s3 = Math.sqrt(3) / 2;
  switch (n) {
    case 0:
    case 1:
      return [[1, 0, 0]];
    case 2:
      return [
        [1, 0, 0],
        [-1, 0, 0],
      ];
    case 3:
      return [
        [1, 0, 0],
        [-0.5, s3, 0],
        [-0.5, -s3, 0],
      ];
    case 4:
      return (
        [
          [1, 1, 1],
          [1, -1, -1],
          [-1, 1, -1],
          [-1, -1, 1],
        ] as V[]
      ).map(unit);
    case 5:
      return [
        [0, 0, 1],
        [0, 0, -1],
        [1, 0, 0],
        [-0.5, s3, 0],
        [-0.5, -s3, 0],
      ];
    case 6:
      return [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];
    default: {
      // Fibonacci sphere for high coordination numbers
      const out: V[] = [];
      for (let k = 0; k < n; k++) {
        const y = 1 - (2 * (k + 0.5)) / n;
        const r = Math.sqrt(1 - y * y);
        const t = k * Math.PI * (3 - Math.sqrt(5));
        out.push([Math.cos(t) * r, y, Math.sin(t) * r]);
      }
      return out;
    }
  }
}

/** Rotation matrix (as a function) that maps unit vector `from` onto unit vector `to`. */
function rotator(from: V, to: V): (v: V) => V {
  const c = dot(from, to);
  if (c > 0.999999) return (v) => v;
  let axis = cross(from, to);
  if (len(axis) < 1e-6) {
    axis = Math.abs(from[0]) < 0.9 ? cross(from, [1, 0, 0]) : cross(from, [0, 1, 0]);
    axis = unit(axis);
    return (v) => add(scale(axis, 2 * dot(axis, v)), scale(v, -1)); // 180° turn
  }
  axis = unit(axis);
  const s = Math.sqrt(1 - c * c);
  return (v) => add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
}

const BOND_FACTOR = [1, 1, 0.87, 0.78];

/** Builds a 3D model from SMILES (explicit hydrogens are added). */
export function buildMolecule(smiles: string): Molecule {
  const parsed = parseSmiles(smiles);
  const atoms: RawAtom[] = [...parsed.atoms];
  const bonds: MolBond[] = [...parsed.bonds];
  const bondSum = (i: number) => bonds.filter((b) => b.a === i || b.b === i).reduce((s, b) => s + b.order, 0);

  // implicit + bracket hydrogens become real atoms
  const heavy = atoms.length;
  for (let i = 0; i < heavy; i++) {
    const a = atoms[i];
    let h = a.hCount ?? 0;
    if (a.hCount === null) {
      const used = bondSum(i);
      const v = (ORGANIC_VALENCE[a.el] ?? [used]).find((x) => x >= used) ?? used;
      h = v - used;
    }
    for (let k = 0; k < h; k++) {
      atoms.push({ el: "H", charge: 0, hCount: 0, frag: a.frag });
      bonds.push({ a: i, b: atoms.length - 1, order: 1 });
    }
  }

  const n = atoms.length;
  const nbrs: { j: number; order: number }[][] = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    nbrs[b.a].push({ j: b.b, order: b.order });
    nbrs[b.b].push({ j: b.a, order: b.order });
  }
  const lone = atoms.map((a, i) => {
    const ve = valenceElectrons(a.el);
    if (ve === null || a.el === "H") return 0;
    const used = nbrs[i].reduce((s, x) => s + x.order, 0);
    const rem = ve - a.charge - used;
    // isolated metal ions / atoms are drawn as spheres; lone pairs only matter with neighbours
    if (nbrs[i].length === 0) return 0;
    return Math.max(0, Math.ceil(rem / 2));
  });
  const pos: (V | null)[] = Array(n).fill(null);
  const radius = (el: string) => BY_SYMBOL[el]?.covalentRadius ?? 1;

  const frags = [...new Set(atoms.map((a) => a.frag))];
  const fragAtoms = frags.map((f) => atoms.map((a, i) => (a.frag === f ? i : -1)).filter((i) => i >= 0));

  for (const list of fragAtoms) {
    const root = list.reduce((best, i) => (nbrs[i].length > nbrs[best].length || (nbrs[i].length === nbrs[best].length && atoms[i].el !== "H" && atoms[best].el === "H") ? i : best), list[0]);
    pos[root] = [0, 0, 0];
    const queue: { i: number; back: V | null }[] = [{ i: root, back: null }];
    const seen = new Set([root]);
    while (queue.length) {
      const { i, back } = queue.shift()!;
      const children = nbrs[i].filter((x) => !seen.has(x.j));
      const steric = nbrs[i].length + lone[i];
      let dirs = domainDirections(Math.max(steric, 1));
      if (back) {
        const rot = rotator(dirs[0], back);
        dirs = dirs.map(rot).slice(1);
      }
      children.forEach((c, k) => {
        const d = dirs[k] ?? unit([Math.cos(k), Math.sin(k), 0.3]);
        const L = (radius(atoms[i].el) + radius(atoms[c.j].el)) * BOND_FACTOR[c.order];
        pos[c.j] = add(pos[i]!, scale(d, L));
        seen.add(c.j);
        queue.push({ i: c.j, back: scale(d, -1) });
      });
    }
  }

  // centre each fragment, then lay fragments out around the most highly charged one
  const centred = fragAtoms.map((list) => {
    const c = scale(
      list.reduce((s, i) => add(s, pos[i]!), [0, 0, 0] as V),
      1 / list.length,
    );
    list.forEach((i) => (pos[i] = add(pos[i]!, scale(c, -1))));
    const r = Math.max(...list.map((i) => len(pos[i]!) + (atoms[i].el === "H" ? 0.4 : 0.8)));
    const charge = list.reduce((s, i) => s + atoms[i].charge, 0);
    return { list, r, charge };
  });
  const ionic = centred.length > 1;
  if (ionic) {
    const order = [...centred].sort((a, b) => Math.abs(b.charge) - Math.abs(a.charge) || b.list.length - a.list.length);
    const [center, ...rest] = order;
    rest.forEach((f, k) => {
      const ang = (2 * Math.PI * k) / rest.length + (rest.length === 2 ? 0 : Math.PI / 2);
      const dist = center.r + f.r + 0.4;
      const offset: V = rest.length === 1 ? [dist, 0, 0] : [Math.cos(ang) * dist, Math.sin(ang) * dist, 0];
      f.list.forEach((i) => (pos[i] = add(pos[i]!, offset)));
    });
    // recentre whole formula unit
    const all = scale(
      pos.reduce((s, p) => add(s!, p!), [0, 0, 0] as V)!,
      1 / n,
    );
    for (let i = 0; i < n; i++) pos[i] = add(pos[i]!, scale(all, -1));
  }

  return {
    atoms: atoms.map((a, i) => ({ el: a.el, charge: a.charge, pos: pos[i]!, frag: a.frag, lonePairs: lone[i], degree: nbrs[i].length })),
    bonds,
    ionic,
  };
}

/** Element counts of a SMILES model (used by tests to verify every structure matches its formula). */
export function moleculeCounts(m: Molecule) {
  const out: Record<string, number> = {};
  for (const a of m.atoms) out[a.el] = (out[a.el] ?? 0) + 1;
  return out;
}

export function moleculeRadius(m: Molecule) {
  return Math.max(0.8, ...m.atoms.map((a) => len(a.pos as V) + (BY_SYMBOL[a.el]?.covalentRadius ?? 1)));
}

export const GEOMETRY_UZ: Record<string, string> = {
  "2-0": "Chiziqli (180°)",
  "3-0": "Yassi uchburchak (120°)",
  "2-1": "Burchakli (~120°)",
  "4-0": "Tetraedr (109,5°)",
  "3-1": "Uchburchakli piramida (~107°)",
  "2-2": "Burchakli (~104,5°)",
  "1-3": "Chiziqli",
  "5-0": "Trigonal bipiramida",
  "6-0": "Oktaedr (90°)",
};
