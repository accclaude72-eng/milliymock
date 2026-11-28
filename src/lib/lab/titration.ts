/*
 * Acid–base titration model. pH is obtained by solving the full charge balance
 *   [H⁺] + Σ cations = [OH⁻] + Σ anions
 * numerically (bisection on log[H⁺]) — no Henderson–Hasselbalch shortcut, so the curve is
 * correct at the start, in the buffer region, at equivalence and beyond. Activities are taken
 * as concentrations (ideal dilute solution), 25 °C, Kw = 1.0·10⁻¹⁴. Fidelity LEVEL 3.
 * Constants: Ka(CH3COOH) = 1.75·10⁻⁵, Kb(NH3) = 1.8·10⁻⁵ (CRC Handbook).
 */

export const KW = 1e-14;

export interface Analyte {
  id: string;
  uz: string;
  formula: string;
  kind: "acid" | "base";
  /** acid dissociation constant (Infinity = strong); for bases, Kb */
  K: number;
}

export const ANALYTES: Analyte[] = [
  { id: "hcl", uz: "Xlorid kislota (kuchli)", formula: "HCl", kind: "acid", K: Infinity },
  { id: "acetic", uz: "Sirka kislota (kuchsiz, Ka = 1,75·10⁻⁵)", formula: "CH3COOH", kind: "acid", K: 1.75e-5 },
  { id: "naoh", uz: "Natriy gidroksid (kuchli asos)", formula: "NaOH", kind: "base", K: Infinity },
  { id: "nh3", uz: "Ammiak (kuchsiz asos, Kb = 1,8·10⁻⁵)", formula: "NH3", kind: "base", K: 1.8e-5 },
];

export interface Indicator {
  id: string;
  uz: string;
  range: [number, number];
  colors: [string, string];
  /** opacity of the acid and base forms (phenolphthalein is colourless in acid) */
  alpha: [number, number];
}

export const INDICATORS: Indicator[] = [
  { id: "phenolphthalein", uz: "Fenolftalein (8,2–10,0)", range: [8.2, 10.0], colors: ["#ffffff", "#e0218a"], alpha: [0, 0.75] },
  { id: "methyl-orange", uz: "Metiloranj (3,1–4,4)", range: [3.1, 4.4], colors: ["#d7301f", "#f2c12e"], alpha: [0.7, 0.6] },
  { id: "methyl-red", uz: "Metil qizil (4,4–6,2)", range: [4.4, 6.2], colors: ["#d7301f", "#f2d43a"], alpha: [0.7, 0.6] },
  { id: "bromothymol", uz: "Bromtimol ko‘ki (6,0–7,6)", range: [6.0, 7.6], colors: ["#e8d33f", "#2c6fbb"], alpha: [0.65, 0.7] },
  { id: "none", uz: "Indikatorsiz", range: [0, 0], colors: ["#ffffff", "#ffffff"], alpha: [0, 0] },
];

export interface TitrationSetup {
  analyte: Analyte;
  /** analyte concentration, mol/L */
  ca: number;
  /** analyte volume, mL */
  va: number;
  /** titrant concentration, mol/L (NaOH for acids, HCl for bases) */
  ct: number;
}

export const titrantOf = (a: Analyte) => (a.kind === "acid" ? { formula: "NaOH", uz: "Natriy gidroksid" } : { formula: "HCl", uz: "Xlorid kislota" });

/** pH after adding vt mL of titrant. */
export function pHAt(s: TitrationSetup, vt: number) {
  const V = (s.va + vt) / 1000;
  const nA = (s.ca * s.va) / 1000;
  const nT = (s.ct * vt) / 1000;
  const A = nA / V; // total analyte (formal)
  const T = nT / V; // titrant (fully dissociated)
  const f = (logH: number) => {
    const h = 10 ** logH;
    const oh = KW / h;
    if (s.analyte.kind === "acid") {
      // cations: H+, Na+ (titrant); anions: OH-, A-
      const aMinus = s.analyte.K === Infinity ? A : (A * s.analyte.K) / (s.analyte.K + h);
      return h + T - oh - aMinus;
    }
    // base analyte with HCl titrant: cations H+, BH+ (or Na+ for NaOH); anions OH-, Cl-
    const bh = s.analyte.K === Infinity ? A : (A * h) / (h + KW / s.analyte.K);
    return h + bh - oh - T;
  };
  // f is monotonically increasing in log[H+]; bracket −15 … 1
  let lo = -15;
  let hi = 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return -((lo + hi) / 2);
}

export const equivalenceVolume = (s: TitrationSetup) => (s.ca * s.va) / s.ct;

export function curve(s: TitrationSetup, maxV = equivalenceVolume(s) * 2, n = 400) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const v = (maxV * i) / n;
    return [v, pHAt(s, v)] as [number, number];
  });
}

/** pH at equivalence and the half-equivalence point (pH = pKa for weak acids). */
export function keyPoints(s: TitrationSetup) {
  const ve = equivalenceVolume(s);
  return { ve, pHeq: pHAt(s, ve), pHhalf: pHAt(s, ve / 2), pH0: pHAt(s, 0) };
}

/** Indicator colour for a pH (linear blend across the transition range). */
export function indicatorColor(ind: Indicator, pH: number) {
  if (ind.id === "none") return { color: null as string | null, alpha: 0 };
  const [a, b] = ind.range;
  const t = Math.max(0, Math.min(1, (pH - a) / (b - a)));
  return { color: mix(ind.colors[0], ind.colors[1], t), alpha: ind.alpha[0] + (ind.alpha[1] - ind.alpha[0]) * t };
}

function mix(c1: string, c2: string, t: number) {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1);
  const b = p(c2);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** Suitability of an indicator: its range must lie inside the steep jump around equivalence. */
export function indicatorSuitable(s: TitrationSetup, ind: Indicator) {
  if (ind.id === "none") return null;
  const ve = equivalenceVolume(s);
  const lo = pHAt(s, ve * 0.999);
  const hi = pHAt(s, ve * 1.001);
  const [a, b] = ind.range;
  const jump = [Math.min(lo, hi), Math.max(lo, hi)];
  return a >= jump[0] - 0.3 && b <= jump[1] + 0.3;
}
