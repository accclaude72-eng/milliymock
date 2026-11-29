/*
 * Reaction dynamics profiles — how a reaction *unfolds* in time and what it looks like, per reaction.
 *
 * Every reaction gets a ReactionDynamics: a kinetic model for the extent of reaction ξ(u) on the
 * displayed reaction window u ∈ [0, 1], plus a visual signature (gas bubble size and nucleation
 * site, foam, precipitate texture and settling, metal-deposit morphology, flame height/brilliance,
 * thermal onset). The 3D rigs read ξ(u) and the rate dξ/du instead of one shared easing curve, so
 * a neutralisation, a precipitation, a metal dissolving and a combustion look and pace differently.
 *
 * Curated entries (by reaction-profile id) are grounded in the cited textbook observations; all
 * other reactions get a rule-derived profile (labelled as such). Displayed time is compressed —
 * every profile states the real duration so the compression is never hidden.
 *
 * Kinetic models (u after the delay is rescaled to [0,1]):
 *   instant         ξ = 1 − e^(−u/0.03)                       ionic reactions in solution (ms)
 *   first-order     ξ = (1 − e^(−k u)) / (1 − e^(−k))         homogeneous / catalytic, rate ∝ remaining reactant
 *   shrinking-core  ξ = 1 − (1 − u)^3                         solid dissolving: rate ∝ surface ∝ (1 − ξ)^(2/3)
 *   thermal-onset   0 until the decomposition temperature (u₀), then first-order
 *   zero-order      ξ = u after a short ignition ramp          steady flame / burning ribbon (burn front)
 *   equilibrium     ξ → ξ_eq < 1 first-order approach          reversible reactions (Haber, contact process)
 */

export type KineticModel = "instant" | "first-order" | "shrinking-core" | "thermal-onset" | "zero-order" | "equilibrium";

export const MODEL_UZ: Record<KineticModel, { label: string; law: string }> = {
  instant: { label: "Bir zumda (ion reaksiyasi)", law: "Ionlar to‘qnashishi bilan reaksiya tugaydi — millisekundlar" },
  "first-order": { label: "Birinchi tartibli", law: "Tezlik qolgan reaktiv miqdoriga proporsional: v = k·c" },
  "shrinking-core": { label: "Qattiq jism sirtida (kichrayuvchi yadro)", law: "Tezlik sirt yuzasiga proporsional: v ∝ (1 − ξ)^⅔" },
  "thermal-onset": { label: "Termik parchalanish", law: "Parchalanish harorati yetguncha reaksiya bormaydi, keyin tezlashadi" },
  "zero-order": { label: "Barqaror yonish (nol tartibli)", law: "Yonish fronti o‘zgarmas tezlikda siljiydi: v = const" },
  equilibrium: { label: "Qaytar — muvozanatga intiladi", law: "To‘g‘ri va teskari reaksiya tezliklari tenglashadi: ξ → ξ_muv < 1" },
};

export type GasSite = "metal" | "solid" | "catalyst" | "bulk" | "tube";
export type PrecipitateTexture = "curdy" | "gelatinous" | "fine" | "crystalline";
export type DepositMorphology = "coating" | "dendrite";

export const TEXTURE_UZ: Record<PrecipitateTexture, string> = {
  curdy: "suzmasimon (pag‘a-pag‘a), tez cho‘kadi",
  gelatinous: "dirildoqsimon (gel), sekin cho‘kadi",
  fine: "juda mayda, sutsimon loyqa, juda sekin cho‘kadi",
  crystalline: "yaltiroq mayda kristallar",
};

export interface ReactionDynamics {
  source: "curated" | "derived";
  model: KineticModel;
  /** rate constant in units of the displayed window (first-order / thermal-onset / equilibrium) */
  k: number;
  /** fraction of the window before anything happens (mixing, heating up) */
  delay: number;
  /** thermal-onset: fraction of the window spent heating up to the decomposition temperature */
  onset?: number;
  /** equilibrium: final extent */
  xiEq?: number;
  /** displayed reaction window, seconds (the timeline uses it) */
  window: number;
  /** honest real-world duration */
  realTime: string;
  gas?: { site: GasSite; size: [number, number]; foam: number; color: string | null };
  precipitate?: { texture: PrecipitateTexture; settle: number; turbidity: number };
  deposit?: { morphology: DepositMorphology };
  flame?: { height: number; brilliance: number; smoke: string | null; flicker: number };
  heat?: { glow: number; crackle: boolean };
  /** the metal floats and skates on the surface (alkali metals in water) */
  skate?: boolean;
  /** one-line description of what makes this reaction look the way it does */
  signature: string;
}

type Curated = Omit<ReactionDynamics, "source">;

/* ---------- curated, per reaction-profile id ---------- */

const CO2_GAS = { site: "solid" as GasSite, size: [1, 3] as [number, number], foam: 0.3, color: null };

export const CURATED: Record<string, Curated> = {
  "hcl-naoh": { model: "instant", k: 0, delay: 0, window: 3, realTime: "bir zumda", signature: "Eritmalar rangsiz qoladi — ko‘zga ko‘rinadigan yagona belgi haroratning ko‘tarilishi (1 M da ≈ 6–7 °C)." },
  "h2so4-naoh": { model: "instant", k: 0, delay: 0, window: 3, realTime: "bir zumda", signature: "Rangsiz, bir zumda; ikki negizli kislota — issiqlik HCl holiga qaraganda ikki barobar ko‘p." },
  "agno3-nacl": { model: "instant", k: 0, delay: 0, window: 4.5, realTime: "bir zumda, cho‘kish ≈ 1–2 daqiqa", precipitate: { texture: "curdy", settle: 0.7, turbidity: 0.8 }, signature: "Oq suzmasimon cho‘kma tomchi tushgan joyda darhol paydo bo‘ladi va pag‘a-pag‘a bo‘lib tez cho‘kadi." },
  "bacl2-na2so4": { model: "instant", k: 0, delay: 0, window: 5, realTime: "bir zumda, cho‘kish ≈ 10–30 daqiqa", precipitate: { texture: "fine", settle: 0.15, turbidity: 1 }, signature: "Butun eritma sut kabi oqaradi: BaSO₄ zarrachalari juda mayda, shuning uchun loyqa uzoq turadi." },
  "pbno3-ki": { model: "instant", k: 0, delay: 0, window: 4.5, realTime: "bir zumda", precipitate: { texture: "crystalline", settle: 0.45, turbidity: 0.9 }, signature: "Yorqin sariq PbI₂ darhol hosil bo‘ladi; mayda kristallari yorug‘likda yaltiraydi." },
  "cuso4-naoh": { model: "instant", k: 0, delay: 0, window: 5, realTime: "bir zumda, cho‘kish bir necha daqiqa", precipitate: { texture: "gelatinous", settle: 0.25, turbidity: 0.85 }, signature: "Ko‘k dirildoqsimon Cu(OH)₂ — bo‘laklari katta va yumshoq, sekin cho‘kadi; eritma ko‘k rangini yo‘qotadi." },
  "fecl3-naoh": { model: "instant", k: 0, delay: 0, window: 5, realTime: "bir zumda", precipitate: { texture: "gelatinous", settle: 0.3, turbidity: 0.9 }, signature: "Qo‘ng‘ir-zang rangli dirildoqsimon Fe(OH)₃; sariq eritma rangsizlanadi." },
  "co2-limewater": { model: "first-order", k: 2.2, delay: 0.05, window: 6, realTime: "≈ 10–60 soniya (gaz o‘tkazilganda)", precipitate: { texture: "fine", settle: 0.1, turbidity: 0.9 }, signature: "Ohakli suv asta-sekin loyqalanadi — CO₂ uchun klassik sifat reaksiyasi." },
  "fe-cuso4": { model: "first-order", k: 1.6, delay: 0.06, window: 7, realTime: "≈ 5–15 daqiqa", deposit: { morphology: "coating" }, signature: "Temir sirtini qizg‘ish-jigarrang mis qatlami qoplaydi, ko‘k eritma asta och-yashil tusga kiradi; gaz yo‘q." },
  "cu-agno3": { model: "first-order", k: 1.8, delay: 0.05, window: 7.5, realTime: "≈ 10–30 daqiqa", deposit: { morphology: "dendrite" }, signature: "Mis simda kumushrang ignasimon kristallar o‘sadi («kumush daraxt»), rangsiz eritma ko‘karadi." },
  "zn-hcl": { model: "shrinking-core", k: 0, delay: 0.03, window: 6.5, realTime: "≈ 5–15 daqiqa (granula)", gas: { site: "metal", size: [0.5, 1.4], foam: 0.05, color: null }, signature: "Rux sirtidan mayda H₂ pufakchalari tinimsiz ko‘tariladi; granula kichrayib boradi va reaksiya sekinlashadi." },
  "caco3-hcl": { model: "shrinking-core", k: 0, delay: 0.02, window: 6, realTime: "≈ 2–10 daqiqa", gas: { ...CO2_GAS, foam: 0.35 }, signature: "Marmar «qaynaydi»: yirik CO₂ pufakchalari shiddat bilan ajraladi, sirtda ko‘pik hosil bo‘ladi." },
  "nahco3-ch3cooh": { model: "first-order", k: 6, delay: 0, window: 5, realTime: "≈ 10–30 soniya", gas: { site: "bulk", size: [1, 4], foam: 0.95, color: null }, signature: "Bir zumda ko‘pik «vulqoni» — CO₂ juda tez ajraladi, keyin keskin to‘xtaydi." },
  "na2co3-hcl": { model: "first-order", k: 5, delay: 0, window: 5, realTime: "≈ 10–60 soniya", gas: { site: "bulk", size: [1, 3], foam: 0.4, color: null }, signature: "Kislota qo‘shilishi bilan butun hajm bo‘ylab CO₂ pufakchalari ko‘tariladi." },
  "h2o2-decomp": { model: "first-order", k: 3, delay: 0.03, window: 6, realTime: "≈ 1–3 daqiqa", gas: { site: "catalyst", size: [0.3, 1], foam: 0.7, color: null }, signature: "Qora MnO₂ kukuni sirtida juda mayda O₂ pufakchalari — oq ko‘pik ko‘tariladi; katalizator sarflanmaydi." },
  "na-h2o": { model: "first-order", k: 4, delay: 0, window: 5, realTime: "≈ 5–20 soniya", gas: { site: "metal", size: [0.4, 1.2], foam: 0, color: null }, skate: true, signature: "Natriy suvdan yengil: sirtda shivillab yuguradi, eriydi va sharchaga aylanib yo‘qoladi." },
  "caco3-decomp": { model: "thermal-onset", k: 3, delay: 0, onset: 0.38, window: 7, realTime: "≈ 10–30 daqiqa kuchli qizdirish (≈ 840 °C dan yuqori)", gas: { site: "tube", size: [1, 2], foam: 0, color: null }, heat: { glow: 0.9, crackle: false }, signature: "Avval faqat qiziydi; ≈ 840 °C da parchalanish boshlanadi, modda cho‘g‘dek yorishadi va CO₂ chiqadi." },
  "kmno4-decomp": { model: "thermal-onset", k: 4, delay: 0, onset: 0.22, window: 6, realTime: "≈ 2–5 daqiqa (≈ 200 °C dan)", gas: { site: "tube", size: [1, 2], foam: 0, color: null }, heat: { glow: 0.35, crackle: true }, signature: "Binafsha kristallar chirsillab sachraydi, qora-yashil qoldiq qoladi; ajralgan O₂ cho‘g‘lanib turgan cho‘pni yondiradi." },
  "ch4-o2": { model: "zero-order", k: 0, delay: 0.02, window: 6, realTime: "gaz berilgancha barqaror", flame: { height: 1, brilliance: 0.9, smoke: null, flicker: 0.15 }, signature: "Barqaror ko‘k konus alanga — to‘liq yonish, qurum yo‘q." },
  "c3h8-o2": { model: "zero-order", k: 0, delay: 0.02, window: 6, realTime: "gaz berilgancha barqaror", flame: { height: 1.2, brilliance: 1, smoke: null, flicker: 0.18 }, signature: "Metandan balandroq, issiqroq ko‘k alanga." },
  "c2h5oh-o2": { model: "zero-order", k: 0, delay: 0.02, window: 6, realTime: "spirt tugaguncha", flame: { height: 0.8, brilliance: 0.6, smoke: null, flicker: 0.45 }, signature: "Och-ko‘k, tebranuvchan, kunduzi deyarli ko‘rinmaydigan alanga." },
  "h2-o2": { model: "zero-order", k: 0, delay: 0.02, window: 5, realTime: "gaz berilgancha", flame: { height: 0.9, brilliance: 0.35, smoke: null, flicker: 0.2 }, signature: "Vodorod alangasi deyarli rangsiz va ko‘rinmaydi — shuning uchun xavfli; idish devorida suv tomchilari." },
  "mg-o2": { model: "zero-order", k: 0, delay: 0.05, window: 5, realTime: "≈ 5–10 soniya (5 cm lenta)", flame: { height: 1.4, brilliance: 3, smoke: "#f2f2ef", flicker: 0.35 }, signature: "Ko‘zni qamashtiruvchi oq yorug‘lik va oq MgO tutuni; lenta oq kukunga aylanadi." },
  haber: { model: "equilibrium", k: 3, delay: 0.05, xiEq: 0.18, window: 6, realTime: "katalizatorda bir o‘tishda ≈ 15–20 % aylanish (≈ 450 °C, 200 atm)", signature: "Reaksiya oxirigacha bormaydi: aralashmada N₂ va H₂ ko‘p qoladi — muvozanat chap tomonda." },
  "so2-o2": { model: "equilibrium", k: 3.5, delay: 0.05, xiEq: 0.97, window: 6, realTime: "V₂O₅ katalizatorida ≈ 96–99 % aylanish", signature: "Muvozanat deyarli to‘liq o‘ng tomonda: SO₂ ning kam qismi qoladi." },
};

/* ---------- rule-derived profiles ---------- */

export interface DynamicsInput {
  profileId?: string;
  setup: "mix" | "metal-solution" | "solid-solution" | "heat" | "burn" | "chamber";
  reversible: boolean;
  gas?: { formula: string; color: string | null };
  precipitate?: { formula: string; cls?: string };
  deposit?: boolean;
  fuelIsMetal?: boolean;
  vigor?: number;
}

function gasLook(formula: string) {
  if (formula === "H2" || formula === "O2") return { size: [0.4, 1.2] as [number, number], foam: 0.05 };
  if (formula === "CO2") return { size: [1, 3] as [number, number], foam: 0.3 };
  return { size: [0.8, 2] as [number, number], foam: 0.1 };
}

function textureFor(formula: string, cls?: string): PrecipitateTexture {
  if (/^Ag(Cl|Br)$/.test(formula)) return "curdy";
  if (/I2?$|CrO4/.test(formula)) return "crystalline";
  if (/\(OH\)\d?$|OH$/.test(formula) && !/^(Ca|Mg|Ba)/.test(formula)) return "gelatinous";
  if (cls === "hydroxide") return "gelatinous";
  return "fine";
}

export function deriveDynamics(i: DynamicsInput): ReactionDynamics {
  if (i.profileId && CURATED[i.profileId]) return { source: "curated", ...CURATED[i.profileId] };
  const gas = i.gas ? { site: (i.setup === "metal-solution" ? "metal" : i.setup === "solid-solution" ? "solid" : i.setup === "heat" ? "tube" : "bulk") as GasSite, ...gasLook(i.gas.formula), color: i.gas.color } : undefined;
  const precipitate = i.precipitate ? (() => {
    const texture = textureFor(i.precipitate.formula, i.precipitate.cls);
    return { texture, settle: texture === "curdy" ? 0.7 : texture === "gelatinous" ? 0.3 : texture === "crystalline" ? 0.45 : 0.15, turbidity: 0.85 };
  })() : undefined;
  switch (i.setup) {
    case "mix":
      return { source: "derived", model: gas ? "first-order" : "instant", k: 4, delay: 0, window: precipitate ? 5 : gas ? 5 : 3.5, realTime: gas ? "soniyalar–daqiqalar" : "bir zumda", gas, precipitate, signature: precipitate ? `Eritmalar aralashishi bilan cho‘kma hosil bo‘ladi (${TEXTURE_UZ[precipitate.texture]}).` : gas ? "Aralashtirilganda gaz pufakchalari ajraladi." : "Eritmadagi ionlar bir zumda reaksiyaga kirishadi." };
    case "metal-solution":
      return gas
        ? { source: "derived", model: "shrinking-core", k: 0, delay: 0.03, window: 6, realTime: "daqiqalar", gas, signature: "Metall sirtidan gaz pufakchalari ajraladi; metall kichrayib, reaksiya sekinlashadi." }
        : { source: "derived", model: "first-order", k: 1.6, delay: 0.05, window: 7, realTime: "daqiqalar", deposit: i.deposit ? { morphology: "coating" } : undefined, signature: "Faolroq metall eritmadagi kamroq faol metallni siqib chiqaradi — sirtida yangi metall qatlami o‘sadi." };
    case "solid-solution":
      return { source: "derived", model: "shrinking-core", k: 0, delay: 0.02, window: 6, realTime: "daqiqalar", gas, precipitate, signature: gas ? "Qattiq modda sirtida gaz ajralib, modda asta sarflanadi." : "Qattiq modda eritmada asta sarflanadi." };
    case "heat":
      return { source: "derived", model: "thermal-onset", k: 3, delay: 0, onset: 0.3, window: 6.5, realTime: "qizdirish davomida, daqiqalar", gas, heat: { glow: 0.5, crackle: false }, signature: "Avval faqat qiziydi, parchalanish harorati yetgach reaksiya boshlanadi." };
    case "burn":
      return { source: "derived", model: "zero-order", k: 0, delay: 0.03, window: 6, realTime: "yoqilg‘i tugaguncha", flame: i.fuelIsMetal ? { height: 1.3, brilliance: 2, smoke: "#efefea", flicker: 0.3 } : { height: 1, brilliance: 0.9, smoke: null, flicker: 0.2 }, signature: i.fuelIsMetal ? "Metall yorqin alanga bilan yonib, oksid kukuniga aylanadi." : "Yoqilg‘i barqaror alanga bilan yonadi." };
    default:
      return i.reversible
        ? { source: "derived", model: "equilibrium", k: 3, delay: 0.05, xiEq: 0.5, window: 6, realTime: "sharoitga bog‘liq", signature: "Qaytar reaksiya: muvozanat holatiga yetadi, reaktivlar to‘liq sarflanmaydi (ξ_muv bu yerda shartli 0,5)." }
        : { source: "derived", model: "first-order", k: 3, delay: 0.05, window: 6, realTime: "sharoitga bog‘liq", signature: "Molekulyar darajadagi konseptual model." };
  }
}

/* ---------- kinetics ---------- */

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Extent of reaction ξ ∈ [0, 1] at window progress u ∈ [0, 1]. */
export function extentAt(d: ReactionDynamics, u: number): number {
  if (u <= 0) return 0;
  const delay = d.delay ?? 0;
  if (u <= delay) return 0;
  const v = clamp01((u - delay) / (1 - delay));
  switch (d.model) {
    case "instant":
      return 1 - Math.exp(-v / 0.03);
    case "first-order": {
      const k = d.k || 3;
      return (1 - Math.exp(-k * v)) / (1 - Math.exp(-k));
    }
    case "shrinking-core":
      return 1 - Math.pow(1 - v, 3);
    case "thermal-onset": {
      const o = d.onset ?? 0.3;
      if (v <= o) return 0;
      const w = (v - o) / (1 - o);
      const k = d.k || 3;
      return (1 - Math.exp(-k * w)) / (1 - Math.exp(-k));
    }
    case "zero-order": {
      const ramp = 0.06; // ignition
      return v < ramp ? (v * v) / (2 * ramp) / (1 - ramp / 2) : (v - ramp / 2) / (1 - ramp / 2);
    }
    case "equilibrium": {
      const k = d.k || 3;
      return (d.xiEq ?? 0.5) * (1 - Math.exp(-k * v));
    }
  }
}

/** Normalised rate dξ/du at u (0..1 relative to the profile's own maximum over the window). */
export function rateAt(d: ReactionDynamics, u: number): number {
  const h = 0.004;
  const r = (extentAt(d, Math.min(1, u + h)) - extentAt(d, Math.max(0, u - h))) / (Math.min(1, u + h) - Math.max(0, u - h));
  return clamp01(r / maxRate(d));
}

const maxCache = new WeakMap<ReactionDynamics, number>();
function maxRate(d: ReactionDynamics) {
  const hit = maxCache.get(d);
  if (hit) return hit;
  let m = 1e-9;
  for (let i = 0; i <= 200; i++) {
    const u = i / 200;
    const a = Math.max(0, u - 0.004);
    const b = Math.min(1, u + 0.004);
    m = Math.max(m, (extentAt(d, b) - extentAt(d, a)) / (b - a));
  }
  maxCache.set(d, m);
  return m;
}

/** How much of a precipitate has settled to the bottom (0..1) at window progress u. */
export function settledAt(d: ReactionDynamics, u: number) {
  if (!d.precipitate) return 0;
  const xi = extentAt(d, u);
  // settling lags formation; the settle parameter is the fraction of the window that suffices
  const s = d.precipitate.settle;
  return xi * clamp01((u - (d.delay ?? 0) - 0.08) / Math.max(0.15, 1.2 - s));
}

/** Sampled curve for the UI sparkline: [u, ξ, rate]. */
export function curve(d: ReactionDynamics, n = 60): [number, number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    return [u, extentAt(d, u), rateAt(d, u)];
  });
}
