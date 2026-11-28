/* DNA sequence utilities (B-DNA geometry: 0.34 nm rise per base pair, ≈ 10.5 bp per turn). */

export const PAIR: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };

export function cleanSequence(s: string) {
  const up = s.toUpperCase().replace(/[\s\d-]/g, "");
  const bad = [...new Set(up.replace(/[ATGC]/g, ""))];
  return { seq: up.replace(/[^ATGC]/g, ""), bad };
}

export function complement(seq: string) {
  return [...seq].map((b) => PAIR[b]).join("");
}

/** 3'→5' partner read in the 5'→3' direction. */
export function reverseComplement(seq: string) {
  return complement(seq).split("").reverse().join("");
}

export function gcContent(seq: string) {
  if (!seq.length) return 0;
  return [...seq].filter((b) => b === "G" || b === "C").length / seq.length;
}

export function baseCounts(seq: string) {
  const c = { A: 0, T: 0, G: 0, C: 0 };
  for (const b of seq) c[b as keyof typeof c]++;
  return c;
}

/**
 * Estimated melting temperature (°C). Wallace rule for < 14 nt, otherwise the basic GC formula
 * Tm = 64.9 + 41·(G+C − 16.4)/N. Rough estimate (no salt or concentration correction).
 */
export function meltingTemp(seq: string) {
  const n = seq.length;
  if (!n) return 0;
  const c = baseCounts(seq);
  if (n < 14) return 2 * (c.A + c.T) + 4 * (c.G + c.C);
  return 64.9 + (41 * (c.G + c.C - 16.4)) / n;
}

export const RISE_NM = 0.34;
export const BP_PER_TURN = 10.5;
export const lengthNm = (seq: string) => seq.length * RISE_NM;
export const turns = (seq: string) => seq.length / BP_PER_TURN;

/** Hydrogen bonds between strands: A–T 2, G–C 3. */
export function hydrogenBonds(seq: string) {
  const c = baseCounts(seq);
  return 2 * (c.A + c.T) + 3 * (c.G + c.C);
}

/** Meselson–Stahl band fractions after n generations in ¹⁴N medium (DNA starts fully ¹⁵N). */
export function meselsonStahl(n: number, model: "semiconservative" | "conservative" | "dispersive") {
  const total = 2 ** n;
  if (model === "semiconservative") {
    if (n === 0) return { heavy: 1, hybrid: 0, light: 0 };
    return { heavy: 0, hybrid: 2 / total, light: 1 - 2 / total };
  }
  if (model === "conservative") {
    return { heavy: 1 / total, hybrid: 0, light: n === 0 ? 0 : 1 - 1 / total };
  }
  // dispersive: one band whose density moves halfway towards light every generation
  return { heavy: n === 0 ? 1 : 0, hybrid: n === 0 ? 0 : 1, light: 0, density: 1 / total };
}
