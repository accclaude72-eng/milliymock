/*
 * Rasch model (partial credit model, JMLE). Test items are 0/1, written parts are 0..m points.
 * Ported unchanged in behaviour from the centre's "Abbos Hakimovich kimyo" teacher tool.
 * Input: items = [{id, m}], persons = [{id, x: [score | null, …]}] (null = no answer / other variant).
 * Output: item difficulty (logits), person ability (logits), a 0–100 Rasch score and fit statistics. No I/O.
 */

export interface RaschItemIn {
  id: string;
  m: number;
}
export interface RaschPersonIn {
  id: string;
  x: (number | null)[];
}
export interface RaschPerson {
  th: number;
  se: number;
  raw: number;
  max: number;
  ball: number;
  lvl: string;
  /** All right or all wrong: estimated with the 0.3 correction, not part of the calibration. */
  ext: boolean;
}
export interface RaschItem {
  id: string;
  m: number;
  n: number;
  p: number | null;
  used: boolean;
  b?: number;
  tau?: number[];
  outfit?: number;
  infit?: number;
  r?: number | null;
  /** Suspicious item (negative item–total correlation or misfit) — maybe a wrong key. */
  flag: boolean;
}
export type RaschResult =
  | { ok: true; persons: Record<string, RaschPerson>; items: RaschItem[]; rel: number; nP: number; nAll: number; nI: number; iter: number; converged: boolean }
  | { ok: false; error: string; nP: number; nI: number };

const LIM = 6;
const clamp = (v: number, a: number) => Math.max(-a, Math.min(a, v));

function probs(th: number, d: Float64Array): Float64Array {
  const m = d.length;
  const e = new Float64Array(m + 1);
  let s = 0;
  let acc = 0;
  const lg = [0];
  for (let k = 0; k < m; k++) {
    acc += th - d[k];
    lg.push(acc);
  }
  const mx = Math.max(...lg);
  for (let x = 0; x <= m; x++) {
    e[x] = Math.exp(lg[x] - mx);
    s += e[x];
  }
  for (let x = 0; x <= m; x++) e[x] /= s;
  return e;
}

function moments(th: number, d: Float64Array) {
  const P = probs(th, d);
  let E = 0;
  let E2 = 0;
  for (let x = 0; x < P.length; x++) {
    E += x * P[x];
    E2 += x * x * P[x];
  }
  return { P, E, V: Math.max(1e-9, E2 - E * E) };
}

export const LEVELS: [number, string][] = [
  [70, "A+"],
  [65, "A"],
  [60, "B+"],
  [55, "B"],
  [50, "C+"],
  [46, "C"],
];
export const daraja = (b: number) => {
  for (const [t, l] of LEVELS) if (b >= t) return l;
  return "—";
};

export function raschFit(items0: RaschItemIn[], persons0: RaschPersonIn[], opt: { maxIter?: number } = {}): RaschResult {
  const I = items0.length;
  const P0 = persons0.map((p) => ({
    id: p.id,
    x: p.x.map((v, i) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.max(0, Math.min(items0[i].m, Math.round(+v))))),
  }));
  const useI = items0.map(() => true);
  const useP = P0.map((p) => p.x.filter((v) => v !== null).length >= 3);
  for (let it = 0; it < 10; it++) {
    let ch = false;
    for (let i = 0; i < I; i++)
      if (useI[i]) {
        let n = 0;
        let lo = 0;
        let hi = 0;
        for (let j = 0; j < P0.length; j++)
          if (useP[j]) {
            const v = P0[j].x[i];
            if (v === null) continue;
            n++;
            if (v > 0) lo++;
            if (v < items0[i].m) hi++;
          }
        if (n < 2 || !lo || !hi) {
          useI[i] = false;
          ch = true;
        }
      }
    for (let j = 0; j < P0.length; j++)
      if (useP[j]) {
        let r = 0;
        let mx = 0;
        let n = 0;
        for (let i = 0; i < I; i++)
          if (useI[i] && P0[j].x[i] !== null) {
            r += P0[j].x[i]!;
            mx += items0[i].m;
            n++;
          }
        if (n < 2 || r === 0 || r === mx) {
          useP[j] = false;
          ch = true;
        }
      }
    if (!ch) break;
  }
  const idxI: number[] = [];
  const idxP: number[] = [];
  useI.forEach((u, i) => u && idxI.push(i));
  useP.forEach((u, j) => u && idxP.push(j));
  // Unobserved score steps are merged (e.g. nobody got 7 points).
  const vals = items0.map((_, i) => {
    const S = new Set<number>();
    for (const j of idxP) {
      const v = P0[j].x[i];
      if (v !== null) S.add(v);
    }
    if (!S.size) S.add(0);
    return [...S].sort((a, b) => a - b);
  });
  const C = P0.map((p) => ({
    id: p.id,
    x: p.x.map((v, i) => {
      if (v === null) return null;
      const a = vals[i];
      let c = 0;
      for (let k = 0; k < a.length; k++) if (a[k] <= v) c = k;
      return c;
    }),
  }));
  const M = items0.map((_, i) => vals[i].length - 1);
  for (let k = idxI.length - 1; k >= 0; k--)
    if (M[idxI[k]] < 1) {
      useI[idxI[k]] = false;
      idxI.splice(k, 1);
    }
  if (idxI.length < 3 || idxP.length < 3) return { ok: false, error: "Rasch uchun ma’lumot yetarli emas", nP: idxP.length, nI: idxI.length };
  const d = items0.map((_, i) => new Float64Array(Math.max(1, M[i])).fill(0));
  for (const i of idxI) {
    let s = 0;
    let n = 0;
    for (const j of idxP) {
      const v = C[j].x[i];
      if (v !== null) {
        s += v / M[i];
        n++;
      }
    }
    const p = Math.min(0.97, Math.max(0.03, s / n));
    d[i].fill(Math.log((1 - p) / p));
  }
  const th = new Float64Array(P0.length);
  for (const j of idxP) {
    let r = 0;
    let mx = 0;
    for (const i of idxI)
      if (C[j].x[i] !== null) {
        r += C[j].x[i]!;
        mx += M[i];
      }
    const p = Math.min(0.97, Math.max(0.03, r / mx));
    th[j] = Math.log(p / (1 - p));
  }
  let iter = 0;
  let maxCh = 1;
  for (; iter < (opt.maxIter || 300) && maxCh > 1e-4; iter++) {
    maxCh = 0;
    for (const j of idxP) {
      let r = 0;
      let E = 0;
      let V = 0;
      for (const i of idxI) {
        const v = C[j].x[i];
        if (v === null) continue;
        const mo = moments(th[j], d[i]);
        r += v;
        E += mo.E;
        V += mo.V;
      }
      const st = clamp((r - E) / V, 1);
      const o = th[j];
      th[j] = clamp(th[j] + st, LIM + 2);
      maxCh = Math.max(maxCh, Math.abs(th[j] - o));
    }
    for (const i of idxI) {
      const m = M[i];
      for (let k = 0; k < m; k++) {
        let obs = 0;
        let exp = 0;
        let inf = 0;
        for (const j of idxP) {
          const v = C[j].x[i];
          if (v === null) continue;
          const P = probs(th[j], d[i]);
          let pg = 0;
          for (let x = k + 1; x <= m; x++) pg += P[x];
          obs += v >= k + 1 ? 1 : 0;
          exp += pg;
          inf += pg * (1 - pg);
        }
        const st = clamp((exp - obs) / Math.max(inf, 1e-6), 1);
        const o = d[i][k];
        d[i][k] = clamp(d[i][k] + st, LIM);
        maxCh = Math.max(maxCh, Math.abs(d[i][k] - o));
      }
    }
    // Mean item difficulty = 0.
    let s = 0;
    for (const i of idxI) s += d[i].reduce((a, b) => a + b, 0) / d[i].length;
    s /= idxI.length;
    for (const i of idxI) for (let k = 0; k < d[i].length; k++) d[i][k] -= s;
  }
  const thetaFor = (x: (number | null)[]) => {
    let r = 0;
    let mx = 0;
    for (const i of idxI)
      if (x[i] !== null) {
        r += x[i]!;
        mx += M[i];
      }
    if (!mx) return 0;
    r = Math.min(mx - 0.3, Math.max(0.3, r));
    let t = Math.log(r / (mx - r));
    for (let k = 0; k < 100; k++) {
      let E = 0;
      let V = 0;
      for (const i of idxI)
        if (x[i] !== null) {
          const mo = moments(t, d[i]);
          E += mo.E;
          V += mo.V;
        }
      const st = clamp((r - E) / V, 1);
      t = clamp(t + st, LIM + 2);
      if (Math.abs(st) < 1e-6) break;
    }
    return t;
  };
  const maxAll = idxI.reduce((a, i) => a + items0[i].m, 0);
  const ballOf = (t: number) => {
    let E = 0;
    for (const i of idxI) {
      const P = probs(t, d[i]);
      for (let c = 0; c < P.length; c++) E += P[c] * vals[i][c];
    }
    return Math.round((1000 * E) / maxAll) / 10;
  };
  const persons: Record<string, RaschPerson> = {};
  for (let j = 0; j < P0.length; j++) {
    const x = P0[j].x;
    let r = 0;
    let mx = 0;
    let n = 0;
    for (const i of idxI)
      if (x[i] !== null) {
        r += x[i]!;
        mx += items0[i].m;
        n++;
      }
    if (!n) continue;
    const t = useP[j] ? th[j] : thetaFor(C[j].x);
    let V = 0;
    for (const i of idxI) if (x[i] !== null) V += moments(t, d[i]).V;
    const b = ballOf(t);
    persons[P0[j].id] = { th: Math.round(t * 100) / 100, se: Math.round(100 / Math.sqrt(V)) / 100, raw: r, max: mx, ball: b, lvl: daraja(b), ext: !useP[j] };
  }
  const totals = P0.map((p) => idxI.reduce((a, i) => a + (p.x[i] || 0), 0));
  const itemsOut: RaschItem[] = items0.map((it, i) => {
    let n = 0;
    let s = 0;
    const xs: number[] = [];
    const ts: number[] = [];
    for (let j = 0; j < P0.length; j++) {
      const v = P0[j].x[i];
      if (v === null) continue;
      n++;
      s += v;
      xs.push(v);
      ts.push(totals[j] - v);
    }
    const o: RaschItem = { id: it.id, m: it.m, n, p: n ? Math.round((1000 * s) / (n * it.m)) / 10 : null, used: useI[i], flag: false };
    if (useI[i]) {
      o.b = Math.round((100 * d[i].reduce((a, b) => a + b, 0)) / d[i].length) / 100;
      o.tau = Array.from(d[i], (v) => Math.round(v * 100) / 100);
      let z2 = 0;
      let nz = 0;
      let num = 0;
      let den = 0;
      for (const j of idxP) {
        const v = C[j].x[i];
        if (v === null) continue;
        const mo = moments(th[j], d[i]);
        z2 += (v - mo.E) ** 2 / mo.V;
        nz++;
        num += (v - mo.E) ** 2;
        den += mo.V;
      }
      o.outfit = Math.round((100 * z2) / Math.max(1, nz)) / 100;
      o.infit = Math.round((100 * num) / Math.max(1e-9, den)) / 100;
    }
    if (xs.length > 2) {
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const mt = ts.reduce((a, b) => a + b, 0) / ts.length;
      let c = 0;
      let vx = 0;
      let vt = 0;
      for (let k = 0; k < xs.length; k++) {
        c += (xs[k] - mx) * (ts[k] - mt);
        vx += (xs[k] - mx) ** 2;
        vt += (ts[k] - mt) ** 2;
      }
      o.r = vx && vt ? Math.round((100 * c) / Math.sqrt(vx * vt)) / 100 : null;
    }
    o.flag = !!(o.used && ((o.r !== null && o.r !== undefined && o.r < 0) || (o.n >= 30 && ((o.outfit ?? 0) > 2 || (o.infit ?? 0) > 1.5))));
    return o;
  });
  const tsP = idxP.map((j) => th[j]);
  const mt = tsP.reduce((a, b) => a + b, 0) / tsP.length;
  const vt = tsP.reduce((a, b) => a + (b - mt) ** 2, 0) / tsP.length;
  const mse =
    idxP.reduce((a, j) => {
      let V = 0;
      for (const i of idxI) if (C[j].x[i] !== null) V += moments(th[j], d[i]).V;
      return a + 1 / V;
    }, 0) / idxP.length;
  const rel = vt > 0 ? Math.max(0, Math.round((100 * (vt - mse)) / vt) / 100) : 0;
  return { ok: true, persons, items: itemsOut, rel, nP: idxP.length, nAll: P0.length, nI: idxI.length, iter, converged: maxCh <= 1e-4 };
}
