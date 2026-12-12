/*
 * OMR core: greyscale image (Uint8Array, w, h) + sheet layout → how dark each bubble is.
 * Ported from the centre's teacher tool. Steps: adaptive threshold → the 4 black corner squares →
 * homography → per-row contour search (fixes paper bend and lens distortion) → fill level compared
 * with the empty bubbles of the same sheet. A doubtful answer is NEVER guessed: it becomes "?".
 * Pure (no DOM) — runs in the browser and in tests. The Android app has a line-by-line Kotlin copy (core/Omr.kt).
 */
import type { Bubble } from "./layout";

const PW = 210;
const PH = 297;
const MARK = [
  [11.5, 285.5],
  [198.5, 285.5],
  [11.5, 11.5],
  [198.5, 11.5],
]; // TL TR BL BR centres (mm, from bottom-left)

type Marker = { a: number; cx: number; cy: number; bw: number; bh: number; q: number };
type Map2 = (x: number, y: number) => [number, number];
export type Dark = Record<string, number> & { [k: `@${string}`]: unknown };

function integral(g: Uint8Array | Uint8ClampedArray, w: number, h: number) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) {
      s += g[y * w + x];
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s;
    }
  }
  return I;
}

function binarize(g: Uint8Array | Uint8ClampedArray, w: number, h: number, win: number, k: number) {
  const I = integral(g, w, h);
  const b = new Uint8Array(w * h);
  const r = win >> 1;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      const m = s / ((y1 - y0) * (x1 - x0));
      b[y * w + x] = g[y * w + x] < m * k && g[y * w + x] < 170 ? 1 : 0;
    }
  }
  return b;
}

/** The largest solid dark square in one corner region. */
function findMarker(b: Uint8Array, w: number, h: number, corner: number): Marker | null {
  const fx = 0.36;
  const fy = 0.3;
  const xs = corner % 2 === 0 ? 0 : Math.floor(w * (1 - fx));
  const xe = corner % 2 === 0 ? Math.floor(w * fx) : w;
  const ys = corner < 2 ? 0 : Math.floor(h * (1 - fy));
  const ye = corner < 2 ? Math.floor(h * fy) : h;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const minA = Math.pow(Math.min(w, h) * 0.012, 2);
  let best: Marker | null = null;
  for (let y = ys; y < ye; y++)
    for (let x = xs; x < xe; x++) {
      const i = y * w + x;
      if (!b[i] || seen[i]) continue;
      let a = 0;
      let sx = 0;
      let sy = 0;
      let x0 = x;
      let x1 = x;
      let y0 = y;
      let y1 = y;
      seen[i] = 1;
      stack.push(i);
      const pix: number[] = [];
      while (stack.length) {
        const j = stack.pop()!;
        const jx = j % w;
        const jy = (j - jx) / w;
        a++;
        sx += jx;
        sy += jy;
        pix.push(j);
        if (jx < x0) x0 = jx;
        if (jx > x1) x1 = jx;
        if (jy < y0) y0 = jy;
        if (jy > y1) y1 = jy;
        if (a > 400000) break;
        const nb = [j - 1, j + 1, j - w, j + w];
        for (let t = 0; t < 4; t++) {
          const n = nb[t];
          if (n < 0 || n >= w * h) continue;
          const nx = n % w;
          if (Math.abs(nx - jx) > 1) continue;
          const ny = (n - nx) / w;
          if (nx < xs || nx >= xe || ny < ys || ny >= ye) continue;
          if (b[n] && !seen[n]) {
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
      stack.length = 0;
      if (x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1) continue;
      const bw = x1 - x0 + 1;
      const bh = y1 - y0 + 1;
      if (a < minA || bw / bh < 0.5 || bw / bh > 2) continue;
      // squareness: area / (farthest point)^2 — 2 for a square, 3.14 for a disc (rotation-independent)
      const cx = sx / a;
      const cy = sy / a;
      let d2 = 0;
      for (const j of pix) {
        const jx = j % w;
        const jy = (j - jx) / w;
        const dd = (jx - cx) ** 2 + (jy - cy) ** 2;
        if (dd > d2) d2 = dd;
      }
      const q = a / d2;
      if (q < 1.55 || q > 2.55) continue;
      if (a / (bw * bh) < 0.5) continue;
      if (!best || a > best.a) best = { a, cx, cy, bw, bh, q };
    }
  return best;
}

function homography(src: number[][], dst: number[][]): Map2 {
  const A: number[][] = [];
  const B: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    B.push(v);
  }
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [B[c], B[p]] = [B[p], B[c]];
    for (let r = 0; r < n; r++)
      if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
        B[r] -= f * B[c];
      }
  }
  const hh = B.map((v, i) => v / A[i][i]);
  return (x, y) => {
    const d = hh[6] * x + hh[7] * y + 1;
    return [(hh[0] * x + hh[1] * y + hh[2]) / d, (hh[3] * x + hh[4] * y + hh[5]) / d];
  };
}

function darkness(b: Uint8Array, w: number, h: number, H: Map2, xmm: number, ymm: number, rmm: number) {
  let n = 0;
  let d = 0;
  const rr = rmm * 0.68;
  for (let dy = -rr; dy <= rr; dy += rr / 5)
    for (let dx = -rr; dx <= rr; dx += rr / 5) {
      if (dx * dx + dy * dy > rr * rr) continue;
      const [px, py] = H(xmm + dx, ymm + dy);
      const xi = Math.round(px);
      const yi = Math.round(py);
      if (xi < 0 || yi < 0 || xi >= w || yi >= h) continue;
      n++;
      d += b[yi * w + xi];
    }
  return n ? d / n : 0;
}

export type ReadResult =
  | { ok: true; D: Record<string, number>; pos: Record<string, [number, number]>; weak: Set<string>; flipped: boolean; H: Map2; pxPerMm: number }
  | { ok: false; error: string };

export function readSheet(g: Uint8Array | Uint8ClampedArray, w: number, h: number, bubbles: Record<string, Bubble>): ReadResult {
  const win = Math.max(15, Math.round(Math.min(w, h) * 0.07)) | 1;
  const b = binarize(g, w, h, win, 0.72);
  const m = [0, 1, 2, 3].map((c) => findMarker(b, w, h, c));
  if (m.some((x) => !x)) return { ok: false, error: "Burchakdagi 4 ta qora kvadrat topilmadi. Varaqni to‘liq, tekis va yorug‘ joyda suratga oling." };
  const mk = m as Marker[];
  const sz = mk.map((x) => Math.sqrt(x.a));
  if (Math.min(...sz) / Math.max(...sz) < 0.45) return { ok: false, error: "Burchak belgilari noaniq (soya yoki qiyshiq surat). Qayta suratga oling." };
  const dst = mk.map((x) => [x.cx, x.cy]);
  const src = MARK.map(([x, y]) => [x, PH - y]);
  let Hm = homography(src, dst);
  // Upside-down check: the centre name is printed top-left.
  const textDark = (H: Map2) => {
    let s = 0;
    for (let x = 21; x < 70; x += 1.2) for (let y = 19; y < 25; y += 1) s += darkness(b, w, h, H, x, y, 0.6);
    return s;
  };
  const Hr = homography(
    src.map(([x, y]) => [PW - x, PH - y]),
    dst,
  );
  const flipped = textDark(Hr) > textDark(Hm) * 1.4;
  if (flipped) Hm = Hr;
  const H: Map2 = (x, y) => Hm(x, PH - y);
  const px = (xm: number, ym: number) => {
    const [u, v] = H(xm, ym);
    if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) return null;
    const x0 = u | 0;
    const y0 = v | 0;
    const fx = u - x0;
    const fy = v - y0;
    const i = y0 * w + x0;
    return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
  };
  const p0 = H(105, 150);
  const p1 = H(115, 150);
  const pxPerMm = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 10;
  if (pxPerMm < 3.2) return { ok: false, error: "Surat juda kichik yoki uzoqdan olingan. Varaqni kadrga to‘liq va yaqinroq joylab suratga oling." };
  {
    let s = 0;
    let s2 = 0;
    let n = 0;
    const step = Math.max(1, Math.round(pxPerMm / 3));
    for (let ym = 60; ym < 240; ym += 0.9)
      for (let xm = 30; xm < 180; xm += 0.9) {
        const [u, v] = H(xm, ym);
        const x = u | 0;
        const y = v | 0;
        if (x < step || y < step || x >= w - step || y >= h - step) continue;
        const i = y * w + x;
        const L = 4 * g[i] - g[i - step] - g[i + step] - g[i - step * w] - g[i + step * w];
        s += L;
        s2 += L * L;
        n++;
      }
    const vlap = n ? s2 / n - (s / n) ** 2 : 0;
    if (vlap < 60) return { ok: false, error: "Surat xira (fokus yo‘q yoki qo‘l qimirlagan). Telefonni qimirlatmasdan qayta suratga oling." };
  }
  const bgAt = (x: number, y: number, r: number) => {
    const bg: number[] = [];
    for (let t = 0; t < 24; t++) {
      const an = (t * Math.PI) / 12;
      for (const f of [1.3, 1.45]) {
        const v = px(x + Math.cos(an) * r * f, y + Math.sin(an) * r * f);
        if (v !== null) bg.push(v);
      }
    }
    bg.sort((p, q) => p - q);
    return bg.length ? bg[Math.floor(bg.length * 0.75)] : 255;
  };
  const ringDark = (x: number, y: number, r: number, bgv: number) => {
    let s = 0;
    let n = 0;
    for (let t = 0; t < 32; t++) {
      const an = (t * Math.PI) / 16;
      const c = Math.cos(an);
      const sn = Math.sin(an);
      for (const f of [0.96, 1.0, 1.04]) {
        const v = px(x + c * r * f, y + sn * r * f);
        if (v !== null) {
          s += 1 - v / bgv;
          n++;
        }
      }
    }
    return n ? s / n : 0;
  };
  const inner = (x: number, y: number, r: number) => {
    let si = 0;
    let ni = 0;
    const rr = r * 0.6;
    for (let dy = -rr; dy <= rr + 1e-9; dy += rr / 6)
      for (let dx = -rr; dx <= rr + 1e-9; dx += rr / 6) {
        if (dx * dx + dy * dy > rr * rr) continue;
        const v = px(x + dx, y + dy);
        if (v !== null) {
          si += v;
          ni++;
        }
      }
    return ni ? si / ni : 255;
  };
  const fitField = (P: { x: number; y: number; v: number; w: number }[]) => {
    const F = (x: number, y: number) => [1, x, y, x * x, x * y, y * y];
    const n = 6;
    const A = Array.from({ length: n }, () => new Float64Array(n));
    const B = new Float64Array(n);
    for (const p of P) {
      const f = F(p.x / 100, p.y / 100);
      for (let i = 0; i < n; i++) {
        B[i] += p.w * f[i] * p.v;
        for (let j = 0; j < n; j++) A[i][j] += p.w * f[i] * f[j];
      }
    }
    for (let i = 0; i < n; i++) A[i][i] += 1e-6;
    for (let c = 0; c < n; c++) {
      let q = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[q][c])) q = r;
      [A[c], A[q]] = [A[q], A[c]];
      [B[c], B[q]] = [B[q], B[c]];
      for (let r = 0; r < n; r++)
        if (r !== c) {
          const f = A[r][c] / A[c][c];
          for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
          B[r] -= f * B[c];
        }
    }
    const co = Array.from(B, (v, i) => v / A[i][i]);
    return (x: number, y: number) => {
      const f = F(x / 100, y / 100);
      let s = 0;
      for (let i = 0; i < n; i++) s += co[i] * f[i];
      return s;
    };
  };
  const groups: Record<string, string[]> = {};
  for (const k in bubbles) {
    const i = k.lastIndexOf("_");
    const gk = i > 0 ? k.slice(0, i) : k;
    (groups[gk] = groups[gk] || []).push(k);
  }
  const G = Object.keys(groups).map((gk) => {
    const ks = groups[gk];
    const bgs = ks.map((k) => Math.max(1, bgAt(bubbles[k][0], bubbles[k][1], bubbles[k][2])));
    const cx = ks.reduce((s, k) => s + bubbles[k][0], 0) / ks.length;
    const cy = ks.reduce((s, k) => s + bubbles[k][1], 0) / ks.length;
    const score = (dx: number, dy: number) => {
      let s = 0;
      ks.forEach((k, i) => {
        const [x, y, r] = bubbles[k];
        s += ringDark(x + dx, y + dy, r, bgs[i]);
      });
      return s / ks.length;
    };
    const search = (x0: number, y0: number, R: number, st: number): [number, number, number] => {
      let best = -1;
      let bx = x0;
      let by = y0;
      for (let dy = -R; dy <= R + 1e-9; dy += st)
        for (let dx = -R; dx <= R + 1e-9; dx += st) {
          const v = score(x0 + dx, y0 + dy);
          if (v > best) {
            best = v;
            bx = x0 + dx;
            by = y0 + dy;
          }
        }
      return [bx, by, best];
    };
    return { gk, ks, bgs, cx, cy, search, ox: 0, oy: 0, ring: 0 };
  });
  // 1: wide search per row; 2: smooth distortion field over reliable rows; 3: fine search around the field.
  for (const q of G) {
    let [x, y, v] = q.search(0, 0, 2.4, 0.4);
    [x, y, v] = q.search(x, y, 0.3, 0.1);
    q.ox = x;
    q.oy = y;
    q.ring = v;
  }
  if (G.length >= 12) {
    let use = G.slice();
    let fx = fitField([]);
    let fy = fitField([]);
    for (let it = 0; it < 3; it++) {
      fx = fitField(use.map((q) => ({ x: q.cx, y: q.cy, v: q.ox, w: q.ring * q.ring })));
      fy = fitField(use.map((q) => ({ x: q.cx, y: q.cy, v: q.oy, w: q.ring * q.ring })));
      const res = G.map((q) => Math.hypot(q.ox - fx(q.cx, q.cy), q.oy - fy(q.cx, q.cy)));
      use = G.filter((_, i) => res[i] < 0.7);
      if (use.length < 8) {
        use = G;
        break;
      }
    }
    for (const q of G) {
      const px0 = fx(q.cx, q.cy);
      const py0 = fy(q.cx, q.cy);
      let [x, y, v] = q.search(px0, py0, 0.8, 0.2);
      [x, y, v] = q.search(x, y, 0.15, 0.05);
      q.ox = x;
      q.oy = y;
      q.ring = v;
    }
  }
  const rings = G.map((q) => q.ring).sort((a, b) => a - b);
  const medRing = rings.length ? rings[rings.length >> 1] : 0;
  const D: Record<string, number> = {};
  const pos: Record<string, [number, number]> = {};
  const weak = new Set<string>();
  for (const q of G) {
    if (q.ring < medRing * 0.55) weak.add(q.gk);
    q.ks.forEach((k, i) => {
      const [x, y, r] = bubbles[k];
      D[k] = Math.max(0, Math.min(1, 1 - inner(x + q.ox, y + q.oy, r) / q.bgs[i]));
      pos[k] = [x + q.ox, y + q.oy];
    });
  }
  if (G.length >= 3 && (medRing < 0.3 || weak.size > 0.1 * G.length))
    return { ok: false, error: "Varaqdagi doirachalar joyini ishonchli aniqlab bo‘lmadi (qog‘oz bukilgan, soya yoki noaniq surat). Varaqni tekislab qayta suratga oling." };
  return { ok: true, D, pos, weak, flipped, H, pxPerMm };
}

/** Empty-bubble level per letter/digit family on this sheet (printed letters inside differ). */
function calibrate(D: Record<string, number>) {
  const by: Record<string, number[]> = {};
  for (const k in D) {
    const i = k.lastIndexOf("_");
    const gk = k.slice(0, i);
    const L = k.slice(i + 1);
    const fam = gk.replace(/\d+/g, "#");
    (by[`${fam}|${L}`] = by[`${fam}|${L}`] || []).push(D[k]);
  }
  const cal: Record<string, { med: number; sd: number }> = {};
  for (const key in by) {
    const v = by[key].sort((a, b) => a - b);
    if (v.length < 5) continue;
    const med = v[v.length >> 1];
    const dev = v.map((x) => Math.abs(x - med)).sort((a, b) => a - b);
    const mad = dev[dev.length >> 1];
    cal[key] = { med, sd: 1.4826 * mad + 0.008 };
  }
  return cal;
}

/** One row: the mark ("A".."H", digit, "-" blank, "*" several, "?" doubtful). */
export function decide(vals: Record<string, number>, cal: Record<string, { med: number; sd: number }>, fam: string) {
  const ks = Object.keys(vals);
  const v = ks.map((k) => vals[k] || 0);
  const sorted = v.slice().sort((a, b) => a - b);
  const rowMed = sorted[Math.floor((sorted.length - 1) / 2)];
  const sc = ks
    .map((k, i) => {
      const c = cal[`${fam}|${k}`];
      const base = c ? Math.min(c.med, rowMed + 0.05) : rowMed;
      const sd = c ? c.sd : 0.03;
      return { k, f: v[i], s: v[i] - base, sd };
    })
    .sort((a, b) => b.f - a.f);
  const marked = sc.filter((x) => x.f >= 0.42 && x.s >= 0.25).map((x) => x.k);
  const top = sc.find((x) => marked.includes(x.k));
  const unsure = sc
    .filter((x) => !marked.includes(x.k) && (top ? x.s >= Math.max(0.12, 0.35 * top.s) : x.f >= 0.3 || x.s >= Math.max(0.045, 3 * x.sd) || x.f - rowMed >= 0.085))
    .map((x) => x.k);
  let mark: string;
  if (marked.length === 1 && !unsure.length) mark = marked[0];
  else if (marked.length > 1) {
    const a = sc[0].f;
    const b = sc[1].f;
    mark = b >= 0.6 && b >= 0.7 * a && !unsure.length ? "*" : "?";
  } else if (!marked.length && !unsure.length) mark = "-";
  else mark = "?";
  return { marked, unsure, mark };
}

/** Marks for every row of the sheet (rows the reader found weak are always "?"). */
export function decideAll(D: Record<string, number>, weak: Set<string> = new Set()) {
  const cal = calibrate(D);
  const grp: Record<string, Record<string, number>> = {};
  for (const k in D) {
    const i = k.lastIndexOf("_");
    (grp[k.slice(0, i)] = grp[k.slice(0, i)] || {})[k.slice(i + 1)] = D[k];
  }
  const out: Record<string, { marked: string[]; unsure: string[]; mark: string }> = {};
  for (const gk in grp) {
    const d = decide(grp[gk], cal, gk.replace(/\d+/g, "#"));
    if (weak.has(gk)) d.mark = "?";
    out[gk] = d;
  }
  return out;
}
