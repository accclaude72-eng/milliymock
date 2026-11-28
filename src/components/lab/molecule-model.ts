/*
 * Builds the molecular-level picture of a balanced reaction: every reactant atom is matched to a
 * product atom of the same element (whole fragments such as SO₄²⁻ are matched first so they stay
 * intact), which tells the animation which bonds break, which form and which persist.
 */

import type { Analysis, Species } from "@/lib/lab/analyze";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { buildMolecule, type Molecule } from "@/lib/lab/molecule";

export interface ModelAtom {
  el: string;
  charge: number;
  start: [number, number, number];
  end: [number, number, number];
  /** species index (into analysis.species) and copy number on each side */
  from: { species: number; copy: number; local: number };
  to: { species: number; copy: number; local: number } | null;
  degreeFrom: number;
  degreeTo: number;
  /** only when atoms could not be matched: reactant atoms fade out, product atoms fade in */
  fade?: "out" | "in";
}

export interface ModelBond {
  a: number;
  b: number;
  order: number;
  kind: "keep" | "break" | "form";
}

export interface ModelMolecule {
  species: number;
  side: "reactant" | "product";
  center: [number, number, number];
  radius: number;
  atoms: number[];
}

export interface ReactionModel {
  atoms: ModelAtom[];
  bonds: ModelBond[];
  molecules: ModelMolecule[];
  extent: number;
  mapped: boolean;
  /** species drawn from a real structure (false → generic atom cluster, conceptual) */
  structural: boolean[];
  reducedCopies: boolean;
}

function genericMolecule(counts: Record<string, number>): Molecule {
  const els = Object.entries(counts).flatMap(([el, n]) => Array(n).fill(el) as string[]);
  const n = els.length;
  const r = n === 1 ? 0 : 0.6 + 0.25 * Math.cbrt(n);
  const atoms = els.map((el, k) => {
    const y = n === 1 ? 0 : 1 - (2 * (k + 0.5)) / n;
    const rr = Math.sqrt(Math.max(0, 1 - y * y));
    const t = k * Math.PI * (3 - Math.sqrt(5));
    return { el, charge: 0, pos: [Math.cos(t) * rr * r, y * r, Math.sin(t) * rr * r] as [number, number, number], frag: 0, lonePairs: 0, degree: 0 };
  });
  return { atoms, bonds: [], ionic: false };
}

const radiusOf = (m: Molecule) => Math.max(0.9, ...m.atoms.map((a) => Math.hypot(...a.pos) + (BY_SYMBOL[a.el]?.covalentRadius ?? 1) * 0.9));

export function buildReactionModel(analysis: Analysis): ReactionModel {
  const species = analysis.species;
  const mols = species.map((s) => (s.sub ? buildMolecule(s.sub.smiles) : genericMolecule(s.formula.counts)));
  const structural = species.map((s) => !!s.sub);
  let copies = species.map((s) => Math.max(1, Math.round(s.coef)));
  const totalAtoms = species.reduce((sum, s, i) => sum + copies[i] * mols[i].atoms.length, 0) / 2;
  let reducedCopies = false;
  if (totalAtoms > 260) {
    copies = copies.map(() => 1);
    reducedCopies = true;
  }

  const molecules: ModelMolecule[] = [];
  const sideAtoms: Record<"reactant" | "product", { el: string; charge: number; pos: [number, number, number]; species: number; copy: number; local: number; frag: number; degree: number; mol: number }[]> = { reactant: [], product: [] };
  let extent = 2;

  for (const side of ["reactant", "product"] as const) {
    const inst: { si: number; copy: number }[] = [];
    species.forEach((s, si) => {
      if (s.side === side) for (let c = 0; c < copies[si]; c++) inst.push({ si, copy: c });
    });
    const cell = Math.max(...inst.map(({ si }) => radiusOf(mols[si]))) * 2 + 0.9;
    // released gases are laid out as a separate group above the rest (they leave the mixture)
    const isGas = (si: number) => side === "product" && species[si].state === "g" && inst.some((x) => species[x.si].state !== "g");
    const groupsOf = [inst.filter((x) => !isGas(x.si)), inst.filter((x) => isGas(x.si))];
    const place = new Map<string, [number, number]>();
    let lowerRows = 0;
    groupsOf.forEach((g, gi) => {
      if (!g.length) return;
      const cols = g.length <= 4 ? g.length : Math.ceil(Math.sqrt(g.length * 1.6));
      const rows = Math.ceil(g.length / cols);
      extent = Math.max(extent, (cols * cell) / 2, (rows * cell) / 2 + (gi ? lowerRows * cell : 0));
      if (gi === 0) lowerRows = rows;
      const lift = gi ? ((lowerRows + rows) / 2) * cell + 1.4 : 0;
      g.forEach((x, k) => place.set(`${x.si}|${x.copy}`, [((k % cols) - (cols - 1) / 2) * cell, -(Math.floor(k / cols) - (rows - 1) / 2) * cell + lift]));
    });
    inst.forEach(({ si, copy }, k) => {
      const [cx, cy] = place.get(`${si}|${copy}`)!;
      const cz = ((k * 7) % 3) * 0.25 - 0.25;
      const m = mols[si];
      const ids: number[] = [];
      m.atoms.forEach((a, local) => {
        sideAtoms[side].push({ el: a.el, charge: a.charge, pos: [cx + a.pos[0], cy + a.pos[1], cz + a.pos[2]], species: si, copy, local, frag: a.frag, degree: a.degree, mol: molecules.length });
        ids.push(sideAtoms[side].length - 1);
      });
      molecules.push({ species: si, side, center: [cx, cy, cz], radius: radiusOf(m), atoms: ids });
    });
  }

  const R = sideAtoms.reactant;
  const P = sideAtoms.product;
  const count = (l: typeof R) => l.reduce<Record<string, number>>((m, a) => ((m[a.el] = (m[a.el] ?? 0) + 1), m), {});
  const cr = count(R);
  const cp = count(P);
  const mapped = !reducedCopies && Object.keys({ ...cr, ...cp }).every((el) => cr[el] === cp[el]);

  const pToR: number[] = Array(P.length).fill(-1);
  const usedR = new Set<number>();
  if (mapped) {
    // 1) whole fragments with identical composition (e.g. SO4 2-, NO3-, OH-) keep their atoms
    const fragKey = (l: typeof R, mol: number, frag: number) =>
      l
        .filter((a) => a.mol === mol && a.frag === frag)
        .map((a) => a.el)
        .join(",");
    const groups = (l: typeof R) => {
      const g = new Map<string, number[]>();
      l.forEach((a, i) => {
        const k = `${a.mol}|${a.frag}`;
        g.set(k, [...(g.get(k) ?? []), i]);
      });
      return [...g.values()];
    };
    const rGroups = groups(R).filter((g) => g.length > 1);
    for (const pg of groups(P).filter((g) => g.length > 1)) {
      const key = fragKey(P, P[pg[0]].mol, P[pg[0]].frag);
      const match = rGroups.find((rg) => !usedR.has(rg[0]) && fragKey(R, R[rg[0]].mol, R[rg[0]].frag) === key);
      if (match) {
        pg.forEach((pi, k) => {
          pToR[pi] = match[k];
          usedR.add(match[k]);
        });
      }
    }
    // 2) remaining atoms: nearest unused reactant atom of the same element
    P.forEach((pa, pi) => {
      if (pToR[pi] >= 0) return;
      let best = -1;
      let bestD = Infinity;
      R.forEach((ra, ri) => {
        if (usedR.has(ri) || ra.el !== pa.el) return;
        const d = Math.hypot(ra.pos[0] - pa.pos[0], ra.pos[1] - pa.pos[1], ra.pos[2] - pa.pos[2]);
        if (d < bestD) {
          bestD = d;
          best = ri;
        }
      });
      pToR[pi] = best;
      usedR.add(best);
    });
  }

  const rToP: number[] = Array(R.length).fill(-1);
  pToR.forEach((ri, pi) => ri >= 0 && (rToP[ri] = pi));

  const atoms: ModelAtom[] = R.map((a, ri) => {
    const p = rToP[ri] >= 0 ? P[rToP[ri]] : null;
    return {
      el: a.el,
      charge: a.charge,
      start: a.pos,
      end: p ? p.pos : a.pos,
      from: { species: a.species, copy: a.copy, local: a.local },
      to: p ? { species: p.species, copy: p.copy, local: p.local } : null,
      degreeFrom: a.degree,
      degreeTo: p?.degree ?? 0,
    };
  });

  // bonds (reactant indices); product bonds are translated into reactant atom indices
  const offsetOf = (side: "reactant" | "product") => {
    const map = new Map<string, number>();
    sideAtoms[side].forEach((a, i) => {
      if (a.local === 0) map.set(`${a.species}|${a.copy}`, i);
    });
    return map;
  };
  const rOff = offsetOf("reactant");
  const pOff = offsetOf("product");
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const rb = new Map<string, { a: number; b: number; order: number }>();
  species.forEach((s, si) => {
    if (s.side !== "reactant") return;
    for (let c = 0; c < copies[si]; c++) {
      const o = rOff.get(`${si}|${c}`)!;
      for (const b of mols[si].bonds) rb.set(key(o + b.a, o + b.b), { a: o + b.a, b: o + b.b, order: b.order });
    }
  });
  const bonds: ModelBond[] = [];
  const kept = new Set<string>();
  if (mapped) {
    species.forEach((s, si) => {
      if (s.side !== "product") return;
      for (let c = 0; c < copies[si]; c++) {
        const o = pOff.get(`${si}|${c}`)!;
        for (const b of mols[si].bonds) {
          const a = pToR[o + b.a];
          const bb = pToR[o + b.b];
          const k = key(a, bb);
          if (rb.has(k)) {
            kept.add(k);
            bonds.push({ a, b: bb, order: b.order, kind: "keep" });
          } else bonds.push({ a, b: bb, order: b.order, kind: "form" });
        }
      }
    });
  }
  for (const [k, b] of rb) if (!kept.has(k)) bonds.push({ ...b, kind: "break" });

  if (!mapped) {
    atoms.forEach((a) => (a.fade = "out"));
    const base = atoms.length;
    P.forEach((p) => atoms.push({ el: p.el, charge: p.charge, start: p.pos, end: p.pos, from: { species: p.species, copy: p.copy, local: p.local }, to: null, degreeFrom: p.degree, degreeTo: p.degree, fade: "in" }));
    species.forEach((s, si) => {
      if (s.side !== "product") return;
      for (let c = 0; c < copies[si]; c++) {
        const o = pOff.get(`${si}|${c}`)!;
        for (const b of mols[si].bonds) bonds.push({ a: base + o + b.a, b: base + o + b.b, order: b.order, kind: "form" });
      }
    });
  }

  return { atoms, bonds, molecules, extent, mapped, structural, reducedCopies };
}

export function speciesColor(s: Species) {
  const els = Object.keys(s.formula.counts);
  const heavy = els.filter((e) => e !== "H").sort((a, b) => (BY_SYMBOL[b]?.mass ?? 0) - (BY_SYMBOL[a]?.mass ?? 0));
  return BY_SYMBOL[heavy[0] ?? els[0]]?.color ?? "#cccccc";
}
