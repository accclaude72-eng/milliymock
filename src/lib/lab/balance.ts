/*
 * Stoichiometric balancing by exact linear algebra: the coefficient vector is an integer vector in
 * the null space of the element (and charge) composition matrix. Arithmetic is done with BigInt
 * fractions so no rounding can ever produce a wrong coefficient.
 */

const B0 = BigInt(0);
const B1 = BigInt(1);

type Frac = [bigint, bigint]; // numerator, denominator (> 0)

const babs = (a: bigint) => (a < B0 ? -a : a);
function gcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}
const norm = ([n, d]: Frac): Frac => {
  if (d < B0) [n, d] = [-n, -d];
  const g = gcd(n, d) || B1;
  return [n / g, d / g];
};
const sub = (a: Frac, b: Frac): Frac => norm([a[0] * b[1] - b[0] * a[1], a[1] * b[1]]);
const mul = (a: Frac, b: Frac): Frac => norm([a[0] * b[0], a[1] * b[1]]);
const div = (a: Frac, b: Frac): Frac => norm([a[0] * b[1], a[1] * b[0]]);
const isZero = (a: Frac) => a[0] === B0;

/** Null-space basis of an integer matrix (rows × cols), each basis vector scaled to integers. */
export function nullSpace(matrix: number[][], cols: number): bigint[][] {
  const m: Frac[][] = matrix.map((r) => r.map((v) => [BigInt(v), B1] as Frac));
  const pivots: number[] = [];
  let row = 0;
  for (let c = 0; c < cols && row < m.length; c++) {
    let p = row;
    while (p < m.length && isZero(m[p][c])) p++;
    if (p === m.length) continue;
    [m[row], m[p]] = [m[p], m[row]];
    const pv = m[row][c];
    m[row] = m[row].map((v) => div(v, pv));
    for (let r = 0; r < m.length; r++) {
      if (r !== row && !isZero(m[r][c])) {
        const f = m[r][c];
        m[r] = m[r].map((v, k) => sub(v, mul(f, m[row][k])));
      }
    }
    pivots.push(c);
    row++;
  }
  const free = [...Array(cols).keys()].filter((c) => !pivots.includes(c));
  return free.map((f) => {
    const v: Frac[] = Array.from({ length: cols }, () => [B0, B1] as Frac);
    v[f] = [B1, B1];
    pivots.forEach((pc, r) => {
      v[pc] = norm([-m[r][f][0], m[r][f][1]]);
    });
    const lcm = v.reduce((acc, [, d]) => (acc * d) / gcd(acc, d), B1);
    const ints = v.map(([n, d]) => (n * lcm) / d);
    const g = ints.reduce((acc, x) => gcd(acc, x), B0) || B1;
    return ints.map((x) => x / g);
  });
}

export type BalanceResult =
  | { ok: true; coefficients: number[]; unique: boolean }
  | { ok: false; reason: "impossible" | "sign" | "no-species"; message: string };

/**
 * species: element counts (+ charge) of every species; `side` -1 for reactants, +1 for products.
 * Returns the smallest positive integer coefficients.
 */
export function balance(species: { counts: Record<string, number>; charge: number }[], sides: (1 | -1)[]): BalanceResult {
  if (species.length < 2) return { ok: false, reason: "no-species", message: "Tenglashtirish uchun kamida ikkita modda kerak" };
  const elements = [...new Set(species.flatMap((s) => Object.keys(s.counts)))];
  const rows = elements.map((el) => species.map((s, i) => (s.counts[el] ?? 0) * sides[i]));
  if (species.some((s) => s.charge)) rows.push(species.map((s, i) => s.charge * sides[i]));
  const basis = nullSpace(rows, species.length);
  if (basis.length === 0) {
    return { ok: false, reason: "impossible", message: "Bu moddalar bilan tenglamani tenglashtirib bo‘lmaydi: atomlar soni hech qanday koeffitsiyentda tenglashmaydi. Moddalar formulasini tekshiring." };
  }
  const positive = (v: bigint[]) => v.every((x) => x > B0) || v.every((x) => x < B0);
  if (basis.length === 1) {
    const v = basis[0];
    if (!positive(v)) {
      return { ok: false, reason: "sign", message: "Bu moddalarni musbat koeffitsiyentlar bilan tenglashtirib bo‘lmaydi. Ehtimol, biror modda noto‘g‘ri tomonga yozilgan yoki ortiqcha." };
    }
    return { ok: true, coefficients: v.map((x) => Number(babs(x))), unique: true };
  }
  // Several independent reactions are mixed together: search small positive combinations and keep
  // the one with the smallest coefficient sum.
  let best: bigint[] | null = null;
  const k = basis.length;
  const weights = Array(k).fill(0);
  const range = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
  const visit = (i: number) => {
    if (i === k) {
      if (weights.every((w) => w === 0)) return;
      let v = basis[0].map((_, c) => basis.reduce((acc, b, j) => acc + b[c] * BigInt(weights[j]), B0));
      if (!v.every((x) => x > B0)) return;
      const g = v.reduce((acc, x) => gcd(acc, x), B0);
      v = v.map((x) => x / g);
      const sum = v.reduce((a, b) => a + b, B0);
      if (!best || sum < best.reduce((a, b) => a + b, B0)) best = v;
      return;
    }
    for (const w of range) {
      weights[i] = w;
      visit(i + 1);
    }
  };
  if (k <= 3) visit(0);
  if (!best) {
    return { ok: false, reason: "sign", message: "Tenglamada bir-biriga bog‘liq bo‘lmagan bir nechta jarayon aralashib ketgan; yagona tenglashtirish topilmadi." };
  }
  return { ok: true, coefficients: (best as bigint[]).map(Number), unique: false };
}
