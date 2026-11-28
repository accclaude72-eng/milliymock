/*
 * Virtual light microscope: optics numbers (field of view, resolution, depth of field) follow
 * standard light-microscopy formulas; specimens are deterministic SYNTHETIC ILLUSTRATIONS drawn at
 * real-world sizes (µm). They are not microscope photographs.
 */

export interface Objective {
  mag: number;
  na: number;
  immersion: boolean;
}

export const EYEPIECE = 10;
/** field number of the eyepiece, mm */
export const FIELD_NUMBER = 18;
export const OBJECTIVES: Objective[] = [
  { mag: 4, na: 0.1, immersion: false },
  { mag: 10, na: 0.25, immersion: false },
  { mag: 40, na: 0.65, immersion: false },
  { mag: 100, na: 1.25, immersion: true },
];

/** Diameter of the visible field in µm. */
export const fieldOfView = (o: Objective) => (FIELD_NUMBER * 1000) / o.mag;
/** Abbe lateral resolution limit d = λ / (2·NA), λ = 0.55 µm (green light). */
export const resolution = (o: Objective, lambda = 0.55) => lambda / (2 * o.na);
/** Approximate depth of field (µm): λ·n/NA² + n·e/(M·NA), n = 1 (1.515 for oil), e = 11 µm camera-free eye term. */
export function depthOfField(o: Objective, lambda = 0.55) {
  const n = o.immersion ? 1.515 : 1;
  return (lambda * n) / (o.na * o.na) + (n * 11) / (o.mag * o.na);
}
/** Geometric blur radius (µm) for a defocus Δz: r ≈ |Δz|·NA beyond half the depth of field. */
export function blurRadius(o: Objective, defocus: number) {
  return Math.max(0, Math.abs(defocus) - depthOfField(o) / 2) * o.na;
}

export type Shape =
  | { k: "wallcell"; x: number; y: number; w: number; h: number; rot: number; nucleus: [number, number, number] | null; dots?: [number, number][] }
  | { k: "squame"; x: number; y: number; r: number; pts: number[]; nucleus: [number, number, number] }
  | { k: "rbc"; x: number; y: number; r: number }
  | { k: "wbc"; x: number; y: number; r: number; lobes: number }
  | { k: "platelet"; x: number; y: number; r: number }
  | { k: "paramecium"; x: number; y: number; w: number; h: number; rot: number }
  | { k: "alga"; x: number; y: number; r: number }
  | { k: "rod"; x: number; y: number; w: number; h: number; rot: number; gram: "+" | "-" }
  | { k: "coccus"; x: number; y: number; r: number; gram: "+" | "-" }
  | { k: "pollen"; x: number; y: number; r: number; spikes: number; rot: number };

export interface Sample {
  id: string;
  uz: string;
  stain: string;
  background: string;
  description: string;
  sizes: string;
  best: number; // recommended objective magnification
  tile: [number, number];
  generate: (tx: number, ty: number, rnd: () => number) => Shape[];
  palette: Record<string, string>;
  /** average colour used when individual objects are far below the resolvable size */
  haze?: string;
}

/** mulberry32 seeded PRNG */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const tileSeed = (sample: string, tx: number, ty: number) => {
  let h = 2166136261;
  for (const c of `${sample}:${tx}:${ty}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

export const SAMPLES: Sample[] = [
  {
    id: "onion",
    uz: "Piyoz po‘st hujayralari",
    stain: "Yod eritmasi bilan bo‘yalgan",
    background: "#f3ead2",
    description: "Piyoz ichki po‘stining bir qavatli epidermisi: cho‘zinchoq hujayralar, aniq hujayra devori va yadro. Xloroplastlar yo‘q (yorug‘lik tushmaydigan to‘qima).",
    sizes: "Hujayra uzunligi ≈ 150–300 µm, eni ≈ 40–70 µm; yadro ≈ 15–20 µm.",
    best: 10,
    tile: [500, 360],
    palette: { wall: "#8a5a1c", fill: "#ecd9a8", nucleus: "#7a4a12" },
    generate(tx, ty, r) {
      const out: Shape[] = [];
      for (let row = 0; row < 6; row++) {
        const off = ((ty * 6 + row) % 2) * 125;
        for (let c = 0; c < 2; c++) {
          const w = 250 + (r() - 0.5) * 30;
          const h = 60 + (r() - 0.5) * 8;
          out.push({ k: "wallcell", x: (c * 250 + off + 125) % 500, y: row * 60 + 30, w, h, rot: (r() - 0.5) * 0.04, nucleus: [(r() - 0.5) * 120, (r() - 0.5) * 20, 8 + r() * 2] });
        }
      }
      return out;
    },
  },
  {
    id: "elodea",
    uz: "Elodeya bargi (o‘simlik to‘qimasi)",
    stain: "Bo‘yalmagan (tirik preparat)",
    background: "#eef5e4",
    description: "Suv o‘simligi bargining hujayralari: hujayra devori va ko‘plab yashil xloroplastlar yaqqol ko‘rinadi.",
    sizes: "Hujayra ≈ 50–100 × 20–30 µm; xloroplast ≈ 4–6 µm.",
    best: 40,
    tile: [240, 150],
    palette: { wall: "#5d7d2e", fill: "#e3f0cf", chloro: "#2f8a2f" },
    generate(tx, ty, r) {
      const out: Shape[] = [];
      for (let row = 0; row < 6; row++) {
        const off = ((ty * 6 + row) % 2) * 40;
        for (let c = 0; c < 3; c++) {
          const dots: [number, number][] = [];
          const n = 10 + Math.floor(r() * 8);
          for (let i = 0; i < n; i++) dots.push([(r() - 0.5) * 66, (r() - 0.5) * 18]);
          out.push({ k: "wallcell", x: (c * 80 + off + 40) % 240, y: row * 25 + 12.5, w: 78, h: 24, rot: 0, nucleus: null, dots });
        }
      }
      return out;
    },
  },
  {
    id: "cheek",
    uz: "Og‘iz bo‘shlig‘i epiteliysi (hayvon hujayralari)",
    stain: "Metilen ko‘ki bilan bo‘yalgan",
    background: "#eef3f8",
    description: "Yassi epiteliy hujayralari: notekis shakl, markazda to‘q ko‘k yadro; hujayra devori yo‘q.",
    sizes: "Hujayra ≈ 50–80 µm; yadro ≈ 8–10 µm.",
    best: 40,
    tile: [200, 200],
    palette: { fill: "#b9cfe8", edge: "#6f93c4", nucleus: "#1f3f8a" },
    generate(tx, ty, r) {
      const out: Shape[] = [];
      const n = r() < 0.55 ? 1 : r() < 0.5 ? 2 : 0;
      for (let i = 0; i < n; i++) {
        const pts = Array.from({ length: 9 }, () => 0.75 + r() * 0.45);
        out.push({ k: "squame", x: 30 + r() * 140, y: 30 + r() * 140, r: 26 + r() * 12, pts, nucleus: [(r() - 0.5) * 10, (r() - 0.5) * 10, 4.5] });
      }
      return out;
    },
  },
  {
    id: "blood",
    uz: "Qon surtmasi",
    stain: "Romanovskiy–Gimza usulida bo‘yalgan",
    background: "#f7eef0",
    description: "Ko‘p sonli yadrosiz eritrotsitlar (markazi och), kam uchraydigan leykotsitlar (binafsha, bo‘lakli yadro) va mayda trombotsitlar.",
    sizes: "Eritrotsit ≈ 7–8 µm; neytrofil ≈ 10–12 µm; trombotsit ≈ 2–3 µm.",
    best: 100,
    tile: [30, 30],
    haze: "#eab0b4",
    palette: { rbc: "#e7949a", rbcCenter: "#f6c8cb", wbc: "#d8c3e6", nucleus: "#5b2a86", platelet: "#9a6ac0" },
    generate(tx, ty, r) {
      const out: Shape[] = [];
      for (let i = 0; i < 5; i++) out.push({ k: "rbc", x: r() * 30, y: r() * 30, r: 3.6 + r() * 0.4 });
      if (r() < 0.006) out.push({ k: "wbc", x: 15, y: 15, r: 5.5 + r(), lobes: 3 + Math.floor(r() * 2) });
      if (r() < 0.3) out.push({ k: "platelet", x: r() * 30, y: r() * 30, r: 1.1 + r() * 0.4 });
      return out;
    },
  },
  {
    id: "pond",
    uz: "Ko‘lmak suvi (mikroorganizmlar)",
    stain: "Bo‘yalmagan (tirik preparat)",
    background: "#eef4ee",
    description: "Infuzoriya-tufelka (Paramecium) va mayda yashil suvo‘tlar. Tufelka kiprikchalar yordamida suzadi.",
    sizes: "Paramecium ≈ 180–300 µm; Chlorella ≈ 3–8 µm.",
    best: 10,
    tile: [600, 600],
    palette: { body: "#cfd8c8", edge: "#6e7f63", alga: "#3c9a3c" },
    generate(tx, ty, r) {
      const out: Shape[] = [];
      if (r() < 0.7) out.push({ k: "paramecium", x: 100 + r() * 400, y: 100 + r() * 400, w: 200 + r() * 60, h: 55 + r() * 10, rot: r() * Math.PI });
      const n = 25 + Math.floor(r() * 25);
      for (let i = 0; i < n; i++) out.push({ k: "alga", x: r() * 600, y: r() * 600, r: 2 + r() * 2 });
      return out;
    },
  },
  {
    id: "bacteria",
    uz: "Bakteriyalar (Gram bo‘yicha bo‘yalgan)",
    stain: "Gram usuli: Gram-musbat — binafsha, Gram-manfiy — pushti",
    background: "#f8f4f6",
    description: "Kokklar (sharsimon) va tayoqchalar (batsillalar). Faqat immersion obyektiv (100×) bilan yaxshi ko‘rinadi.",
    sizes: "Kokk ≈ 0,5–1 µm; tayoqcha ≈ 1–3 × 0,5–1 µm.",
    best: 100,
    tile: [20, 20],
    palette: { pos: "#5b2a86", neg: "#d0507a" },
    haze: "#ddc6d8",
    generate(tx, ty, r) {
      const out: Shape[] = [];
      const n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        if (r() < 0.5) out.push({ k: "coccus", x: r() * 20, y: r() * 20, r: 0.4 + r() * 0.15, gram: "+" });
        else out.push({ k: "rod", x: r() * 20, y: r() * 20, w: 1.6 + r() * 1.2, h: 0.6, rot: r() * Math.PI, gram: "-" });
      }
      return out;
    },
  },
  {
    id: "pollen",
    uz: "Gul changi (kungaboqar)",
    stain: "Bo‘yalmagan",
    background: "#fbf6e6",
    description: "Tikanli sirtli chang donalari; ekzina (tashqi qobiq) naqshi o‘simlik turiga xos.",
    sizes: "Chang donasi ≈ 25–35 µm (tikanlar bilan).",
    best: 40,
    tile: [150, 150],
    palette: { body: "#e9b949", edge: "#a77b14" },
    generate(tx, ty, r) {
      const out: Shape[] = [];
      const n = r() < 0.6 ? 1 : r() < 0.5 ? 2 : 0;
      for (let i = 0; i < n; i++) out.push({ k: "pollen", x: 20 + r() * 110, y: 20 + r() * 110, r: 13 + r() * 3, spikes: 14 + Math.floor(r() * 6), rot: r() * 6 });
      return out;
    },
  },
];

export const SAMPLE_BY_ID = Object.fromEntries(SAMPLES.map((s) => [s.id, s]));

/** Shapes inside a rectangle (µm), assembled from deterministic tiles. */
export function shapesInView(sample: Sample, cx: number, cy: number, radius: number) {
  const [tw, th] = sample.tile;
  const out: Shape[] = [];
  const x0 = Math.floor((cx - radius) / tw) - 1;
  const x1 = Math.floor((cx + radius) / tw) + 1;
  const y0 = Math.floor((cy - radius) / th) - 1;
  const y1 = Math.floor((cy + radius) / th) + 1;
  for (let tx = x0; tx <= x1; tx++)
    for (let ty = y0; ty <= y1; ty++) {
      const r = rng(tileSeed(sample.id, tx, ty));
      for (const s of sample.generate(tx, ty, r)) out.push({ ...s, x: s.x + tx * tw, y: s.y + ty * th } as Shape);
    }
  return out;
}
