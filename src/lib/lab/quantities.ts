/*
 * Real amounts for a virtual run: concentrations / volumes / masses → moles, limiting reagent,
 * product amounts, gas volume (ideal gas, 25 °C, 101.325 kPa), precipitate mass, temperature change
 * of the solution (calorimetry: ΔT = −ΔH·ξ / (m·c), c = 4.18 J/(g·K), ρ ≈ 1 g/mL) and pH for strong
 * and weak (acetic acid) acid–base systems. All values are CALCULATED from the model, not measured.
 */

import type { Analysis, Species } from "./analyze";

export const R = 8.314; // J/(mol·K)
export const T0 = 298.15; // K
export const MOLAR_VOLUME = (R * T0) / 101325 * 1000; // L/mol at 25 °C ≈ 24.47
export const C_WATER = 4.18; // J/(g·K)

export type AmountKind = "solution" | "solid" | "gas" | "liquid";

export interface Amount {
  kind: AmountKind;
  /** mol/L for solutions */
  conc: number;
  /** mL for solutions / pure liquids, L for gases */
  volume: number;
  /** g for solids */
  mass: number;
}

/** Strong acids / bases: number of H⁺ or OH⁻ released per formula unit. */
const STRONG_ACID: Record<string, number> = { HCl: 1, HBr: 1, HNO3: 1, H2SO4: 2 };
const STRONG_BASE: Record<string, number> = { NaOH: 1, KOH: 1, "Ba(OH)2": 2, "Ca(OH)2": 2 };
const WEAK_ACID: Record<string, number> = { CH3COOH: 1.8e-5 };

export function amountKind(s: Species): AmountKind {
  if (s.state === "aq") return "solution";
  if (s.state === "g") return "gas";
  if (s.state === "l") return "liquid";
  return "solid";
}

/** Sensible school-lab defaults that give a visible result. */
export function defaultAmount(s: Species): Amount {
  const kind = amountKind(s);
  const toxic = s.hazards.includes("toxic");
  return {
    kind,
    conc: toxic ? 0.1 : 1,
    volume: kind === "gas" ? 0.5 : kind === "liquid" ? 20 : 50,
    mass: s.sub?.cls === "element-metal" ? 2 : 5,
  };
}

export function molesOf(s: Species, a: Amount) {
  switch (a.kind) {
    case "solution":
      return (a.conc * a.volume) / 1000;
    case "gas":
      return a.volume / MOLAR_VOLUME;
    case "liquid": {
      // pure liquid: density ≈ 1 g/mL for water; for others use mass field if given
      const grams = s.formula.text === "H2O" ? a.volume : a.mass || a.volume;
      return grams / (s.molarMass || 1);
    }
    default:
      return a.mass / (s.molarMass || 1);
  }
}

export interface QuantityResult {
  limiting: string | null;
  extent: number;
  reactants: { id: string; formula: string; moles: number; used: number; left: number }[];
  products: { id: string; formula: string; moles: number; grams: number; state: Species["state"]; gasLitres: number | null }[];
  gasLitres: number;
  precipitateGrams: number;
  heatKJ: number | null;
  solutionMass: number;
  deltaT: number | null;
  tStart: number;
  tEnd: number | null;
  pH: { before: { id: string; formula: string; pH: number }[]; after: number | null } | null;
}

function pHFromH(h: number) {
  return Math.max(0, Math.min(14, -Math.log10(Math.max(h, 1e-14))));
}

export function computeQuantities(a: Analysis, amounts: Record<string, Amount>, tStart = 25): QuantityResult | null {
  if (a.status !== "ok") return null;
  const R_ = a.species.filter((s) => s.side === "reactant");
  const P_ = a.species.filter((s) => s.side === "product");
  const rows = R_.map((s) => {
    const am = amounts[s.id] ?? defaultAmount(s);
    const n = molesOf(s, am);
    return { s, am, n, ratio: n / s.coef };
  });
  // a reactant that is the solvent (water) is never limiting in an aqueous run
  const candidates = rows.filter((r) => !(r.s.formula.text === "H2O" && r.am.kind !== "solid"));
  const lim = (candidates.length ? candidates : rows).reduce((m, r) => (r.ratio < m.ratio ? r : m));
  const extent = Math.max(0, lim.ratio);
  const reactants = rows.map((r) => ({ id: r.s.id, formula: r.s.formula.text, moles: r.n, used: extent * r.s.coef, left: Math.max(0, r.n - extent * r.s.coef) }));
  const products = P_.map((s) => {
    const n = extent * s.coef;
    return { id: s.id, formula: s.formula.text, moles: n, grams: n * s.molarMass, state: s.state, gasLitres: s.state === "g" ? n * MOLAR_VOLUME : null };
  });
  const gasLitres = products.reduce((t, p) => t + (p.gasLitres ?? 0), 0);
  const precipitateGrams = P_.filter((s) => s.state === "s" && s.sub && (s.sub.sol === "i" || s.sub.sol === "sl") && s.sub.cls !== "element-metal").reduce((t, s) => t + extent * s.coef * s.molarMass, 0);
  const heatKJ = a.thermo.dH !== null ? -a.thermo.dH * extent : null;
  const solutionMass = rows.reduce((t, r) => t + (r.am.kind === "solution" || r.am.kind === "liquid" ? r.am.volume : 0), 0);
  const deltaT = heatKJ !== null && solutionMass > 0 ? (heatKJ * 1000) / (solutionMass * C_WATER) : null;

  // pH (strong acids/bases; acetic acid as a weak acid)
  let pH: QuantityResult["pH"] = null;
  const acidBase = rows.filter((r) => r.am.kind === "solution" && (STRONG_ACID[r.s.formula.text] || STRONG_BASE[r.s.formula.text] || WEAK_ACID[r.s.formula.text]));
  if (acidBase.length) {
    const before = acidBase.map((r) => {
      const f = r.s.formula.text;
      let v: number;
      if (STRONG_ACID[f]) v = pHFromH(r.am.conc * STRONG_ACID[f]);
      else if (STRONG_BASE[f]) v = 14 - pHFromH(r.am.conc * STRONG_BASE[f]);
      else v = pHFromH(Math.sqrt(WEAK_ACID[f] * r.am.conc));
      return { id: r.s.id, formula: f, pH: v };
    });
    let after: number | null = null;
    const totalL = solutionMass / 1000;
    if (totalL > 0 && acidBase.every((r) => STRONG_ACID[r.s.formula.text] || STRONG_BASE[r.s.formula.text])) {
      let h = 0;
      for (const r of acidBase) {
        const f = r.s.formula.text;
        const n = r.n;
        if (STRONG_ACID[f]) h += n * STRONG_ACID[f];
        else h -= n * STRONG_BASE[f];
      }
      const c = h / totalL;
      after = Math.abs(c) < 1e-7 ? 7 : c > 0 ? pHFromH(c) : 14 - pHFromH(-c);
    }
    pH = { before, after };
  }
  return {
    limiting: lim.s.id,
    extent,
    reactants,
    products,
    gasLitres,
    precipitateGrams,
    heatKJ,
    solutionMass,
    deltaT,
    tStart,
    tEnd: deltaT !== null ? tStart + deltaT : null,
    pH,
  };
}

export const fmtSig = (x: number, digits = 3) => {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const d = Math.max(0, digits - 1 - Math.floor(Math.log10(Math.abs(x))));
  return x.toFixed(Math.min(6, d)).replace(".", ",");
};
