/*
 * Physics lab models. Every experiment integrates the real equations of motion (4th-order
 * Runge–Kutta where needed) or uses the exact textbook law, with SI units throughout. Results are
 * sampled for the 3D scene (real-time playback) and for the charts. See SOURCES.md
 * (OpenStax University Physics, Halliday–Resnick–Walker).
 */

import type { Chart, Experiment, ExpResult } from "../bio/experiments";

export const G_PLANETS = [
  { value: 9.81, label: "Yer (9,81 m/s²)" },
  { value: 1.62, label: "Oy (1,62 m/s²)" },
  { value: 3.71, label: "Mars (3,71 m/s²)" },
  { value: 24.79, label: "Yupiter (24,79 m/s²)" },
];

const C = { a: "#2563eb", b: "#16a34a", c: "#dc2626", d: "#9333ea", e: "#ea580c", g: "#64748b" };
const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d).replace(".", ",") : "—");
const deg = Math.PI / 180;

/** Generic RK4 step for y' = f(t, y). */
export function rk4(f: (t: number, y: number[]) => number[], t: number, y: number[], h: number) {
  const k1 = f(t, y);
  const k2 = f(t + h / 2, y.map((v, i) => v + (h / 2) * k1[i]));
  const k3 = f(t + h / 2, y.map((v, i) => v + (h / 2) * k2[i]));
  const k4 = f(t + h, y.map((v, i) => v + h * k3[i]));
  return y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/** Samples [t, ...state] every `every` seconds. */
function integrate(f: (t: number, y: number[]) => number[], y0: number[], T: number, h: number, every: number, stop?: (t: number, y: number[]) => boolean) {
  const out: number[][] = [[0, ...y0]];
  let y = y0;
  let t = 0;
  let next = every;
  const steps = Math.ceil(T / h);
  for (let i = 0; i < steps; i++) {
    y = rk4(f, t, y, h);
    t += h;
    if (stop?.(t, y)) {
      out.push([t, ...y]);
      break;
    }
    if (t >= next - 1e-9) {
      out.push([t, ...y]);
      next += every;
    }
  }
  return out;
}

/** Period from successive upward zero crossings (linear interpolation). */
export function measuredPeriod(samples: number[][], idx = 1) {
  const cross: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1][idx];
    const b = samples[i][idx];
    if (a < 0 && b >= 0) {
      const t0 = samples[i - 1][0];
      const t1 = samples[i][0];
      cross.push(t0 + ((t1 - t0) * -a) / (b - a));
    }
  }
  if (cross.length < 2) return null;
  return (cross[cross.length - 1] - cross[0]) / (cross.length - 1);
}

/* ------------------------------------------------------------------ 1. pendulum */
export function pendulum(L: number, theta0Deg: number, b: number, g: number, T = 20) {
  const f = (_t: number, y: number[]) => [y[1], -(g / L) * Math.sin(y[0]) - b * y[1]];
  const s = integrate(f, [theta0Deg * deg, 0], T, 0.002, 0.02);
  const T0 = 2 * Math.PI * Math.sqrt(L / g);
  const th = theta0Deg * deg;
  const Tseries = T0 * (1 + (th * th) / 16 + (11 * th ** 4) / 3072);
  return { s, T0, Tseries, Tmeasured: measuredPeriod(s) };
}

/* ------------------------------------------------------------------ 2. spring */
export function springMass(m: number, k: number, x0: number, c: number, T = 15) {
  const f = (_t: number, y: number[]) => [y[1], (-k * y[0] - c * y[1]) / m];
  const s = integrate(f, [x0, 0], T, 0.001, 0.02);
  return { s, T0: 2 * Math.PI * Math.sqrt(m / k), zeta: c / (2 * Math.sqrt(k * m)) };
}

/* ------------------------------------------------------------------ 3. incline */
export function incline(angleDeg: number, muS: number, muK: number, g: number, L = 2) {
  const a0 = angleDeg * deg;
  const stays = Math.tan(a0) <= muS;
  const acc = stays ? 0 : g * (Math.sin(a0) - muK * Math.cos(a0));
  const tEnd = acc > 0 ? Math.sqrt((2 * L) / acc) : Infinity;
  return { stays: stays || acc <= 0, acc: Math.max(0, acc), tEnd, vEnd: acc > 0 ? acc * tEnd : 0, L };
}

/* ------------------------------------------------------------------ 4. projectile */
export const BALLS = [
  { value: 0, label: "Havosiz (vakuum)", m: 1, d: 0.1, cd: 0 },
  { value: 1, label: "Futbol to‘pi (0,43 kg, 22 cm)", m: 0.43, d: 0.22, cd: 0.25 },
  { value: 2, label: "Beysbol to‘pi (0,145 kg, 7,4 cm)", m: 0.145, d: 0.074, cd: 0.35 },
  { value: 3, label: "Stol tennisi to‘pi (2,7 g, 4 cm)", m: 0.0027, d: 0.04, cd: 0.5 },
  { value: 4, label: "Yadro (7,26 kg, 12 cm)", m: 7.26, d: 0.12, cd: 0.47 },
];
export function projectile(v0: number, angleDeg: number, h0: number, ball: number, g: number) {
  const b = BALLS[ball] ?? BALLS[0];
  const rho = 1.225;
  const A = (Math.PI * b.d * b.d) / 4;
  const k = b.cd ? (0.5 * rho * b.cd * A) / b.m : 0;
  const f = (_t: number, y: number[]) => {
    const v = Math.hypot(y[2], y[3]);
    return [y[2], y[3], -k * v * y[2], -g - k * v * y[3]];
  };
  const a = angleDeg * deg;
  const s = integrate(f, [0, h0, v0 * Math.cos(a), v0 * Math.sin(a)], 60, 0.001, 0.02, (_t, y) => y[1] < 0);
  // interpolate the exact landing point
  const last = s[s.length - 1];
  const prev = s[s.length - 2] ?? last;
  if (last[2] < 0 && prev[2] >= 0) {
    const r = prev[2] / (prev[2] - last[2]);
    s[s.length - 1] = prev.map((v, i) => v + (last[i] - v) * r);
  }
  const vacuumRange = (v0 * Math.cos(a) / g) * (v0 * Math.sin(a) + Math.sqrt((v0 * Math.sin(a)) ** 2 + 2 * g * h0));
  const vac = Array.from({ length: 41 }, (_, i) => {
    const x = (vacuumRange * i) / 40;
    return [x, h0 + x * Math.tan(a) - (g * x * x) / (2 * v0 * v0 * Math.cos(a) ** 2)] as [number, number];
  });
  const maxH = Math.max(...s.map((r) => r[2]));
  return { s, range: s[s.length - 1][1], flight: s[s.length - 1][0], maxH, vacuumRange, vac, k };
}

/* ------------------------------------------------------------------ 13. rolling race (Rapier) */
/** k = I/(m r²): the shape factor that decides who wins a rolling race. */
export const ROLLERS = [
  { id: "sphere", label: "Yaxlit shar", short: "Shar", k: 2 / 5, color: "#2563eb" },
  { id: "cylinder", label: "Yaxlit silindr", short: "Silindr", k: 1 / 2, color: "#16a34a" },
  { id: "ring", label: "Ichi bo‘sh silindr", short: "Halqa", k: 1, color: "#dc2626" },
  { id: "box", label: "Quti (sirpanadi)", short: "Quti", k: 0, color: "#ea580c" },
] as const;
export type RollerId = (typeof ROLLERS)[number]["id"];

/**
 * Bodies released together from rest on an incline of length L.
 * Rolling without slipping: a = g·sinα/(1 + k), possible while μ ≥ k/(1+k)·tanα;
 * otherwise (and always for the box) the body slides: a = g(sinα − μ·cosα), or stays when tanα ≤ μ.
 */
export function rollingRace(angleDeg: number, mu: number, g: number, L = 1.4) {
  const a = angleDeg * deg;
  const slide = Math.max(0, g * (Math.sin(a) - mu * Math.cos(a)));
  return ROLLERS.map((r) => {
    const isBox = r.id === "box";
    const muNeeded = isBox ? Infinity : (r.k / (1 + r.k)) * Math.tan(a);
    const rolls = !isBox && mu >= muNeeded;
    const acc = rolls ? (g * Math.sin(a)) / (1 + r.k) : isBox && Math.tan(a) <= mu ? 0 : slide;
    const t = acc > 0 ? Math.sqrt((2 * L) / acc) : Infinity;
    return { id: r.id, label: r.label, short: r.short, color: r.color, k: r.k, rolls, muNeeded, acc, t, v: acc > 0 ? acc * t : 0 };
  });
}

/* ------------------------------------------------------------------ 14. bouncing balls (Rapier) */
/**
 * A ball dropped from h0 (bottom of the ball) onto a hard floor with coefficient of restitution e.
 * Each impact multiplies the speed by e, so peak heights fall as h0·e^(2n) and the ball comes to
 * rest after t∞ = t₁·(1 + e)/(1 − e) (a geometric series), t₁ = √(2h0/g).
 */
export function bounceSeries(h0: number, e: number, g: number, T: number, dt = 0.01) {
  const t1 = Math.sqrt((2 * h0) / g);
  const v0 = g * t1;
  const tRest = e < 1 ? (t1 * (1 + e)) / (1 - e) : Infinity;
  const pts: [number, number][] = [];
  const impacts: number[] = [t1];
  // flight n (n ≥ 1) starts at impacts[n-1] with speed v0·e^n
  for (let n = 1, start = t1; start < T && n < 200; n++) {
    const v = v0 * e ** n;
    if (v < 1e-3) break;
    start += (2 * v) / g;
    impacts.push(start);
  }
  for (let t = 0; t <= T + 1e-9; t += dt) {
    let y: number;
    if (t < t1) y = h0 - 0.5 * g * t * t;
    else {
      let i = 0;
      while (i + 1 < impacts.length && impacts[i + 1] <= t) i++;
      const v = v0 * e ** (i + 1);
      const tau = t - impacts[i];
      y = i + 1 < impacts.length || tau < (2 * v) / g ? Math.max(0, v * tau - 0.5 * g * tau * tau) : 0;
    }
    pts.push([Math.round(t * 1000) / 1000, y]);
  }
  return { pts, t1, v0, tRest, peaks: [1, 2, 3].map((n) => h0 * e ** (2 * n)), impacts };
}

/* ------------------------------------------------------------------ 5. collisions */
export function collision(m1: number, m2: number, v1: number, v2: number, e: number) {
  const v1f = (m1 * v1 + m2 * v2 - m2 * e * (v1 - v2)) / (m1 + m2);
  const v2f = (m1 * v1 + m2 * v2 + m1 * e * (v1 - v2)) / (m1 + m2);
  const p0 = m1 * v1 + m2 * v2;
  const k0 = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
  const k1 = 0.5 * m1 * v1f * v1f + 0.5 * m2 * v2f * v2f;
  return { v1f, v2f, p0, p1: m1 * v1f + m2 * v2f, k0, k1, lost: k0 - k1 };
}

/* ------------------------------------------------------------------ 6. buoyancy */
export const MATERIALS = [
  { value: 600, label: "Qarag‘ay yog‘ochi (600 kg/m³)" },
  { value: 917, label: "Muz (917 kg/m³)" },
  { value: 1200, label: "Plastmassa — PVX (1 200 kg/m³)" },
  { value: 2700, label: "Alyuminiy (2 700 kg/m³)" },
  { value: 7870, label: "Temir (7 870 kg/m³)" },
  { value: 19300, label: "Oltin (19 300 kg/m³)" },
];
export const LIQUIDS = [
  { value: 1000, label: "Toza suv (1 000 kg/m³)" },
  { value: 1025, label: "Dengiz suvi (1 025 kg/m³)" },
  { value: 900, label: "O‘simlik yog‘i (900 kg/m³)" },
  { value: 789, label: "Etanol (789 kg/m³)" },
  { value: 13534, label: "Simob (13 534 kg/m³)" },
];
export function buoyancy(rhoObj: number, volCm3: number, rhoLiq: number, g: number) {
  const V = volCm3 * 1e-6;
  const W = rhoObj * V * g;
  const floats = rhoObj < rhoLiq;
  const fraction = floats ? rhoObj / rhoLiq : 1;
  const FA = rhoLiq * V * fraction * g;
  return { W, FA, apparent: Math.max(0, W - rhoLiq * V * g), floats, fraction, mass: rhoObj * V };
}

/* ------------------------------------------------------------------ 7. DC circuit */
export function dcCircuit(emf: number, r: number, R1: number, R2: number, parallel: boolean) {
  const Rext = parallel ? (R1 * R2) / (R1 + R2) : R1 + R2;
  const I = emf / (Rext + r);
  const U = I * Rext;
  const I1 = parallel ? U / R1 : I;
  const I2 = parallel ? U / R2 : I;
  const U1 = I1 * R1;
  const U2 = I2 * R2;
  return { Rext, I, U, I1, I2, U1, U2, P1: U1 * I1, P2: U2 * I2, Ploss: I * I * r, eff: Rext / (Rext + r) };
}

/* ------------------------------------------------------------------ 8. RC */
export function rcCircuit(emf: number, Rk: number, CuF: number, charging: boolean) {
  const tau = Rk * 1e3 * CuF * 1e-6;
  const Tend = 5 * tau;
  const pts = Array.from({ length: 101 }, (_, i) => {
    const t = (Tend * i) / 100;
    const vc = charging ? emf * (1 - Math.exp(-t / tau)) : emf * Math.exp(-t / tau);
    const ic = ((charging ? emf - vc : vc) / (Rk * 1e3)) * 1e3; // mA
    return [t, vc, ic];
  });
  return { tau, Tend, pts };
}

/* ------------------------------------------------------------------ 9. refraction */
export const MEDIA = [
  { value: 1.0003, label: "Havo (1,0003)" },
  { value: 1.333, label: "Suv (1,333)" },
  { value: 1.5, label: "Shisha (1,50)" },
  { value: 1.77, label: "Safir (1,77)" },
  { value: 2.417, label: "Olmos (2,417)" },
];
/** Unpolarised Fresnel reflectance. */
export function fresnel(n1: number, n2: number, iDeg: number) {
  const i = iDeg * deg;
  const s = (n1 / n2) * Math.sin(i);
  if (s >= 1) return { t: null as number | null, R: 1 };
  const t = Math.asin(s);
  const rs = ((n1 * Math.cos(i) - n2 * Math.cos(t)) / (n1 * Math.cos(i) + n2 * Math.cos(t))) ** 2;
  const rp = ((n1 * Math.cos(t) - n2 * Math.cos(i)) / (n1 * Math.cos(t) + n2 * Math.cos(i))) ** 2;
  return { t: t / deg, R: (rs + rp) / 2 };
}

/* ------------------------------------------------------------------ 10. thin lens */
export function thinLens(fCm: number, doCm: number, hCm: number) {
  const di = 1 / (1 / fCm - 1 / doCm);
  const m = -di / doCm;
  return { di, m, hi: m * hCm, real: di > 0, inverted: m < 0, atFocus: Math.abs(doCm - fCm) < 1e-6 };
}

/* ------------------------------------------------------------------ 11. ideal gas */
export const R_GAS = 8.314;
export function gasProcess(kind: number, n: number, T1: number, V1L: number, ratio: number) {
  // kind: 0 isothermal, 1 isobaric, 2 isochoric, 3 adiabatic (diatomic, γ = 1.4)
  const V1 = V1L / 1000;
  const P1 = (n * R_GAS * T1) / V1;
  const gamma = 1.4;
  const path: [number, number][] = [];
  const N = 60;
  let V2 = V1;
  let T2 = T1;
  let P2 = P1;
  for (let i = 0; i <= N; i++) {
    const k = 1 + ((ratio - 1) * i) / N;
    let V = V1;
    let P = P1;
    if (kind === 0) {
      V = V1 * k;
      P = (n * R_GAS * T1) / V;
    } else if (kind === 1) {
      V = V1 * k;
      P = P1;
    } else if (kind === 2) {
      P = P1 * k;
      V = V1;
    } else {
      V = V1 * k;
      P = P1 * Math.pow(V1 / V, gamma);
    }
    path.push([V * 1000, P / 1000]);
    if (i === N) {
      V2 = V;
      P2 = P;
      T2 = (P * V) / (n * R_GAS);
    }
  }
  let W = 0; // work done BY the gas, J
  for (let i = 1; i < path.length; i++) W += ((path[i][1] + path[i - 1][1]) / 2) * 1000 * ((path[i][0] - path[i - 1][0]) / 1000);
  const dU = n * (kind === 3 ? 2.5 : 2.5) * R_GAS * (T2 - T1); // diatomic Cv = 5/2 R
  return { P1, P2, V1, V2, T1, T2, W, dU, Q: dU + W, path };
}

/* ------------------------------------------------------------------ 12. standing waves */
export function standingWave(L: number, tension: number, muGm: number, n: number) {
  const mu = muGm / 1000;
  const v = Math.sqrt(tension / mu);
  return { v, f: (n * v) / (2 * L), lambda: (2 * L) / n, harmonics: Array.from({ length: 8 }, (_, i) => [(i + 1), ((i + 1) * v) / (2 * L)] as [number, number]) };
}

/* ------------------------------------------------------------------ library */

const series = (s: number[][], idx: number, k = 1): [number, number][] => s.map((r) => [r[0], r[idx] * k]);

export interface PhysExperiment extends Experiment {
  /** play back in real time (simulated seconds = wall-clock seconds) */
  realtime?: boolean;
  scene: string;
}

export const PHYS_EXPERIMENTS: PhysExperiment[] = [
  {
    id: "pendulum",
    scene: "pendulum",
    realtime: true,
    title: "Matematik mayatnik",
    en: "Simple pendulum",
    icon: "⏱",
    intro: "Ipga osilgan yuk tebranadi. Kichik burchaklarda davr faqat ip uzunligi va erkin tushish tezlanishiga bog‘liq.",
    objective: "Davrning uzunlik, amplituda va g ga bog‘liqligini o‘lchash; kichik burchak yaqinlashuvini tekshirish.",
    initial: "Yuk muvozanatdan θ₀ burchakka og‘dirilib, boshlang‘ich tezliksiz qo‘yib yuboriladi.",
    model: "θ″ = −(g/L)·sin θ − b·θ′ (chiziqli bo‘lmagan tenglama, RK4, qadam 2 ms). T₀ = 2π√(L/g).",
    params: [
      { id: "L", label: "Ip uzunligi", unit: "m", min: 0.2, max: 2, step: 0.05, value: 1 },
      { id: "theta", label: "Boshlang‘ich burchak", unit: "°", min: 2, max: 170, step: 1, value: 20 },
      { id: "b", label: "So‘nish koeffitsiyenti", unit: "1/s", min: 0, max: 0.5, step: 0.01, value: 0.02 },
      { id: "g", label: "Sayyora", unit: "", min: 1, max: 25, step: 0.01, value: 9.81, options: G_PLANETS },
    ],
    duration: 20,
    timeUnit: "s",
    refs: ["openstax-up1-15"],
    run(p) {
      const r = pendulum(p.L, p.theta, p.b, p.g);
      const m = 0.2;
      const energy = r.s.map((row) => {
        const h = p.L * (1 - Math.cos(row[1]));
        const v = p.L * row[2];
        return [row[0], 0.5 * m * v * v, m * p.g * h];
      });
      const charts: Chart[] = [
        { title: "Og‘ish burchagi", x: "Vaqt, s", y: "θ, °", time: true, series: [{ label: "θ(t) — aniq yechim", color: C.a, points: series(r.s, 1, 1 / deg) }] },
        {
          title: "Energiya (yuk 0,2 kg)",
          x: "Vaqt, s",
          y: "E, J",
          time: true,
          series: [
            { label: "Kinetik", color: C.c, points: energy.map((e) => [e[0], e[1]]) },
            { label: "Potensial", color: C.b, points: energy.map((e) => [e[0], e[2]]) },
            { label: "To‘liq", color: C.g, points: energy.map((e) => [e[0], e[1] + e[2]]), dashed: true },
          ],
        },
      ];
      const err = r.Tmeasured ? ((r.Tmeasured - r.T0) / r.T0) * 100 : null;
      return {
        charts,
        summary: [
          { label: "Kichik burchak formulasi T₀", value: `${fmt(r.T0, 3)} s` },
          { label: "Simulyatsiyada o‘lchangan T", value: r.Tmeasured ? `${fmt(r.Tmeasured, 3)} s` : "—" },
          { label: "Katta amplituda tuzatmasi", value: `${fmt(r.Tseries, 3)} s` },
          { label: "Farq T₀ dan", value: err !== null ? `${fmt(err, 2)} %` : "—" },
          { label: "Chastota", value: r.Tmeasured ? `${fmt(1 / r.Tmeasured, 3)} Hz` : "—" },
        ],
        observations: [
          p.theta <= 15 ? "Kichik burchakda o‘lchangan davr T₀ = 2π√(L/g) ga juda yaqin." : `θ₀ = ${p.theta}° da davr T₀ dan sezilarli katta — sin θ ≈ θ yaqinlashuvi buziladi.`,
          p.b > 0 ? "Havo qarshiligi tufayli amplituda asta-sekin kamayadi, to‘liq energiya issiqlikka aylanadi." : "So‘nish yo‘q — to‘liq energiya saqlanadi.",
          "Davr yuk massasiga bog‘liq emas.",
        ],
        conclusion: "Mayatnik davri ip uzunligining kvadrat ildiziga to‘g‘ri, g ning kvadrat ildiziga teskari proporsional; katta amplitudalarda davr ortadi (izoxronlik faqat taxminiy).",
        viz: { s: r.s, L: p.L, duration: 20 },
      };
    },
  },
  {
    id: "spring",
    scene: "spring",
    realtime: true,
    title: "Prujinali mayatnik",
    en: "Mass–spring oscillator",
    icon: "🌀",
    intro: "Prujinaga osilgan yuk garmonik tebranadi; prujina Guk qonuniga bo‘ysunadi: F = −kx.",
    objective: "Davrning massa va bikirlikka bog‘liqligini va so‘nish turlarini o‘rganish.",
    initial: "Yuk muvozanatdan x₀ ga tortilib qo‘yib yuboriladi.",
    model: "m·x″ = −k·x − c·x′ (RK4). T = 2π√(m/k); so‘nish darajasi ζ = c / (2√(km)).",
    params: [
      { id: "m", label: "Yuk massasi", unit: "kg", min: 0.1, max: 5, step: 0.05, value: 0.5 },
      { id: "k", label: "Prujina bikirligi", unit: "N/m", min: 5, max: 200, step: 1, value: 20 },
      { id: "x0", label: "Boshlang‘ich cho‘zilish", unit: "m", min: 0.01, max: 0.25, step: 0.01, value: 0.1 },
      { id: "c", label: "So‘ndirish", unit: "kg/s", min: 0, max: 10, step: 0.05, value: 0.15 },
    ],
    duration: 15,
    timeUnit: "s",
    refs: ["openstax-up1-15"],
    run(p) {
      const r = springMass(p.m, p.k, p.x0, p.c);
      const zeta = r.zeta;
      return {
        charts: [
          { title: "Siljish", x: "Vaqt, s", y: "x, cm", time: true, series: [{ label: "x(t)", color: C.a, points: series(r.s, 1, 100) }] },
          {
            title: "Energiya",
            x: "Vaqt, s",
            y: "E, J",
            time: true,
            series: [
              { label: "Kinetik", color: C.c, points: r.s.map((row) => [row[0], 0.5 * p.m * row[2] ** 2]) },
              { label: "Elastik", color: C.b, points: r.s.map((row) => [row[0], 0.5 * p.k * row[1] ** 2]) },
            ],
          },
        ],
        summary: [
          { label: "Xususiy davr T", value: `${fmt(r.T0, 3)} s` },
          { label: "Chastota", value: `${fmt(1 / r.T0, 3)} Hz` },
          { label: "So‘nish darajasi ζ", value: fmt(zeta, 3) },
          { label: "Rejim", value: zeta < 1 ? "kam so‘nuvchi tebranish" : zeta === 1 ? "kritik so‘nish" : "aperiodik (tebranishsiz)" },
        ],
        observations: [zeta >= 1 ? "So‘nish kuchli — yuk tebranmay muvozanatga qaytadi." : "Yuk tebranadi, amplituda eksponensial kamayadi.", "Massa 4 marta oshsa, davr 2 marta ortadi."],
        conclusion: "Prujinali mayatnik davri T = 2π√(m/k) — amplitudaga bog‘liq emas (Guk qonuni bajarilganda).",
        viz: { s: r.s, x0: p.x0, m: p.m, duration: 15 },
      };
    },
  },
  {
    id: "incline",
    scene: "incline",
    realtime: true,
    title: "Qiya tekislik va ishqalanish",
    en: "Inclined plane with friction",
    icon: "📐",
    intro: "Qiya tekislikdagi brusokka og‘irlik kuchi, tayanch reaksiyasi va ishqalanish kuchi ta’sir qiladi.",
    objective: "Brusok qachon sirpanishini (tg α > μs) va tezlanishini aniqlash.",
    initial: "Brusok 2 m uzunlikdagi qiya tekislik tepasida tinch turibdi.",
    model: "a = g(sin α − μk·cos α); sirpanish sharti: tg α > μs.",
    params: [
      { id: "angle", label: "Qiyalik burchagi", unit: "°", min: 0, max: 60, step: 0.5, value: 30 },
      { id: "muS", label: "Tinchlikdagi ishqalanish μs", unit: "", min: 0, max: 1, step: 0.01, value: 0.4 },
      { id: "muK", label: "Sirpanish ishqalanishi μk", unit: "", min: 0, max: 1, step: 0.01, value: 0.3 },
      { id: "g", label: "Sayyora", unit: "", min: 1, max: 25, step: 0.01, value: 9.81, options: G_PLANETS },
    ],
    duration: 4,
    timeUnit: "s",
    refs: ["openstax-up1-6"],
    run(p) {
      const muK = Math.min(p.muK, p.muS);
      const r = incline(p.angle, p.muS, muK, p.g);
      const T = Number.isFinite(r.tEnd) ? r.tEnd : 4;
      const pts = Array.from({ length: 51 }, (_, i) => (T * i) / 50);
      return {
        charts: [
          { title: "Bosib o‘tilgan yo‘l", x: "Vaqt, s", y: "s, m", time: true, series: [{ label: "s(t)", color: C.a, points: pts.map((t) => [t, 0.5 * r.acc * t * t]) }] },
          { title: "Tezlanishning burchakka bog‘liqligi", x: "α, °", y: "a, m/s²", series: [{ label: "a(α)", color: C.c, points: Array.from({ length: 61 }, (_, i) => [i, incline(i, p.muS, muK, p.g).acc]) }], marker: [p.angle, r.acc] },
        ],
        summary: [
          { label: "Holat", value: r.stays ? "brusok joyida turadi" : "brusok sirpanadi" },
          { label: "Tezlanish", value: `${fmt(r.acc, 3)} m/s²` },
          { label: "Pastga yetib borish vaqti", value: r.stays ? "—" : `${fmt(r.tEnd, 2)} s` },
          { label: "Pastdagi tezlik", value: r.stays ? "0" : `${fmt(r.vEnd, 2)} m/s` },
          { label: "Sirpanish boshlanadigan burchak", value: `${fmt(Math.atan(p.muS) / deg, 1)}°` },
        ],
        observations: [r.stays ? `tg ${p.angle}° = ${fmt(Math.tan(p.angle * deg), 3)} ≤ μs = ${fmt(p.muS)} — tinch ishqalanish kuchi brusokni ushlab turadi.` : "Og‘irlik kuchining tekislik bo‘ylab tashkil etuvchisi ishqalanishdan katta — brusok tezlanish bilan sirpanadi.", "Tezlanish brusok massasiga bog‘liq emas."],
        conclusion: "Nyutonning ikkinchi qonuni: ma = mg·sin α − μk·mg·cos α. Ishqalanish koeffitsiyentini sirpanish boshlangan burchakdan o‘lchash mumkin: μs = tg α_kr.",
        viz: { acc: r.acc, angle: p.angle, stays: r.stays, duration: T },
      };
    },
  },
  {
    id: "projectile",
    scene: "projectile",
    realtime: true,
    title: "Gorizontga burchak ostida otish",
    en: "Projectile motion with air drag",
    icon: "🎯",
    intro: "Otilgan jism parabola bo‘ylab uchadi; havo qarshiligi trayektoriyani qisqartiradi va nosimmetrik qiladi.",
    objective: "Uchish uzoqligi va balandligining tezlik, burchak va havo qarshiligiga bog‘liqligi.",
    initial: "Jism h₀ balandlikdan v₀ tezlik bilan α burchak ostida otiladi.",
    model: "m·a = m·g + F_q, F_q = −½ρ·C_d·A·|v|·v (kvadratik qarshilik, ρ = 1,225 kg/m³, RK4).",
    params: [
      { id: "v0", label: "Boshlang‘ich tezlik", unit: "m/s", min: 2, max: 60, step: 0.5, value: 20 },
      { id: "angle", label: "Otish burchagi", unit: "°", min: 5, max: 85, step: 1, value: 45 },
      { id: "h0", label: "Boshlang‘ich balandlik", unit: "m", min: 0, max: 30, step: 0.5, value: 0 },
      { id: "ball", label: "Jism", unit: "", min: 0, max: 4, step: 1, value: 1, options: BALLS.map((b) => ({ value: b.value, label: b.label })) },
      { id: "g", label: "Sayyora", unit: "", min: 1, max: 25, step: 0.01, value: 9.81, options: G_PLANETS },
    ],
    duration: 5,
    timeUnit: "s",
    refs: ["openstax-up1-4"],
    run(p) {
      const r = projectile(p.v0, p.angle, p.h0, p.ball, p.g);
      return {
        charts: [
          {
            title: "Trayektoriya",
            x: "x, m",
            y: "y, m",
            series: [
              { label: BALLS[p.ball]?.cd ? "Havo qarshiligi bilan" : "Vakuumda", color: C.a, points: r.s.map((row) => [row[1], row[2]]) },
              ...(BALLS[p.ball]?.cd ? [{ label: "Vakuumda (taqqoslash)", color: C.g, points: r.vac, dashed: true }] : []),
            ],
          },
          { title: "Tezlik moduli", x: "Vaqt, s", y: "v, m/s", time: true, series: [{ label: "|v|(t)", color: C.c, points: r.s.map((row) => [row[0], Math.hypot(row[3], row[4])]) }] },
        ],
        summary: [
          { label: "Uchish uzoqligi", value: `${fmt(r.range, 2)} m` },
          { label: "Vakuumda bo‘lardi", value: `${fmt(r.vacuumRange, 2)} m` },
          { label: "Maksimal balandlik", value: `${fmt(r.maxH, 2)} m` },
          { label: "Uchish vaqti", value: `${fmt(r.flight, 2)} s` },
        ],
        observations: [
          BALLS[p.ball]?.cd ? `Havo qarshiligi uzoqlikni ${fmt((1 - r.range / r.vacuumRange) * 100, 1)} % ga kamaytirdi; tushish qismi tikroq.` : "Vakuumda trayektoriya simmetrik parabola.",
          "Vakuumda va h₀ = 0 da eng uzoq otish 45° da bo‘ladi; havo qarshiligida optimal burchak kichikroq.",
        ],
        conclusion: "Gorizontal va vertikal harakatlar mustaqil: x — tekis (vakuumda), y — tekis tezlanuvchan. Real havoda qarshilik kuchi tezlik kvadratiga proporsional.",
        viz: { s: r.s, range: r.range, maxH: r.maxH, duration: r.flight, ball: p.ball },
      };
    },
  },
  {
    id: "collision",
    scene: "collision",
    realtime: true,
    title: "To‘qnashuvlar (havo yostiqli yo‘l)",
    en: "1D collisions",
    icon: "💥",
    intro: "Ishqalanishsiz yo‘ldagi ikki aravacha to‘qnashadi. Impuls har doim saqlanadi; kinetik energiya faqat elastik urilishda saqlanadi.",
    objective: "Tiklanish koeffitsiyenti e ning to‘qnashuv natijasiga ta’sirini o‘rganish.",
    initial: "Aravachalar 1,2 m masofada, v₁ va v₂ tezliklar bilan harakatlanadi.",
    model: "m₁v₁ + m₂v₂ = m₁v₁′ + m₂v₂′; v₂′ − v₁′ = −e(v₂ − v₁). e = 1 — elastik, e = 0 — mutlaq noelastik.",
    params: [
      { id: "m1", label: "1-aravacha massasi", unit: "kg", min: 0.1, max: 3, step: 0.05, value: 0.5 },
      { id: "m2", label: "2-aravacha massasi", unit: "kg", min: 0.1, max: 3, step: 0.05, value: 0.5 },
      { id: "v1", label: "1-aravacha tezligi", unit: "m/s", min: -1, max: 1.5, step: 0.05, value: 0.8 },
      { id: "v2", label: "2-aravacha tezligi", unit: "m/s", min: -1.5, max: 1, step: 0.05, value: 0 },
      { id: "e", label: "Tiklanish koeffitsiyenti e", unit: "", min: 0, max: 1, step: 0.05, value: 1 },
    ],
    duration: 4,
    timeUnit: "s",
    refs: ["openstax-up1-9"],
    run(p) {
      const r = collision(p.m1, p.m2, p.v1, p.v2, p.e);
      const gap = 1.2;
      const closing = p.v1 - p.v2;
      const tc = closing > 0 ? gap / closing : Infinity;
      const T = Number.isFinite(tc) ? Math.min(8, tc * 2 + 1) : 4;
      const mk = (pre: number, post: number) => Array.from({ length: 81 }, (_, i) => {
        const t = (T * i) / 80;
        return [t, t < tc ? pre : post] as [number, number];
      });
      return {
        charts: [
          {
            title: "Impuls",
            x: "Vaqt, s",
            y: "p, kg·m/s",
            time: true,
            series: [
              { label: "1-aravacha", color: C.a, points: mk(p.m1 * p.v1, p.m1 * r.v1f) },
              { label: "2-aravacha", color: C.c, points: mk(p.m2 * p.v2, p.m2 * r.v2f) },
              { label: "Jami", color: C.g, points: mk(r.p0, r.p1), dashed: true },
            ],
          },
          { title: "Kinetik energiya (jami)", x: "Vaqt, s", y: "E, J", time: true, series: [{ label: "ΣE_k", color: C.e, points: mk(r.k0, r.k1) }] },
        ],
        summary: [
          { label: "v₁′", value: `${fmt(r.v1f, 3)} m/s` },
          { label: "v₂′", value: `${fmt(r.v2f, 3)} m/s` },
          { label: "Jami impuls", value: `${fmt(r.p0, 3)} → ${fmt(r.p1, 3)} kg·m/s` },
          { label: "Yo‘qolgan kinetik energiya", value: `${fmt(r.lost, 4)} J (${r.k0 ? fmt((r.lost / r.k0) * 100, 1) : 0} %)` },
        ],
        observations: [Number.isFinite(tc) ? `To‘qnashuv ≈ ${fmt(tc, 2)} s da sodir bo‘ladi.` : "Aravachalar bir-biriga yaqinlashmaydi — to‘qnashuv yo‘q.", p.e === 1 ? "Elastik urilish: kinetik energiya saqlanadi." : p.e === 0 ? "Mutlaq noelastik: aravachalar birga harakatlanadi." : "Noelastik urilish: energiyaning bir qismi issiqlik va deformatsiyaga o‘tadi.", "Jami impuls hamma holatda o‘zgarmaydi."],
        conclusion: "Yopiq sistemada impulsning saqlanish qonuni doim bajariladi; mexanik energiya esa faqat elastik to‘qnashuvda saqlanadi.",
        viz: { tc, v1: p.v1, v2: p.v2, v1f: r.v1f, v2f: r.v2f, m1: p.m1, m2: p.m2, gap, duration: T },
      };
    },
  },
  {
    id: "buoyancy",
    scene: "buoyancy",
    realtime: true,
    title: "Arximed qonuni",
    en: "Buoyancy (Archimedes' principle)",
    icon: "⚓",
    intro: "Suyuqlikka botirilgan jismga siqib chiqarilgan suyuqlik og‘irligiga teng ko‘taruvchi kuch ta’sir qiladi.",
    objective: "Dinamometr ko‘rsatkichi botish chuqurligi, jism va suyuqlik zichligiga qanday bog‘liqligini o‘lchash.",
    initial: "Dinamometrga osilgan kub shaklidagi jism asta-sekin suyuqlikka tushiriladi.",
    model: "F_A = ρ_suyuq·g·V_botgan; dinamometr: F = mg − F_A (≥ 0). ρ_jism < ρ_suyuq bo‘lsa, jism suzadi.",
    params: [
      { id: "rho", label: "Jism materiali", unit: "", min: 100, max: 20000, step: 1, value: 2700, options: MATERIALS },
      { id: "vol", label: "Jism hajmi", unit: "cm³", min: 10, max: 1000, step: 10, value: 200 },
      { id: "liq", label: "Suyuqlik", unit: "", min: 700, max: 14000, step: 1, value: 1000, options: LIQUIDS },
      { id: "g", label: "Sayyora", unit: "", min: 1, max: 25, step: 0.01, value: 9.81, options: G_PLANETS },
    ],
    duration: 8,
    timeUnit: "s",
    refs: ["openstax-up1-14"],
    run(p) {
      const r = buoyancy(p.rho, p.vol, p.liq, p.g);
      const side = Math.cbrt(p.vol) / 100; // m
      const reading = (f: number) => Math.max(0, r.W - p.liq * p.vol * 1e-6 * Math.min(f, r.fraction) * p.g);
      return {
        charts: [
          { title: "Dinamometr ko‘rsatkichi", x: "Botish ulushi, %", y: "F, N", series: [{ label: "F = mg − F_A", color: C.a, points: Array.from({ length: 51 }, (_, i) => [i * 2, reading(i / 50)]) }] },
          { title: "Ko‘rsatkich vaqt bo‘yicha", x: "Vaqt, s", y: "F, N", time: true, series: [{ label: "F(t)", color: C.b, points: Array.from({ length: 81 }, (_, i) => [(8 * i) / 80, reading(Math.max(0, Math.min(1, ((8 * i) / 80 - 2) / 4)))]) }] },
        ],
        summary: [
          { label: "Jism massasi", value: `${fmt(r.mass * 1000, 1)} g` },
          { label: "Havodagi og‘irlik mg", value: `${fmt(r.W, 3)} N` },
          { label: "To‘liq botganda F_A", value: `${fmt(p.liq * p.vol * 1e-6 * p.g, 3)} N` },
          { label: "Suyuqlikdagi ko‘rsatkich", value: r.floats ? "0 N (jism suzadi)" : `${fmt(r.apparent, 3)} N` },
          { label: "Holat", value: r.floats ? `suzadi, ${fmt(r.fraction * 100, 1)} % botgan` : "cho‘kadi" },
        ],
        observations: [r.floats ? "Jism zichligi suyuqlikdan kichik — u qisman botib suzadi; ko‘taruvchi kuch og‘irlikka tenglashadi." : "Jism zichligi suyuqlikdan katta — u cho‘kadi, lekin suyuqlikda yengilroq ko‘rinadi.", `Hajm tomoni ≈ ${fmt(side * 100, 1)} cm.`],
        conclusion: "Arximed kuchi jismning materialiga emas, botgan qismining hajmi va suyuqlik zichligiga bog‘liq.",
        viz: { floats: r.floats, fraction: r.fraction, side, W: r.W, readingFull: r.floats ? 0 : r.apparent, liq: p.liq, rho: p.rho, duration: 8 },
      };
    },
  },
  {
    id: "circuit",
    scene: "circuit",
    title: "Om qonuni: elektr zanjiri",
    en: "Ohm's law: DC circuit",
    icon: "🔋",
    intro: "Manba, ikkita lampochka (rezistor), ampermetr va voltmetrdan iborat zanjir.",
    objective: "Ketma-ket va parallel ulashda tok, kuchlanish va quvvatni o‘lchash.",
    initial: "Kalit ulanganda zanjirdan tok o‘ta boshlaydi.",
    model: "To‘la zanjir uchun Om qonuni: I = ε / (R + r). Ketma-ket: R = R₁ + R₂; parallel: 1/R = 1/R₁ + 1/R₂. P = U·I.",
    params: [
      { id: "emf", label: "Manba EYuK ε", unit: "V", min: 1.5, max: 24, step: 0.5, value: 9 },
      { id: "r", label: "Ichki qarshilik r", unit: "Ω", min: 0, max: 5, step: 0.1, value: 0.5 },
      { id: "R1", label: "R₁", unit: "Ω", min: 1, max: 200, step: 1, value: 20 },
      { id: "R2", label: "R₂", unit: "Ω", min: 1, max: 200, step: 1, value: 40 },
      { id: "par", label: "Ulanish", unit: "", min: 0, max: 1, step: 1, value: 0, options: [{ value: 0, label: "Ketma-ket" }, { value: 1, label: "Parallel" }] },
    ],
    duration: 6,
    timeUnit: "s",
    refs: ["openstax-up2-9"],
    run(p) {
      const r = dcCircuit(p.emf, p.r, p.R1, p.R2, p.par === 1);
      return {
        charts: [
          {
            title: "Foydali quvvat va tashqi qarshilik",
            x: "R_tashqi, Ω",
            y: "P, W",
            series: [{ label: "P = ε²R/(R+r)²", color: C.e, points: Array.from({ length: 81 }, (_, i) => { const R = 0.5 + i * 2.5; return [R, (p.emf ** 2 * R) / (R + p.r) ** 2]; }) }],
            marker: [r.Rext, r.U * r.I],
          },
          { title: "Manbaning volt-amper xarakteristikasi", x: "I, A", y: "U, V", series: [{ label: "U = ε − Ir", color: C.a, points: [[0, p.emf], [p.r ? p.emf / p.r : 50, 0]] }], marker: [r.I, r.U] },
        ],
        summary: [
          { label: "Tashqi qarshilik", value: `${fmt(r.Rext, 2)} Ω` },
          { label: "Ampermetr (umumiy tok)", value: `${fmt(r.I, 3)} A` },
          { label: "Voltmetr (qisqichlarda)", value: `${fmt(r.U, 3)} V` },
          { label: "Lampa 1: U, I, P", value: `${fmt(r.U1)} V · ${fmt(r.I1, 3)} A · ${fmt(r.P1)} W` },
          { label: "Lampa 2: U, I, P", value: `${fmt(r.U2)} V · ${fmt(r.I2, 3)} A · ${fmt(r.P2)} W` },
          { label: "Manba FIK", value: `${fmt(r.eff * 100, 1)} %` },
        ],
        observations: [p.par ? "Parallel ulashda kuchlanish bir xil, kichik qarshilikli lampa yorug‘roq yonadi." : "Ketma-ket ulashda tok bir xil, katta qarshilikli lampa yorug‘roq yonadi.", `Ichki qarshilikda ${fmt(r.Ploss, 3)} W issiqlik ajraladi.`],
        conclusion: "Maksimal foydali quvvat tashqi qarshilik ichki qarshilikka teng bo‘lganda (R = r) erishiladi; bunda FIK 50 %.",
        viz: { ...r, par: p.par === 1, duration: 6 },
      };
    },
  },
  {
    id: "rc",
    scene: "rc",
    realtime: true,
    title: "Kondensatorning zaryadlanishi (RC zanjir)",
    en: "RC circuit",
    icon: "⚡",
    intro: "Kondensator rezistor orqali zaryadlanadi yoki razryadlanadi; kuchlanish eksponensial o‘zgaradi.",
    objective: "Vaqt doimiysi τ = RC ni aniqlash.",
    initial: "Kalit yopiladi (zaryadlash) yoki zaryadlangan kondensator rezistorga ulanadi (razryad).",
    model: "U_C(t) = ε(1 − e^(−t/RC)) — zaryadlash; U_C(t) = ε·e^(−t/RC) — razryad.",
    params: [
      { id: "emf", label: "Manba kuchlanishi", unit: "V", min: 1, max: 24, step: 0.5, value: 9 },
      { id: "R", label: "Qarshilik", unit: "kΩ", min: 1, max: 100, step: 1, value: 10 },
      { id: "C", label: "Sig‘im", unit: "µF", min: 10, max: 1000, step: 10, value: 200 },
      { id: "mode", label: "Rejim", unit: "", min: 0, max: 1, step: 1, value: 1, options: [{ value: 1, label: "Zaryadlash" }, { value: 0, label: "Razryad" }] },
    ],
    duration: 10,
    timeUnit: "s",
    refs: ["openstax-up2-10"],
    run(p) {
      const r = rcCircuit(p.emf, p.R, p.C, p.mode === 1);
      return {
        charts: [
          { title: "Kondensatordagi kuchlanish", x: "Vaqt, s", y: "U_C, V", time: true, series: [{ label: "U_C(t)", color: C.a, points: r.pts.map((x) => [x[0], x[1]]) }] },
          { title: "Zanjirdagi tok", x: "Vaqt, s", y: "I, mA", time: true, series: [{ label: "I(t)", color: C.c, points: r.pts.map((x) => [x[0], x[2]]) }] },
        ],
        summary: [
          { label: "Vaqt doimiysi τ = RC", value: `${fmt(r.tau, 3)} s` },
          { label: "τ dan keyin", value: p.mode ? "63,2 % zaryadlangan" : "36,8 % qolgan" },
          { label: "5τ dan keyin", value: p.mode ? "99,3 % zaryadlangan" : "0,7 % qolgan" },
          { label: "To‘liq zaryad", value: `${fmt(p.C * p.emf, 0)} µC, energiya ${fmt(0.5 * p.C * 1e-6 * p.emf ** 2 * 1000, 2)} mJ` },
        ],
        observations: ["Boshida tok maksimal, keyin eksponensial kamayadi.", "R yoki C ikki marta oshsa, jarayon ikki marta sekinlashadi."],
        conclusion: "RC zanjirda o‘tish jarayoni vaqt doimiysi τ = RC bilan tavsiflanadi; amalda 5τ dan keyin jarayon tugagan hisoblanadi.",
        viz: { pts: r.pts, emf: p.emf, charging: p.mode === 1, duration: r.Tend },
      };
    },
  },
  {
    id: "refraction",
    scene: "refraction",
    title: "Yorug‘likning sinishi va to‘la ichki qaytishi",
    en: "Refraction & total internal reflection",
    icon: "🔦",
    intro: "Lazer nuri ikki muhit chegarasida sinadi va qisman qaytadi.",
    objective: "Snellius qonunini tekshirish, kritik burchakni topish.",
    initial: "Lazer nuri yarim silindrsimon shisha blok markaziga yo‘naltiriladi.",
    model: "n₁·sin α = n₂·sin β; kritik burchak sin α_kr = n₂/n₁ (n₁ > n₂). Qaytish ulushi — Frenel formulalari (qutblanmagan nur).",
    params: [
      { id: "n1", label: "1-muhit (nur kelgan)", unit: "", min: 1, max: 2.5, step: 0.001, value: 1.0003, options: MEDIA },
      { id: "n2", label: "2-muhit", unit: "", min: 1, max: 2.5, step: 0.001, value: 1.5, options: MEDIA },
      { id: "i", label: "Tushish burchagi", unit: "°", min: 0, max: 89, step: 0.5, value: 40 },
    ],
    duration: 4,
    timeUnit: "s",
    refs: ["openstax-up3-1"],
    run(p) {
      const r = fresnel(p.n1, p.n2, p.i);
      const crit = p.n1 > p.n2 ? Math.asin(p.n2 / p.n1) / deg : null;
      return {
        charts: [
          { title: "Sinish burchagi", x: "Tushish burchagi, °", y: "Sinish burchagi, °", series: [{ label: "β(α)", color: C.a, points: Array.from({ length: 90 }, (_, i) => [i, fresnel(p.n1, p.n2, i).t ?? 90]) }], marker: [p.i, r.t ?? 90] },
          { title: "Qaytgan yorug‘lik ulushi", x: "Tushish burchagi, °", y: "R, %", yMax: 100, series: [{ label: "R(α)", color: C.c, points: Array.from({ length: 90 }, (_, i) => [i, fresnel(p.n1, p.n2, i).R * 100]) }], marker: [p.i, r.R * 100] },
        ],
        summary: [
          { label: "Sinish burchagi", value: r.t === null ? "to‘la ichki qaytish" : `${fmt(r.t, 2)}°` },
          { label: "Qaytgan ulush", value: `${fmt(r.R * 100, 1)} %` },
          { label: "O‘tgan ulush", value: `${fmt((1 - r.R) * 100, 1)} %` },
          { label: "Kritik burchak", value: crit !== null ? `${fmt(crit, 2)}°` : "yo‘q (n₁ ≤ n₂)" },
          { label: "Yorug‘lik tezligi 2-muhitda", value: `${fmt(299792 / p.n2, 0)} km/s` },
        ],
        observations: [r.t === null ? "Tushish burchagi kritikdan katta — nur to‘liq qaytadi (optik tola shu asosda ishlaydi)." : p.n2 > p.n1 ? "Optik zichroq muhitga o‘tishda nur normalga yaqinlashadi." : "Optik siyrakroq muhitga o‘tishda nur normaldan uzoqlashadi.", "Tushish burchagi ortgan sari qaytgan yorug‘lik ulushi oshadi."],
        conclusion: "Sinish muhitlarning sindirish ko‘rsatkichlari nisbati bilan aniqlanadi; to‘la ichki qaytish faqat zichroq muhitdan siyrakroq muhitga o‘tishda bo‘ladi.",
        viz: { t: r.t, R: r.R, i: p.i, n1: p.n1, n2: p.n2, duration: 4 },
      };
    },
  },
  {
    id: "lens",
    scene: "lens",
    title: "Yupqa linza: tasvir hosil qilish",
    en: "Thin lens imaging",
    icon: "🔍",
    intro: "Shamni yig‘uvchi yoki sochuvchi linza orqali ekranga tushiramiz.",
    objective: "Linza formulasini tekshirish, kattalashtirish va tasvir turini aniqlash.",
    initial: "Optik skameykada sham, linza va ekran joylashgan; ekran avtomatik ravishda aniq tasvir joyiga suriladi.",
    model: "1/F = 1/d + 1/f (Gauss formulasi, f > 0 — haqiqiy tasvir); kattalashtirish Γ = −f/d.",
    params: [
      { id: "F", label: "Fokus masofasi F", unit: "cm", min: -30, max: 30, step: 1, value: 10 },
      { id: "d", label: "Buyumgacha masofa d", unit: "cm", min: 2, max: 60, step: 0.5, value: 25 },
      { id: "h", label: "Sham balandligi", unit: "cm", min: 1, max: 8, step: 0.5, value: 4 },
    ],
    duration: 4,
    timeUnit: "s",
    refs: ["openstax-up3-2"],
    run(p) {
      const F = Math.abs(p.F) < 1 ? 1 : p.F;
      const r = thinLens(F, p.d, p.h);
      return {
        charts: [
          { title: "Tasvir masofasi", x: "d, cm", y: "f, cm", series: [{ label: "f(d)", color: C.a, points: Array.from({ length: 117 }, (_, i) => { const d = 2 + i * 0.5; const di = thinLens(F, d, 1).di; return [d, Math.max(-80, Math.min(80, di))]; }) }], marker: [p.d, Math.max(-80, Math.min(80, r.di))] },
        ],
        summary: [
          { label: "Linza", value: F > 0 ? "yig‘uvchi" : "sochuvchi" },
          { label: "Tasvir masofasi f", value: r.atFocus ? "∞ (buyum fokusda)" : `${fmt(r.di, 1)} cm` },
          { label: "Kattalashtirish Γ", value: fmt(r.m, 2) },
          { label: "Tasvir balandligi", value: `${fmt(Math.abs(r.hi), 1)} cm` },
          { label: "Tasvir turi", value: `${r.real ? "haqiqiy" : "mavhum"}, ${r.inverted ? "teskari" : "to‘g‘ri"}, ${Math.abs(r.m) > 1 ? "kattalashgan" : "kichraygan"}` },
          { label: "Optik kuch", value: `${fmt(100 / F, 1)} dptr` },
        ],
        observations: [r.real ? "Tasvir haqiqiy — uni ekranda ko‘rish mumkin." : "Tasvir mavhum — ekranda hosil bo‘lmaydi, linza orqali qarab ko‘rinadi (lupa).", F > 0 && p.d > 2 * F ? "d > 2F: tasvir kichraygan va teskari (fotoapparat)." : F > 0 && p.d > F ? "F < d < 2F: tasvir kattalashgan va teskari (proyektor)." : F > 0 ? "d < F: mavhum, to‘g‘ri, kattalashgan tasvir (lupa)." : "Sochuvchi linza har doim mavhum, to‘g‘ri, kichraygan tasvir beradi."],
        conclusion: "Yupqa linza formulasi tasvir joyi va kattaligini to‘liq aniqlaydi; ko‘z, fotoapparat va proyektor shu qonun asosida ishlaydi.",
        viz: { ...r, F, d: p.d, h: p.h, duration: 4 },
      };
    },
  },
  {
    id: "gas",
    scene: "gas",
    realtime: true,
    title: "Ideal gaz jarayonlari",
    en: "Ideal gas processes",
    icon: "🎈",
    intro: "Porshenli silindrdagi gaz izotermik, izobarik, izoxorik yoki adiabatik jarayonda o‘zgaradi.",
    objective: "P–V diagrammasini qurish va gaz bajargan ishni hisoblash.",
    initial: "Silindrda n mol ikki atomli gaz (havo) bor.",
    model: "PV = nRT; adiabata PV^γ = const, γ = 1,4; ish A = ∫P dV; ichki energiya ΔU = (5/2)nRΔT.",
    params: [
      { id: "kind", label: "Jarayon", unit: "", min: 0, max: 3, step: 1, value: 0, options: [{ value: 0, label: "Izotermik (T = const)" }, { value: 1, label: "Izobarik (P = const)" }, { value: 2, label: "Izoxorik (V = const)" }, { value: 3, label: "Adiabatik (Q = 0)" }] },
      { id: "n", label: "Gaz miqdori", unit: "mol", min: 0.01, max: 1, step: 0.01, value: 0.1 },
      { id: "T1", label: "Boshlang‘ich harorat", unit: "K", min: 200, max: 600, step: 5, value: 300 },
      { id: "V1", label: "Boshlang‘ich hajm", unit: "L", min: 0.5, max: 5, step: 0.1, value: 2 },
      { id: "ratio", label: "O‘zgarish (V₂/V₁ yoki P₂/P₁)", unit: "×", min: 0.3, max: 3, step: 0.05, value: 2 },
    ],
    duration: 6,
    timeUnit: "s",
    refs: ["openstax-up2-2"],
    run(p) {
      const r = gasProcess(p.kind, p.n, p.T1, p.V1, p.ratio);
      return {
        charts: [
          { title: "P–V diagramma", x: "V, L", y: "P, kPa", series: [{ label: ["Izoterma", "Izobara", "Izoxora", "Adiabata"][p.kind], color: C.d, points: r.path }], marker: r.path[r.path.length - 1] },
        ],
        summary: [
          { label: "P₁ → P₂", value: `${fmt(r.P1 / 1000, 1)} → ${fmt(r.P2 / 1000, 1)} kPa` },
          { label: "V₁ → V₂", value: `${fmt(r.V1 * 1000, 2)} → ${fmt(r.V2 * 1000, 2)} L` },
          { label: "T₁ → T₂", value: `${fmt(r.T1, 1)} → ${fmt(r.T2, 1)} K` },
          { label: "Gaz bajargan ish A", value: `${fmt(r.W, 1)} J` },
          { label: "Ichki energiya o‘zgarishi ΔU", value: `${fmt(r.dU, 1)} J` },
          { label: "Olingan issiqlik Q", value: p.kind === 3 ? "0 J" : `${fmt(r.Q, 1)} J` },
        ],
        observations: [["Izotermik jarayonda ΔU = 0: olingan barcha issiqlik ishga aylanadi.", "Izobarik kengayishda gaz ham isiydi, ham ish bajaradi.", "Izoxorik jarayonda hajm o‘zgarmaydi — ish nolga teng.", "Adiabatik kengayishda gaz o‘z ichki energiyasi hisobiga ish bajaradi va soviydi."][p.kind]],
        conclusion: "Termodinamikaning birinchi qonuni: Q = ΔU + A. P–V diagrammadagi egri chiziq ostidagi yuza gaz bajargan ishga teng.",
        viz: { path: r.path, T1: r.T1, T2: r.T2, V1: r.V1, V2: r.V2, kind: p.kind, duration: 6 },
      };
    },
  },
  {
    id: "waves",
    scene: "waves",
    realtime: true,
    title: "Tordagi turg‘un to‘lqinlar",
    en: "Standing waves on a string",
    icon: "🎸",
    intro: "Ikki uchi mahkamlangan tor faqat ma’lum chastotalarda (garmonikalarda) tebranadi.",
    objective: "Garmonika chastotasining tor uzunligi, taranglik va chiziqli zichlikka bog‘liqligi.",
    initial: "Tor tebratgich (generator) yordamida n-garmonikada tebratiladi.",
    model: "v = √(T/μ); fₙ = n·v/(2L); λₙ = 2L/n. Tugunlar soni n + 1, do‘ngliklar n.",
    params: [
      { id: "L", label: "Tor uzunligi", unit: "m", min: 0.3, max: 2, step: 0.05, value: 1 },
      { id: "T", label: "Taranglik kuchi", unit: "N", min: 5, max: 200, step: 1, value: 60 },
      { id: "mu", label: "Chiziqli zichlik", unit: "g/m", min: 0.5, max: 20, step: 0.1, value: 4 },
      { id: "n", label: "Garmonika", unit: "", min: 1, max: 6, step: 1, value: 3 },
    ],
    duration: 8,
    timeUnit: "s",
    refs: ["openstax-up1-16"],
    run(p) {
      const r = standingWave(p.L, p.T, p.mu, p.n);
      return {
        charts: [{ title: "Garmonikalar chastotasi", x: "Garmonika n", y: "f, Hz", series: [{ label: "fₙ = n·v/(2L)", color: C.a, points: r.harmonics }], marker: [p.n, r.f] }],
        summary: [
          { label: "To‘lqin tezligi", value: `${fmt(r.v, 1)} m/s` },
          { label: "Chastota fₙ", value: `${fmt(r.f, 1)} Hz` },
          { label: "To‘lqin uzunligi", value: `${fmt(r.lambda, 3)} m` },
          { label: "Tugunlar / do‘ngliklar", value: `${p.n + 1} / ${p.n}` },
        ],
        observations: [`Asosiy ton f₁ = ${fmt(r.harmonics[0][1], 1)} Hz; yuqori garmonikalar uning butun karrali.`, "Taranglik 4 marta oshsa, chastota 2 marta ortadi (gitarani sozlash shu)."],
        conclusion: "Turg‘un to‘lqin — qarama-qarshi yo‘nalishdagi ikki to‘lqinning interferensiyasi; tor faqat L = nλ/2 shartini qanoatlantiradigan to‘lqinlarni saqlaydi.",
        viz: { n: p.n, f: r.f, L: p.L, duration: 8 },
      };
    },
  },
  {
    id: "rolling",
    scene: "rolling",
    realtime: true,
    title: "Dumalash poygasi (fizika dvigateli)",
    en: "Rolling race on an incline",
    icon: "🛞",
    intro: "Shar, yaxlit silindr, ichi bo‘sh silindr va quti bir vaqtda qiya tekislikdan qo‘yib yuboriladi. 3D sahnadagi harakatni Rapier fizika dvigateli hisoblaydi: ishqalanish, aylanish va inersiya momenti haqiqiy.",
    objective: "Inersiya momenti (I = k·m·r²) dumalash tezlanishiga qanday ta’sir qilishini va qachon jism dumalash o‘rniga sirpanishini aniqlash.",
    initial: "Barcha jismlar tinch holatda, qiyalik tepasidan 1,4 m masofani bosib o‘tadi. Massa va radius natijaga ta’sir qilmaydi.",
    model: "Dumalash: a = g·sinα/(1 + k), k = I/(m r²): shar 2/5, silindr 1/2, halqa 1. Sirpanish: a = g(sinα − μ·cosα). Dumalash sharti: μ ≥ k/(1+k)·tgα. 3D: Rapier (qattiq jismlar dinamikasi, 120 Hz qadam).",
    params: [
      { id: "angle", label: "Qiyalik burchagi α", unit: "°", min: 5, max: 45, step: 1, value: 20 },
      { id: "mu", label: "Ishqalanish koeffitsiyenti μ", unit: "", min: 0.05, max: 1, step: 0.05, value: 0.5, hint: "Kichik μ da silindr va halqa sirpana boshlaydi" },
      { id: "g", label: "Sayyora", unit: "", min: 1, max: 25, step: 0.01, value: 9.81, options: G_PLANETS },
    ],
    duration: 3,
    timeUnit: "s",
    refs: ["openstax-up1-11", "rapier"],
    run(p) {
      const L = 1.4;
      const r = rollingRace(p.angle, p.mu, p.g, L);
      const finite = r.filter((x) => Number.isFinite(x.t));
      const T = Math.min(8, Math.max(1.5, ...finite.map((x) => x.t)) + 0.8);
      const curve = (acc: number) => Array.from({ length: 81 }, (_, i) => {
        const t = (T * i) / 80;
        return [t, Math.min(L, 0.5 * acc * t * t)] as [number, number];
      });
      const order = [...finite].sort((a, b) => a.t - b.t);
      return {
        charts: [
          { title: "Bosib o‘tilgan yo‘l (formula)", x: "Vaqt, s", y: "s, m", time: true, yMax: L, series: r.map((x) => ({ label: x.label, color: x.color, points: curve(x.acc) })) },
          {
            title: "Tezlanish va dumalash koeffitsiyenti",
            x: "k = I/(m r²)",
            y: "a, m/s²",
            series: [{ label: "g·sinα/(1+k)", color: C.g, points: Array.from({ length: 21 }, (_, i) => [i / 20, (p.g * Math.sin(p.angle * deg)) / (1 + i / 20)] as [number, number]) }],
          },
        ],
        summary: [
          ...r.map((x) => ({ label: x.label, value: Number.isFinite(x.t) ? `${fmt(x.t, 2)} s · ${fmt(x.acc, 2)} m/s² · ${x.id === "box" ? "sirpanadi" : x.rolls ? "dumalaydi" : "sirpanib dumalaydi"}` : "joyidan qo‘zg‘almaydi" })),
          { label: "G‘olib", value: order[0]?.label ?? "—" },
        ],
        observations: [
          order.length ? `Marraga kelish tartibi: ${order.map((x) => x.label.toLowerCase()).join(" → ")}.` : "Hech bir jism harakatlanmaydi: ishqalanish juda katta.",
          "Massa va radius qisqaradi: har qanday yaxlit shar har qanday halqadan tez dumalaydi.",
          r.some((x) => x.id !== "box" && !x.rolls) ? "μ kichik: ba’zi jismlar sirpanib ketdi — ular formuladagi dumalash tezlanishidan tezroq tushadi." : "μ yetarli: barcha dumaloq jismlar sirpanmasdan dumalaydi.",
          "3D sahna formulaga emas, fizika dvigateliga bo‘ysunadi — vaqtlarni grafik bilan solishtiring.",
        ],
        conclusion: "Dumalayotgan jismning potensial energiyasi ilgarilanma va aylanma kinetik energiyaga bo‘linadi; inersiya momenti qancha katta bo‘lsa (k katta), ilgarilanma harakatga shuncha kam energiya qoladi va jism sekinroq tushadi.",
        viz: { angle: p.angle, mu: p.mu, g: p.g, L, rollers: r, duration: T },
      };
    },
  },
  {
    id: "bounce",
    scene: "bounce",
    realtime: true,
    title: "Sakrovchi to‘plar (fizika dvigateli)",
    en: "Bouncing balls and restitution",
    icon: "🏀",
    intro: "Uchta to‘p bir balandlikdan tashlanadi. Har urilishda tezlikning bir qismi yo‘qoladi — bu tiklanish koeffitsiyenti e. 3D harakatni Rapier fizika dvigateli hisoblaydi.",
    objective: "Tiklanish koeffitsiyentini sakrash balandligi orqali o‘lchash: e = √(h₁/h₀).",
    initial: "To‘plar tinch holatda h₀ balandlikdan qo‘yib yuboriladi; havo qarshiligi hisobga olinmaydi.",
    model: "Urilishdan keyin v′ = e·v; hₙ = h₀·e²ⁿ; to‘xtash vaqti t∞ = t₁(1+e)/(1−e), t₁ = √(2h₀/g). 3D: Rapier (120 Hz).",
    params: [
      { id: "h0", label: "Tashlash balandligi h₀", unit: "m", min: 0.3, max: 1.5, step: 0.05, value: 1 },
      { id: "e1", label: "1-to‘p (rezina) e", unit: "", min: 0.1, max: 0.95, step: 0.05, value: 0.85 },
      { id: "e2", label: "2-to‘p (tennis) e", unit: "", min: 0.1, max: 0.95, step: 0.05, value: 0.6 },
      { id: "e3", label: "3-to‘p (yog‘och) e", unit: "", min: 0.1, max: 0.95, step: 0.05, value: 0.35 },
      { id: "g", label: "Sayyora", unit: "", min: 1, max: 25, step: 0.01, value: 9.81, options: G_PLANETS },
    ],
    duration: 5,
    timeUnit: "s",
    refs: ["openstax-up1-9", "rapier"],
    run(p) {
      const T = 5;
      const balls = [
        { label: "Rezina", e: p.e1, color: C.a },
        { label: "Tennis", e: p.e2, color: C.b },
        { label: "Yog‘och", e: p.e3, color: C.e },
      ].map((b) => ({ ...b, r: bounceSeries(p.h0, b.e, p.g, T) }));
      return {
        charts: [
          { title: "Balandlik (formula)", x: "Vaqt, s", y: "h, m", time: true, yMax: p.h0 * 1.05, series: balls.map((b) => ({ label: b.label, color: b.color, points: b.r.pts.filter((_, i) => i % 2 === 0) })) },
          { title: "Sakrash balandligi va urilishlar soni", x: "Urilish n", y: "hₙ, m", series: balls.map((b) => ({ label: b.label, color: b.color, points: Array.from({ length: 7 }, (_, n) => [n, p.h0 * b.e ** (2 * n)] as [number, number]) })) },
        ],
        summary: balls.map((b) => ({ label: `${b.label} (e = ${fmt(b.e, 2)})`, value: `h₁ = ${fmt(b.r.peaks[0], 2)} m · to‘xtaydi ≈ ${fmt(b.r.tRest, 2)} s` })),
        observations: [
          `Birinchi urilishgacha ${fmt(balls[0].r.t1, 2)} s; urilish tezligi ${fmt(balls[0].r.v0, 2)} m/s — hamma to‘p uchun bir xil.`,
          "e kichik bo‘lsa, to‘p kamroq sakraydi va tezroq to‘xtaydi: kinetik energiyaning (1 − e²) qismi har urilishda issiqlik va tovushga aylanadi.",
          "Sahnadagi to‘pga bosing — dvigatel hisoblagan haqiqiy balandlik va tezlik yorliqda ko‘rinadi.",
        ],
        conclusion: "Tiklanish koeffitsiyenti urilishdan keyingi va oldingi tezliklar nisbati; uni sakrash balandligidan topish mumkin: e = √(h₁/h₀).",
        viz: { h0: p.h0, g: p.g, balls: balls.map((b) => ({ label: b.label, e: b.e, color: b.color })), duration: T },
      };
    },
  },
];

export const PHYS_BY_ID = Object.fromEntries(PHYS_EXPERIMENTS.map((e) => [e.id, e]));
export type { Chart, ExpResult };
