/*
 * Biology experiment library. Every experiment is a scientifically grounded SIMPLIFIED model
 * (van 't Hoff osmotic pressure, Fick/Stokes–Einstein diffusion, Blackman limiting factors,
 * Michaelis–Menten kinetics with temperature/pH factors, Hardy–Weinberg selection, Meselson–Stahl).
 * Outputs are model calculations for learning, not measurements.
 */

import { cleanSequence, complement, gcContent, hydrogenBonds, lengthNm, meltingTemp, meselsonStahl, turns } from "./dna";

export interface ParamDef {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  hint?: string;
  options?: { value: number; label: string }[];
}

export interface Series {
  label: string;
  color: string;
  points: [number, number][];
  dashed?: boolean;
}

export interface Chart {
  title: string;
  x: string;
  y: string;
  series: Series[];
  /** current-parameter marker on a dependency curve */
  marker?: [number, number];
  /** true when x is the simulation time axis (shows the playhead) */
  time?: boolean;
  yMax?: number;
}

export interface ExpResult {
  charts: Chart[];
  summary: { label: string; value: string }[];
  observations: string[];
  conclusion: string;
  /** state for the visualisation (experiment specific) */
  viz: Record<string, unknown>;
}

export interface Experiment {
  id: string;
  title: string;
  en: string;
  icon: string;
  intro: string;
  objective: string;
  initial: string;
  model: string;
  params: ParamDef[];
  text?: { id: string; label: string; value: string };
  /** simulated duration (x axis of the time chart) and its unit */
  duration: number;
  timeUnit: string;
  run: (p: Record<string, number>, text?: string) => ExpResult;
  refs: string[];
}

const C = { a: "#2563eb", b: "#16a34a", c: "#dc2626", d: "#9333ea", e: "#ea580c" };

const range = (n: number, f: (i: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i));
const fmt = (x: number, d = 1) => x.toFixed(d).replace(".", ",");

/** Temperature factor: Q10 rise up to the optimum, then thermal denaturation. */
export function tempFactor(T: number, opt: number, max: number, q10 = 2) {
  if (T <= opt) return Math.pow(q10, (T - opt) / 10);
  if (T >= max) return 0;
  return 1 - Math.pow((T - opt) / (max - opt), 2);
}
export const phFactor = (pH: number, opt: number, width: number) => Math.exp(-Math.pow((pH - opt) / width, 2));
export const mm = (S: number, Km: number) => S / (Km + S);

/* ---------------- 1. Osmosis ---------------- */
/** NaCl % (w/v) → osmolarity (Osm/L), osmotic coefficient ≈ 0.93. */
export const naclOsm = (pct: number) => ((pct * 10) / 58.44) * 2 * 0.93;

export function osmosisSim(outsidePct: number, permeability: number, plant: boolean) {
  const inside0 = naclOsm(0.9); // isotonic intracellular osmolarity
  const out = Math.max(0.001, naclOsm(outsidePct));
  const Vb = 0.4; // osmotically inactive fraction
  const wallMax = 1.05;
  const lysis = 1.65;
  let V = 1;
  let lysedAt: number | null = null;
  const pts: [number, number][] = [[0, 1]];
  const dt = 0.25;
  for (let t = dt; t <= 120 + 1e-9; t += dt) {
    const inside = (inside0 * (1 - Vb)) / (V - Vb);
    let dV = 0.08 * permeability * (inside - out);
    if (plant && V >= wallMax && dV > 0) dV = 0; // wall pressure balances further uptake (turgor)
    V = Math.max(Vb + 0.05, V + dV * dt);
    if (plant) V = Math.min(V, wallMax);
    if (!plant && V >= lysis && lysedAt === null) lysedAt = t;
    if (Math.abs(t - Math.round(t)) < 1e-9) pts.push([t, lysedAt !== null ? lysis : V]);
  }
  const eq = Vb + ((1 - Vb) * inside0) / out;
  return { pts, final: pts[pts.length - 1][1], eq: plant ? Math.min(eq, wallMax) : eq, lysedAt, inside0, out };
}

/* ---------------- 2. Diffusion (Stokes–Einstein) ---------------- */
/** Water viscosity (Pa·s), Vogel equation. */
export const waterViscosity = (Tc: number) => 2.414e-5 * Math.pow(10, 247.8 / (Tc + 273.15 - 140));
/** Diffusion coefficient (m²/s) relative to glucose (180 Da, 6.7e-10 m²/s at 25 °C). */
export function diffusionCoef(massDa: number, Tc: number) {
  const ref = 6.7e-10 * Math.cbrt(180 / massDa);
  return (ref * ((Tc + 273.15) / 298.15) * waterViscosity(25)) / waterViscosity(Tc);
}

/* ---------------- 5/6. Cell division ---------------- */
export const MITOSIS_STAGES = [
  { id: "g1", uz: "Interfaza: G1 (o‘sish)", t0: 0, t1: 0.18 },
  { id: "s", uz: "Interfaza: S (DNK replikatsiyasi)", t0: 0.18, t1: 0.36 },
  { id: "g2", uz: "Interfaza: G2 (tayyorgarlik)", t0: 0.36, t1: 0.48 },
  { id: "prophase", uz: "Profaza", t0: 0.48, t1: 0.6 },
  { id: "metaphase", uz: "Metafaza", t0: 0.6, t1: 0.7 },
  { id: "anaphase", uz: "Anafaza", t0: 0.7, t1: 0.8 },
  { id: "telophase", uz: "Telofaza", t0: 0.8, t1: 0.9 },
  { id: "cytokinesis", uz: "Sitokinez", t0: 0.9, t1: 1 },
];
export const MEIOSIS_STAGES = [
  { id: "s", uz: "Interfaza (S: DNK replikatsiyasi)", t0: 0, t1: 0.12 },
  { id: "prophase1", uz: "Profaza I (konyugatsiya, krossingover)", t0: 0.12, t1: 0.26 },
  { id: "metaphase1", uz: "Metafaza I", t0: 0.26, t1: 0.34 },
  { id: "anaphase1", uz: "Anafaza I (gomologlar ajraladi)", t0: 0.34, t1: 0.42 },
  { id: "telophase1", uz: "Telofaza I va sitokinez", t0: 0.42, t1: 0.52 },
  { id: "prophase2", uz: "Profaza II", t0: 0.52, t1: 0.6 },
  { id: "metaphase2", uz: "Metafaza II", t0: 0.6, t1: 0.7 },
  { id: "anaphase2", uz: "Anafaza II (xromatidalar ajraladi)", t0: 0.7, t1: 0.8 },
  { id: "telophase2", uz: "Telofaza II va sitokinez", t0: 0.8, t1: 1 },
];
export const stageAt = <T extends { t0: number; t1: number }>(stages: T[], p: number) => stages.find((s) => p >= s.t0 && p < s.t1) ?? stages[stages.length - 1];

/** DNA content (in C) of one cell along the mitotic cycle. */
export function mitosisDNA(p: number) {
  if (p < 0.18) return 2;
  if (p < 0.36) return 2 + (2 * (p - 0.18)) / 0.18;
  if (p < 0.9) return 4;
  return 2;
}
export function meiosisDNA(p: number) {
  if (p < 0.12) return 2 + (2 * p) / 0.12;
  if (p < 0.47) return 4;
  if (p < 0.85) return 2;
  return 1;
}

/* ---------------- 9. Natural selection ---------------- */
export function selection(p0: number, s: number, gens: number) {
  // p = frequency of the dominant dark allele; s > 0 selects against light (recessive) moths
  const wDark = s < 0 ? 1 + s : 1;
  const wLight = s > 0 ? 1 - s : 1;
  const out: { p: number; dark: number }[] = [];
  let p = p0;
  for (let g = 0; g <= gens; g++) {
    const q = 1 - p;
    out.push({ p, dark: p * p + 2 * p * q });
    const W = (p * p + 2 * p * q) * wDark + q * q * wLight;
    p = (p * wDark) / W;
  }
  return out;
}

/* ---------------- library ---------------- */

export const EXPERIMENTS: Experiment[] = [
  {
    id: "osmosis",
    title: "Osmos",
    en: "Osmosis",
    icon: "💧",
    intro: "Suv yarim o‘tkazuvchan membrana orqali erigan moddalar konsentratsiyasi past tomondan yuqori tomonga o‘tadi.",
    objective: "Hujayra hajmi tashqi eritma konsentratsiyasiga qanday bog‘liqligini aniqlash.",
    initial: "Hujayra ichidagi osmolyarlik 0,9 % NaCl eritmasiga teng (izotonik). Hujayra tashqi eritmaga solinadi.",
    model: "Boyl–Vant-Goff munosabati: π = iCRT; suv oqimi (π_ichki − π_tashqi) ga proporsional; hajmning ≈ 40 % osmotik faol emas.",
    params: [
      { id: "outside", label: "Tashqi NaCl konsentratsiyasi", unit: "%", min: 0, max: 3, step: 0.05, value: 0.3, hint: "0,9 % — izotonik" },
      { id: "perm", label: "Membrananing suv o‘tkazuvchanligi", unit: "×", min: 0.2, max: 3, step: 0.1, value: 1 },
      { id: "plant", label: "Hujayra turi", unit: "", min: 0, max: 1, step: 1, value: 0, options: [{ value: 0, label: "Hayvon (eritrotsit)" }, { value: 1, label: "O‘simlik" }] },
    ],
    duration: 120,
    timeUnit: "s",
    refs: ["openstax-bio-5"],
    run(p) {
      const plant = p.plant === 1;
      const r = osmosisSim(p.outside, p.perm, plant);
      const tonic = Math.abs(p.outside - 0.9) < 0.05 ? "izotonik" : p.outside < 0.9 ? "gipotonik" : "gipertonik";
      const obs: string[] = [];
      if (tonic === "izotonik") obs.push("Suvning ikki tomonga o‘tishi teng — hujayra hajmi deyarli o‘zgarmaydi.");
      if (tonic === "gipotonik") {
        obs.push("Suv hujayraga kiradi — hujayra shishadi.");
        if (!plant && r.lysedAt !== null) obs.push(`≈ ${Math.round(r.lysedAt)} s da hajm kritik chegaradan oshdi — hujayra yoriladi (gemoliz).`);
        if (plant) obs.push("Hujayra devori kengayishni cheklaydi — hujayra taranglashadi (turgor), yorilmaydi.");
      }
      if (tonic === "gipertonik") obs.push(plant ? "Suv chiqadi — protoplast devordan ajraladi (plazmoliz)." : "Suv chiqadi — hujayra burishadi (krenatsiya).");
      return {
        charts: [
          {
            title: "Hujayraning nisbiy hajmi",
            x: "Vaqt, s",
            y: "V / V₀",
            time: true,
            series: [
              { label: "Hajm", color: C.a, points: r.pts },
              { label: "Boshlang‘ich hajm", color: "#94a3b8", points: [[0, 1], [120, 1]], dashed: true },
            ],
          },
        ],
        summary: [
          { label: "Eritma", value: tonic },
          { label: "Tashqi osmolyarlik", value: `${fmt(r.out, 3)} Osm/L` },
          { label: "Ichki osmolyarlik (boshida)", value: `${fmt(r.inside0, 3)} Osm/L` },
          { label: "Yakuniy hajm", value: !plant && r.lysedAt !== null ? "yorildi" : `${fmt(r.final, 2)} × V₀` },
        ],
        observations: obs,
        conclusion: "Suv har doim osmotik bosim (erigan zarrachalar konsentratsiyasi) yuqori tomonga harakatlanadi. Shuning uchun tibbiyotda vena ichiga izotonik (0,9 %) eritma yuboriladi.",
        viz: { pts: r.pts, plant, lysedAt: r.lysedAt, tonic },
      };
    },
  },
  {
    id: "diffusion",
    title: "Diffuziya",
    en: "Diffusion",
    icon: "🌫",
    intro: "Molekulalar tartibsiz issiqlik harakati tufayli yuqori konsentratsiyali joydan pastiga tarqaladi.",
    objective: "Diffuziya tezligiga harorat va molekula kattaligi ta’sirini o‘rganish.",
    initial: "Suv to‘ldirilgan idish markaziga bir tomchi bo‘yoq tomiziladi.",
    model: "Stoks–Eynshteyn: D ∝ T / (η·r), r ∝ M^(1/3); o‘rtacha siljish masofasi x ≈ √(2Dt). Glyukoza uchun D(25 °C) ≈ 6,7·10⁻¹⁰ m²/s.",
    params: [
      { id: "temp", label: "Harorat", unit: "°C", min: 5, max: 80, step: 1, value: 25 },
      { id: "mass", label: "Molekula massasi", unit: "Da", min: 18, max: 70000, step: 1, value: 180, options: [{ value: 18, label: "Suv (18)" }, { value: 180, label: "Glyukoza (180)" }, { value: 342, label: "Saxaroza (342)" }, { value: 17000, label: "Mioglobin (17 000)" }, { value: 66500, label: "Albumin (66 500)" }] },
    ],
    duration: 3600,
    timeUnit: "s",
    refs: ["openstax-bio-5"],
    run(p) {
      const D = diffusionCoef(p.mass, p.temp);
      const dist = (t: number) => Math.sqrt(2 * D * t) * 1000; // mm
      const T = [5, 15, 25, 37, 50, 65, 80];
      return {
        charts: [
          { title: "O‘rtacha tarqalish masofasi", x: "Vaqt, s", y: "√(2Dt), mm", time: true, series: [{ label: `D = ${D.toExponential(2)} m²/s`, color: C.a, points: range(60, (i) => [i * 60, dist(i * 60)]) }] },
          { title: "D ning haroratga bog‘liqligi (shu molekula)", x: "Harorat, °C", y: "D, 10⁻¹⁰ m²/s", series: [{ label: "D(T)", color: C.e, points: T.map((t) => [t, diffusionCoef(p.mass, t) * 1e10]) }], marker: [p.temp, D * 1e10] },
        ],
        summary: [
          { label: "Diffuziya koeffitsiyenti", value: `${D.toExponential(2)} m²/s` },
          { label: "1 daqiqada", value: `≈ ${fmt(dist(60), 2)} mm` },
          { label: "1 soatda", value: `≈ ${fmt(dist(3600), 2)} mm` },
        ],
        observations: [
          `Bir soatda molekulalar o‘rtacha ≈ ${fmt(dist(3600), 1)} mm ga tarqaladi.`,
          "Masofa vaqtga emas, vaqtning kvadrat ildiziga proporsional: 4 marta uzoqroq kutish masofani faqat 2 marta oshiradi.",
          p.mass > 1000 ? "Yirik oqsil molekulalari kichik molekulalarga qaraganda ancha sekin tarqaladi." : "Kichik molekulalar tez tarqaladi.",
        ],
        conclusion: "Harorat oshsa diffuziya tezlashadi, molekula kattalashsa sekinlashadi. Diffuziya faqat qisqa masofalarda (hujayra ichida) samarali — shuning uchun katta organizmlarga qon aylanish tizimi kerak.",
        viz: { D, dist3600: dist(3600) },
      };
    },
  },
  {
    id: "photosynthesis",
    title: "Fotosintez",
    en: "Photosynthesis",
    icon: "🌿",
    intro: "Suv o‘simligi (elodeya) yorug‘likda kislorod ajratadi; pufakchalar soni fotosintez tezligini ko‘rsatadi.",
    objective: "Yorug‘lik intensivligi, CO₂ miqdori va haroratning fotosintez tezligiga ta’sirini aniqlash (cheklovchi omillar).",
    initial: "Elodeya novdasi NaHCO₃ (CO₂ manbai) eritmasi solingan probirkada, lampa ostida.",
    model: "Blekman cheklovchi omillar tamoyili: tezlik = Pmax·f(T)·min(L/(L+K_L), C/(C+K_C)); harorat optimumi ≈ 30 °C, 45 °C dan yuqorida fermentlar denaturatsiyalanadi.",
    params: [
      { id: "light", label: "Yorug‘lik intensivligi", unit: "µmol foton/(m²·s)", min: 0, max: 1500, step: 10, value: 400 },
      { id: "co2", label: "CO₂ (NaHCO₃) miqdori", unit: "%", min: 0, max: 100, step: 1, value: 50 },
      { id: "temp", label: "Harorat", unit: "°C", min: 0, max: 50, step: 1, value: 25 },
    ],
    duration: 10,
    timeUnit: "min",
    refs: ["openstax-bio-8"],
    run(p) {
      const KL = 300;
      const KC = 25;
      const rate = (L: number, Cc: number, T: number) => 40 * tempFactor(T, 30, 45) * Math.min(L / (L + KL), Cc / (Cc + KC));
      const r = rate(p.light, p.co2, p.temp);
      const lightTerm = p.light / (p.light + KL);
      const co2Term = p.co2 / (p.co2 + KC);
      const limiting = tempFactor(p.temp, 30, 45) < 0.35 ? "harorat" : lightTerm < co2Term ? "yorug‘lik" : "CO₂";
      return {
        charts: [
          { title: "Ajralgan O₂ pufakchalari (jami)", x: "Vaqt, min", y: "Pufakchalar", time: true, series: [{ label: "Pufakchalar", color: C.b, points: range(20, (i) => [i * 0.5, r * i * 0.5]) }] },
          {
            title: "Yorug‘lik egri chizig‘i",
            x: "Yorug‘lik, µmol/(m²·s)",
            y: "Pufakcha/min",
            series: [
              { label: "Hozirgi CO₂ va haroratda", color: C.b, points: range(30, (i) => [i * 50, rate(i * 50, p.co2, p.temp)]) },
              { label: "CO₂ 100 % da", color: C.a, points: range(30, (i) => [i * 50, rate(i * 50, 100, p.temp)]), dashed: true },
            ],
            marker: [p.light, r],
          },
        ],
        summary: [
          { label: "Fotosintez tezligi (model)", value: `${fmt(r)} pufakcha/min` },
          { label: "Cheklovchi omil", value: limiting },
        ],
        observations: [
          r < 0.5 ? "Pufakchalar deyarli ajralmayapti." : `Daqiqasiga ≈ ${Math.round(r)} ta pufakcha ajralmoqda.`,
          `Hozir tezlikni asosan ${limiting} cheklayapti: shu omilni oshirsangiz tezlik ortadi, boshqasini oshirish deyarli ta’sir qilmaydi.`,
          p.temp > 40 ? "Yuqori haroratda fermentlar (masalan, rubisko) shikastlanib tezlik keskin kamayadi." : "",
        ].filter(Boolean),
        conclusion: "6CO₂ + 6H₂O → (yorug‘lik, xlorofill) → C₆H₁₂O₆ + 6O₂. Fotosintez tezligini eng kam darajadagi (cheklovchi) omil belgilaydi.",
        viz: { rate: r },
      };
    },
  },
  {
    id: "respiration",
    title: "Hujayraviy nafas olish (achitqi)",
    en: "Cellular respiration",
    icon: "🫧",
    intro: "Achitqi zamburug‘lari glyukozani parchalab energiya oladi va CO₂ ajratadi; CO₂ kolba ustidagi sharni shishiradi.",
    objective: "Harorat va glyukoza konsentratsiyasining nafas olish (bijg‘ish) tezligiga ta’sirini o‘lchash.",
    initial: "Kolbada achitqi va glyukoza eritmasi (100 mL); og‘ziga shar kiydirilgan.",
    model: "Mikaelis–Menten kinetikasi: v = Vmax·[achitqi]·S/(Km+S)·f(T), optimum ≈ 35 °C, 55 °C dan yuqorida achitqi nobud bo‘ladi; glyukoza sarflanadi.",
    params: [
      { id: "temp", label: "Harorat", unit: "°C", min: 0, max: 65, step: 1, value: 30 },
      { id: "glucose", label: "Glyukoza", unit: "%", min: 0, max: 10, step: 0.5, value: 5 },
      { id: "yeast", label: "Achitqi", unit: "g", min: 0.5, max: 5, step: 0.5, value: 2 },
    ],
    duration: 30,
    timeUnit: "min",
    refs: ["openstax-bio-7"],
    run(p) {
      // glucose in g (100 mL); 1 g glucose → 2·22.4/180 L CO2 ≈ 249 mL CO2 (ideal gas, 0 °C) — anaerobic yield
      let S = p.glucose; // g per 100 mL
      let co2 = 0;
      const pts: [number, number][] = [[0, 0]];
      const f = tempFactor(p.temp, 35, 55);
      for (let t = 1; t <= 30; t++) {
        const v = Math.min(S, 0.05 * p.yeast * f * mm(S, 1)); // g glucose per min
        S -= v;
        co2 += v * 249;
        pts.push([t, co2]);
      }
      return {
        charts: [
          { title: "Ajralgan CO₂ hajmi", x: "Vaqt, min", y: "CO₂, mL", time: true, series: [{ label: "CO₂", color: C.e, points: pts }] },
          { title: "Tezlikning haroratga bog‘liqligi", x: "Harorat, °C", y: "Nisbiy tezlik", series: [{ label: "f(T)", color: C.c, points: range(65, (i) => [i, tempFactor(i, 35, 55)]) }], marker: [p.temp, f] },
        ],
        summary: [
          { label: "30 daqiqada CO₂", value: `≈ ${Math.round(co2)} mL` },
          { label: "Qolgan glyukoza", value: `${fmt(S, 2)} g` },
        ],
        observations: [
          co2 < 5 ? "Shar deyarli shishmadi — nafas olish juda sekin yoki to‘xtagan." : `Shar asta-sekin shishdi: ≈ ${Math.round(co2)} mL CO₂ ajraldi.`,
          p.temp > 50 ? "Yuqori harorat achitqi fermentlarini buzadi." : p.temp < 10 ? "Past haroratda fermentlar sekin ishlaydi." : "",
          S < 0.05 && p.glucose > 0 ? "Glyukoza tugadi — CO₂ ajralishi to‘xtadi." : "",
        ].filter(Boolean),
        conclusion: "Kislorodsiz sharoitda: C₆H₁₂O₆ → 2C₂H₅OH + 2CO₂ (spirtli bijg‘ish). Kislorod bo‘lsa: C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O, bunda ancha ko‘p ATF hosil bo‘ladi.",
        viz: { co2Max: co2, pts },
      };
    },
  },
  {
    id: "mitosis",
    title: "Mitoz",
    en: "Mitosis",
    icon: "🔬",
    intro: "Mitoz — somatik hujayra bo‘linishi: bitta hujayradan genetik jihatdan bir xil ikkita hujayra hosil bo‘ladi.",
    objective: "Mitoz bosqichlarini va har bosqichda xromosomalar hamda DNK miqdori qanday o‘zgarishini kuzatish.",
    initial: "Diploid (2n) hujayra interfazada.",
    model: "Bosqichlar ketma-ketligi va DNK miqdori (C birliklarida) darslik sxemasi bo‘yicha; vaqt nisbatlari ko‘rgazmali (haqiqiy sikl ≈ 24 soat, mitoz ≈ 1 soat).",
    params: [{ id: "n2", label: "Xromosomalar soni (2n)", unit: "", min: 2, max: 8, step: 2, value: 4 }],
    duration: 1,
    timeUnit: "sikl",
    refs: ["openstax-bio-10"],
    run(p) {
      return {
        charts: [{ title: "Bitta hujayradagi DNK miqdori", x: "Hujayra sikli (ulush)", y: "DNK, C", time: true, yMax: 4.5, series: [{ label: "DNK", color: C.d, points: range(100, (i) => [i / 100, mitosisDNA(i / 100)]) }] }],
        summary: [
          { label: "Ona hujayra", value: `2n = ${p.n2}` },
          { label: "Qiz hujayralar", value: `2 ta, har birida 2n = ${p.n2}` },
        ],
        observations: ["S davrida DNK ikki hissa ortadi (2C → 4C), xromosomalar ikki xromatidali bo‘ladi.", "Metafazada xromosomalar ekvator tekisligida tiziladi.", "Anafazada opa-singil xromatidalar qutblarga tortiladi.", "Natijada ona hujayraga o‘xshash ikkita diploid hujayra hosil bo‘ladi."],
        conclusion: "Mitoz o‘sish, to‘qimalar yangilanishi va jinssiz ko‘payishni ta’minlaydi; xromosomalar soni o‘zgarmaydi.",
        viz: { n2: p.n2 },
      };
    },
  },
  {
    id: "meiosis",
    title: "Meyoz",
    en: "Meiosis",
    icon: "🧬",
    intro: "Meyoz — jinsiy hujayralar hosil bo‘ladigan bo‘linish: ikki ketma-ket bo‘linish natijasida to‘rtta gaploid hujayra hosil bo‘ladi.",
    objective: "Xromosomalar sonining kamayishi va krossingover genetik xilma-xillikka qanday hissa qo‘shishini ko‘rish.",
    initial: "Diploid (2n) hujayra; gomologik xromosomalar juftlari otadan (ko‘k) va onadan (qizil) olingan.",
    model: "Darslik sxemasi; mustaqil taqsimlanish bo‘yicha gametalar kombinatsiyalari soni 2ⁿ.",
    params: [
      { id: "n2", label: "Xromosomalar soni (2n)", unit: "", min: 2, max: 8, step: 2, value: 4 },
      { id: "cross", label: "Krossingover", unit: "", min: 0, max: 1, step: 1, value: 1, options: [{ value: 1, label: "Bor" }, { value: 0, label: "Yo‘q" }] },
    ],
    duration: 1,
    timeUnit: "jarayon",
    refs: ["openstax-bio-11"],
    run(p) {
      const n = p.n2 / 2;
      return {
        charts: [{ title: "Bitta hujayradagi DNK miqdori", x: "Jarayon (ulush)", y: "DNK, C", time: true, yMax: 4.5, series: [{ label: "DNK", color: C.d, points: range(100, (i) => [i / 100, meiosisDNA(i / 100)]) }] }],
        summary: [
          { label: "Ona hujayra", value: `2n = ${p.n2}` },
          { label: "Natija", value: `4 ta gaploid hujayra (n = ${n})` },
          { label: "Mustaqil taqsimlanish kombinatsiyalari", value: `2^${n} = ${2 ** n}${p.cross ? " (krossingover bilan yana ko‘proq)" : ""}` },
        ],
        observations: ["Profaza I da gomologik xromosomalar juftlashadi (konyugatsiya).", p.cross ? "Krossingover: gomologlar o‘rtasida bo‘laklar almashinadi — xromosomalar aralash rangli bo‘ladi." : "Krossingover o‘chirilgan — xromatidalar ota-ona rangini to‘liq saqlaydi.", "Meyoz I da gomologlar, meyoz II da xromatidalar ajraladi.", "Natijada xromosomalar soni ikki marta kamaygan 4 ta hujayra hosil bo‘ladi."],
        conclusion: "Meyoz urug‘lanishdan keyin xromosomalar sonining doimiyligini saqlaydi va krossingover hamda mustaqil taqsimlanish tufayli nasllar xilma-xilligini oshiradi.",
        viz: { n2: p.n2, cross: p.cross === 1 },
      };
    },
  },
  {
    id: "dna-structure",
    title: "DNK tuzilishi",
    en: "DNA structure",
    icon: "🧬",
    intro: "DNK — ikki zanjirli spiral: azotli asoslar komplementar juftlashadi (A–T, G–C).",
    objective: "Ketma-ketlik bo‘yicha komplementar zanjirni tuzish va DNK xossalarini hisoblash.",
    initial: "O‘zingizning DNK ketma-ketligingizni kiriting (A, T, G, C).",
    model: "B-shakl DNK: har bir juft 0,34 nm, bir o‘ram ≈ 10,5 juft; A–T orasida 2 ta, G–C orasida 3 ta vodorod bog‘. Tm — taxminiy formula.",
    params: [],
    text: { id: "seq", label: "DNK ketma-ketligi (5′→3′)", value: "ATGCGTACGTTAGCCATGCA" },
    duration: 1,
    timeUnit: "",
    refs: ["openstax-bio-14"],
    run(_p, text = "") {
      const { seq, bad } = cleanSequence(text);
      const gc = gcContent(seq);
      const counts = { A: 0, T: 0, G: 0, C: 0 };
      for (const b of seq + complement(seq)) counts[b as keyof typeof counts]++;
      return {
        charts: [],
        summary: [
          { label: "Uzunlik", value: `${seq.length} juft asos ≈ ${fmt(lengthNm(seq), 2)} nm` },
          { label: "Spiral o‘ramlari", value: fmt(turns(seq), 2) },
          { label: "GC ulushi", value: `${fmt(gc * 100)} %` },
          { label: "Vodorod bog‘lari", value: String(hydrogenBonds(seq)) },
          { label: "Erish harorati (taxminiy)", value: seq.length ? `≈ ${fmt(meltingTemp(seq))} °C` : "—" },
          { label: "Chargaff qoidasi (ikki zanjir)", value: `A=${counts.A}, T=${counts.T}, G=${counts.G}, C=${counts.C}` },
        ],
        observations: [
          bad.length ? `E’tiborga olinmagan belgilar: ${bad.join(", ")} (DNKda faqat A, T, G, C bo‘ladi).` : "",
          "Ikki zanjirli DNKda A soni T ga, G soni C ga teng (Chargaff qoidasi).",
          gc > 0.6 ? "GC ulushi yuqori — zanjirlar mustahkamroq bog‘langan (3 ta vodorod bog‘)." : "",
        ].filter(Boolean),
        conclusion: "Komplementarlik tamoyili DNKning aniq nusxalanishi va genetik axborotning saqlanishi asosidir.",
        viz: { seq, comp: complement(seq) },
      };
    },
  },
  {
    id: "dna-replication",
    title: "DNK replikatsiyasi",
    en: "DNA replication",
    icon: "🧪",
    intro: "Replikatsiyada DNK zanjirlari ajraladi va har biri yangi zanjir uchun qolip bo‘ladi.",
    objective: "Meselson–Stal tajribasi modelida replikatsiya yarim konservativ ekanini ko‘rsatish.",
    initial: "Bakteriyalar og‘ir azot (¹⁵N) muhitida o‘stirilgan, so‘ng yengil azot (¹⁴N) muhitiga o‘tkaziladi.",
    model: "n avloddan keyin yarim konservativ modelda: gibrid DNK ulushi 2/2ⁿ, yengil — 1 − 2/2ⁿ. Konservativ model bilan taqqoslanadi.",
    params: [{ id: "gen", label: "Avlodlar soni", unit: "", min: 0, max: 5, step: 1, value: 2 }],
    duration: 1,
    timeUnit: "",
    refs: ["openstax-bio-14"],
    run(p) {
      const g = p.gen;
      const semi = meselsonStahl(g, "semiconservative");
      const cons = meselsonStahl(g, "conservative");
      const pct = (x: number) => `${fmt(x * 100, 1)} %`;
      return {
        charts: [
          {
            title: "Gibrid (¹⁵N/¹⁴N) DNK ulushi",
            x: "Avlod",
            y: "Ulush, %",
            yMax: 100,
            series: [
              { label: "Yarim konservativ (haqiqiy)", color: C.d, points: range(5, (i) => [i, meselsonStahl(i, "semiconservative").hybrid * 100]) },
              { label: "Konservativ (rad etilgan)", color: "#94a3b8", points: range(5, (i) => [i, 0]), dashed: true },
            ],
            marker: [g, semi.hybrid * 100],
          },
        ],
        summary: [
          { label: "Og‘ir ¹⁵N/¹⁵N", value: pct(semi.heavy) },
          { label: "Gibrid ¹⁵N/¹⁴N", value: pct(semi.hybrid) },
          { label: "Yengil ¹⁴N/¹⁴N", value: pct(semi.light) },
        ],
        observations: [
          g === 1 ? "1-avlodda faqat bitta oraliq (gibrid) chiziq bor — konservativ model bunda og‘ir va yengil chiziqlarni bashorat qilgan bo‘lardi." : "",
          g >= 2 ? "Gibrid chiziq saqlanadi, yengil chiziq kuchayib boradi." : "",
          g === 0 ? "Boshlanishda barcha DNK og‘ir." : "",
          `Konservativ model bo‘lganda: og‘ir ${pct(cons.heavy)}, yengil ${pct(cons.light)} bo‘lardi.`,
        ].filter(Boolean),
        conclusion: "Meselson va Stal (1958) natijalari yarim konservativ replikatsiyani tasdiqladi: har bir yangi DNK molekulasida bitta eski va bitta yangi zanjir bo‘ladi.",
        viz: { gen: g, semi },
      };
    },
  },
  {
    id: "selection",
    title: "Tabiiy tanlanish",
    en: "Natural selection",
    icon: "🦋",
    intro: "Qayin kapalagi: daraxt po‘stlog‘i rangi qaysi kapalaklarni qushlar ko‘proq ko‘rishini belgilaydi.",
    objective: "Tanlanish bosimi allel chastotasini avlodlar davomida qanday o‘zgartirishini kuzatish.",
    initial: "Qoramtir rang dominant allel (D) bilan, och rang retsessiv (dd) bilan belgilanadi; populyatsiya Xardi–Vaynberg muvozanatida boshlanadi.",
    model: "p′ = p·w_D / W̄; W̄ = (p² + 2pq)·w_D + q²·w_d. Po‘stloq qorong‘i bo‘lsa och kapalaklar ko‘proq yeyiladi (w_d = 1 − s).",
    params: [
      { id: "bark", label: "Po‘stloqning qorong‘iligi (ifloslanish)", unit: "%", min: 0, max: 100, step: 1, value: 80 },
      { id: "pressure", label: "Yirtqichlar bosimi (s maks.)", unit: "", min: 0, max: 0.5, step: 0.01, value: 0.2 },
      { id: "p0", label: "Qoramtir allelning boshlang‘ich chastotasi", unit: "", min: 0.01, max: 0.99, step: 0.01, value: 0.05 },
    ],
    duration: 60,
    timeUnit: "avlod",
    refs: ["openstax-bio-19"],
    run(p) {
      const s = p.pressure * ((p.bark - 50) / 50);
      const res = selection(p.p0, s, 60);
      const last = res[res.length - 1];
      return {
        charts: [
          {
            title: "Populyatsiya tarkibi",
            x: "Avlod",
            y: "Ulush, %",
            time: true,
            yMax: 100,
            series: [
              { label: "Qoramtir kapalaklar", color: "#334155", points: res.map((r, g) => [g, r.dark * 100]) },
              { label: "D allel chastotasi", color: C.d, points: res.map((r, g) => [g, r.p * 100]), dashed: true },
            ],
          },
        ],
        summary: [
          { label: "Tanlanish koeffitsiyenti", value: s > 0 ? `och kapalaklarga qarshi s = ${fmt(s, 2)}` : s < 0 ? `qoramtirlarga qarshi s = ${fmt(-s, 2)}` : "tanlanish yo‘q" },
          { label: "60 avloddan keyin qoramtirlar", value: `${fmt(last.dark * 100)} %` },
        ],
        observations: [
          Math.abs(s) < 0.005 ? "Tanlanish bo‘lmaganda allel chastotalari o‘zgarmaydi (Xardi–Vaynberg muvozanati)." : s > 0 ? "Qorong‘i po‘stloqda och kapalaklar ko‘zga tashlanadi va ko‘proq yeyiladi — qoramtir shakl ko‘payadi." : "Och po‘stloqda qoramtir kapalaklar ko‘proq yeyiladi — och shakl ko‘payadi.",
          "Retsessiv allel kam uchraganda u asosan geterozigotalarda «yashirinadi», shuning uchun butunlay yo‘qolishi juda sekin.",
        ],
        conclusion: "Tabiiy tanlanish muhitga yaxshiroq moslashgan fenotiplarning ko‘payishiga olib keladi; Angliyada sanoat ifloslanishi davrida qoramtir kapalaklar ulushining ortishi klassik misoldir.",
        viz: { res },
      };
    },
  },
  {
    id: "enzyme",
    title: "Ferment faolligi",
    en: "Enzyme activity",
    icon: "⚗",
    intro: "Fermentlar — biologik katalizatorlar. So‘lak amilazasi kraxmalni maltozaga parchalaydi.",
    objective: "Harorat, pH va substrat konsentratsiyasining reaksiya tezligiga ta’sirini aniqlash.",
    initial: "Amilaza eritmasi va kraxmal (substrat), bufer bilan pH sozlanadi.",
    model: "v = Vmax·S/(Km+S)·f(T)·f(pH); optimum ≈ 37 °C va pH ≈ 6,8; yuqori haroratda denaturatsiya.",
    params: [
      { id: "temp", label: "Harorat", unit: "°C", min: 0, max: 80, step: 1, value: 37 },
      { id: "ph", label: "pH", unit: "", min: 1, max: 12, step: 0.1, value: 6.8 },
      { id: "s", label: "Substrat konsentratsiyasi", unit: "mM", min: 0, max: 20, step: 0.5, value: 5 },
    ],
    duration: 10,
    timeUnit: "min",
    refs: ["openstax-bio-6"],
    run(p) {
      const Km = 2.5;
      const v = (T: number, pH: number, S: number) => 100 * mm(S, Km) * tempFactor(T, 37, 70) * phFactor(pH, 6.8, 1.6);
      const cur = v(p.temp, p.ph, p.s);
      return {
        charts: [
          { title: "Haroratga bog‘liqlik", x: "Harorat, °C", y: "Tezlik, % Vmax", yMax: 100, series: [{ label: "v(T)", color: C.c, points: range(80, (i) => [i, v(i, p.ph, p.s)]) }], marker: [p.temp, cur] },
          { title: "pH ga bog‘liqlik", x: "pH", y: "Tezlik, % Vmax", yMax: 100, series: [{ label: "v(pH)", color: C.a, points: range(110, (i) => [1 + i * 0.1, v(p.temp, 1 + i * 0.1, p.s)]) }], marker: [p.ph, cur] },
          { title: "Substratga bog‘liqlik (Mikaelis–Menten)", x: "S, mM", y: "Tezlik, % Vmax", yMax: 100, series: [{ label: "v(S)", color: C.b, points: range(40, (i) => [i * 0.5, v(p.temp, p.ph, i * 0.5)]) }], marker: [p.s, cur] },
        ],
        summary: [
          { label: "Reaksiya tezligi", value: `${fmt(cur)} % Vmax` },
          { label: "Km (model)", value: `${Km} mM` },
        ],
        observations: [
          p.temp > 50 ? "Yuqori harorat ferment oqsilining tuzilishini buzadi (denaturatsiya) — tezlik keskin tushadi." : p.temp < 15 ? "Past haroratda molekulalar sekin harakatlanadi — tezlik past, lekin ferment buzilmaydi." : "Harorat optimumga yaqin.",
          Math.abs(p.ph - 6.8) > 2 ? "pH optimumdan uzoq — faol markazning zaryadlari o‘zgaradi, tezlik kamayadi." : "pH optimumga yaqin.",
          p.s > 4 * Km ? "Substrat ko‘p — ferment deyarli to‘yingan, substrat qo‘shish tezlikni kam oshiradi." : "Substrat kam — uni oshirish tezlikni sezilarli oshiradi.",
        ],
        conclusion: "Har bir fermentning optimal harorati va pH qiymati bor. Substrat ko‘payganda tezlik Vmax ga intiladi (faol markazlar band bo‘ladi).",
        viz: { rate: cur },
      };
    },
  },
  {
    id: "circulation",
    title: "Qon aylanishi",
    en: "Blood circulation",
    icon: "❤",
    intro: "Yurak qonni ikki doira bo‘ylab haydaydi: kichik (o‘pka) va katta (tana) qon aylanish doiralari.",
    objective: "Yurak urish soni va zarb hajmi yurakning daqiqalik hajmiga qanday ta’sir qilishini hisoblash.",
    initial: "Tinch holatdagi katta yoshli odam: ≈ 70 marta/min, zarb hajmi ≈ 70 mL, qon hajmi ≈ 5 L.",
    model: "Daqiqalik hajm = yurak urish soni × zarb hajmi. Qonning to‘liq aylanish vaqti ≈ qon hajmi / daqiqalik hajm.",
    params: [
      { id: "hr", label: "Yurak urish soni", unit: "marta/min", min: 40, max: 190, step: 1, value: 70 },
      { id: "sv", label: "Zarb hajmi", unit: "mL", min: 40, max: 130, step: 1, value: 70 },
    ],
    duration: 10,
    timeUnit: "s",
    refs: ["openstax-ap-19"],
    run(p) {
      const co = (p.hr * p.sv) / 1000;
      const turnover = 5 / co;
      return {
        charts: [
          { title: "Yurakning daqiqalik hajmi", x: "Yurak urish soni, marta/min", y: "L/min", series: [{ label: `Zarb hajmi ${p.sv} mL`, color: C.c, points: range(30, (i) => [40 + i * 5, ((40 + i * 5) * p.sv) / 1000]) }], marker: [p.hr, co] },
        ],
        summary: [
          { label: "Daqiqalik hajm", value: `${fmt(co, 2)} L/min` },
          { label: "Butun qonning aylanib chiqishi", value: `≈ ${fmt(turnover * 60, 0)} s` },
          { label: "Bir yurak sikli", value: `${fmt(60 / p.hr, 2)} s` },
        ],
        observations: [
          co > 10 ? "Daqiqalik hajm jismoniy yuklamadagi kabi yuqori." : co < 4 ? "Daqiqalik hajm tinch holatdagidan past." : "Daqiqalik hajm tinch holatga xos (≈ 5 L/min).",
          "O‘ng qorincha qonni o‘pka arteriyasi orqali o‘pkaga, chap qorincha esa aorta orqali tanaga haydaydi.",
        ],
        conclusion: "Jismoniy yuklamada muskullarning O₂ ga ehtiyoji ortadi: yurak tezroq va kuchliroq qisqarib daqiqalik hajmni bir necha marta oshiradi.",
        viz: { hr: p.hr, co },
      };
    },
  },
  {
    id: "transport",
    title: "Membrana orqali tashilish",
    en: "Membrane transport",
    icon: "🚪",
    intro: "Moddalar membranadan oddiy diffuziya, oqsil-tashuvchilar yordamida (yengillashgan diffuziya) yoki ATF hisobiga (faol transport) o‘tadi.",
    objective: "Uch xil transport mexanizmini taqqoslash.",
    initial: "Hujayra ichida modda yo‘q (0 mM); tashqi konsentratsiya va tashuvchilar sonini tanlang.",
    model: "Oddiy diffuziya: J = P·(C_t − C_i). Yengillashgan: J = Jmax·(C_t/(K+C_t) − C_i/(K+C_i)). Faol: J = Jmax·ATF/(K_ATF+ATF) — gradientga qarshi ham ishlaydi.",
    params: [
      { id: "out", label: "Tashqi konsentratsiya", unit: "mM", min: 0, max: 100, step: 1, value: 40 },
      { id: "carriers", label: "Tashuvchi oqsillar soni", unit: "×", min: 0, max: 3, step: 0.1, value: 1 },
      { id: "atp", label: "ATF", unit: "mM", min: 0, max: 5, step: 0.1, value: 2 },
    ],
    duration: 60,
    timeUnit: "s",
    refs: ["openstax-bio-5"],
    run(p) {
      const P = 0.02;
      const K = 10;
      const jmax = 1.2 * p.carriers;
      const active = 1.0 * (p.atp / (0.5 + p.atp));
      let ci1 = 0;
      let ci2 = 0;
      let ci3 = 0;
      const s1: [number, number][] = [[0, 0]];
      const s2: [number, number][] = [[0, 0]];
      const s3: [number, number][] = [[0, 0]];
      const dt = 0.5;
      for (let t = dt; t <= 60 + 1e-9; t += dt) {
        ci1 += P * (p.out - ci1) * dt;
        ci2 += jmax * (mm(p.out, K) - mm(ci2, K)) * dt;
        ci3 += active * dt * (ci3 < 200 ? 1 : 0);
        if (Math.abs(t - Math.round(t)) < 1e-9) {
          s1.push([t, ci1]);
          s2.push([t, ci2]);
          s3.push([t, ci3]);
        }
      }
      return {
        charts: [
          {
            title: "Hujayra ichidagi konsentratsiya",
            x: "Vaqt, s",
            y: "C_i, mM",
            time: true,
            series: [
              { label: "Oddiy diffuziya", color: C.a, points: s1 },
              { label: "Yengillashgan diffuziya", color: C.b, points: s2 },
              { label: "Faol transport", color: C.c, points: s3 },
              { label: "Tashqi konsentratsiya", color: "#94a3b8", points: [[0, p.out], [60, p.out]], dashed: true },
            ],
          },
          {
            title: "Boshlang‘ich oqim va tashqi konsentratsiya",
            x: "C_t, mM",
            y: "Oqim, mM/s",
            series: [
              { label: "Oddiy diffuziya (chiziqli)", color: C.a, points: range(20, (i) => [i * 5, P * i * 5]) },
              { label: "Yengillashgan (to‘yinadi)", color: C.b, points: range(20, (i) => [i * 5, jmax * mm(i * 5, K)]) },
            ],
            marker: [p.out, jmax * mm(p.out, K)],
          },
        ],
        summary: [
          { label: "60 s da (oddiy)", value: `${fmt(ci1)} mM` },
          { label: "60 s da (yengillashgan)", value: `${fmt(ci2)} mM` },
          { label: "60 s da (faol)", value: `${fmt(ci3)} mM` },
        ],
        observations: [
          "Diffuziya turlari faqat konsentratsiya gradienti bo‘yicha boradi va ichki konsentratsiya tashqiga tenglashganda to‘xtaydi.",
          p.carriers > 0 ? "Yengillashgan diffuziya tashuvchilar band bo‘lganda to‘yinadi — egri chiziq tekislanadi." : "Tashuvchi oqsillar yo‘q — yengillashgan diffuziya bormaydi.",
          p.atp > 0 ? (ci3 > p.out ? "Faol transport ATF hisobiga moddani gradientga QARSHI to‘playdi — ichkarida tashqaridan ko‘p bo‘lib qoldi." : "Faol transport ATF sarflab moddani ichkariga tashimoqda.") : "ATF yo‘q — faol transport to‘xtadi.",
        ],
        conclusion: "Passiv transport energiya talab qilmaydi va gradient bo‘yicha boradi; faol transport (masalan, Na⁺/K⁺-nasos) ATF energiyasi bilan gradientga qarshi ishlaydi.",
        viz: { ci1, ci2, ci3, out: p.out, atp: p.atp, carriers: p.carriers },
      };
    },
  },
];

export const EXPERIMENT_BY_ID = Object.fromEntries(EXPERIMENTS.map((e) => [e.id, e]));

export function defaults(e: Experiment) {
  return Object.fromEntries(e.params.map((p) => [p.id, p.value]));
}

/** Linear interpolation of a series at x. */
export function sampleAt(points: [number, number][], x: number) {
  if (!points.length) return 0;
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (x <= points[i][0]) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
    }
  }
  return points[points.length - 1][1];
}
