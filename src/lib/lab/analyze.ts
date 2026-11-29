/*
 * One entry point for the chemistry lab: parse → validate → balance check → identify substances →
 * classify → thermochemistry → derive the virtual experiment (apparatus, visual effects, timeline).
 * Every visual effect is derived from substance data (state, solubility, colour, ΔfH°); nothing is
 * shown that the data does not support.
 */

import { BY_SYMBOL } from "./elements";
import { CLASS_UZ, defaultState, findSubstance, HAZARD_UZ, molarMass, type Hazard, type Substance } from "./compounds";
import { autoBalance, checkBalance, parseEquation, type BalanceCheck, type ParsedEquation, type Term } from "./equation";
import { ChemError, hillKey, parseFormula, type Formula, type StateSymbol } from "./formula";
import { deriveDynamics, type ReactionDynamics } from "./dynamics";
import { classify, formulaPlausibility, oxidationStates, predictProducts, PROFILES, TYPE_UZ, type Classified, type ReactionProfile, type SafetyLevel } from "./reactions";

export type Fidelity = "verified" | "approximate" | "conceptual" | "unsupported";

export const FIDELITY_UZ: Record<Fidelity, { label: string; hint: string }> = {
  verified: { label: "3-daraja · Tekshirilgan o‘quv modeli", hint: "3-daraja (ma’lumotga asoslangan): reaksiya bazada bor — mahsulotlar, holatlar va kuzatuvlar manbalarga tayanadi, ΔH° va miqdorlar ma’lumotnoma qiymatlaridan hisoblanadi. Molekulyar animatsiya esa 1-daraja (konseptual) tasvir." },
  approximate: { label: "2-daraja · Qoidaga asoslangan model", hint: "2-daraja: Barcha moddalar bazada bor, lekin aynan bu reaksiya profili yo‘q. Ko‘rinish moddalar xossalaridan qoidalar asosida hosil qilingan." },
  conceptual: { label: "1-daraja · Konseptual model", hint: "1-daraja (o‘quv vizualizatsiyasi): Ayrim moddalar bazada yo‘q. Faqat atomlarning qayta guruhlanishi sxematik ko‘rsatiladi; makroskopik effektlar ko‘rsatilmaydi." },
  unsupported: { label: "Qo‘llab-quvvatlanmaydi", hint: "Tenglama tahlil qilinmadi yoki tenglashtirib bo‘lmadi — simulyatsiya ishga tushirilmaydi." },
};

export const SAFETY_UZ: Record<SafetyLevel, string> = {
  low: "Past xavf",
  caution: "Ehtiyot bo‘ling",
  danger: "Xavfli",
  restricted: "Cheklangan (faqat konseptual)",
};

export interface Species {
  id: string;
  side: "reactant" | "product";
  coef: number;
  formula: Formula;
  sub?: Substance;
  name: string;
  className: string | null;
  state: StateSymbol | null;
  stateSource: "student" | "profile" | "data" | "unknown";
  molarMass: number;
  ox: Record<string, number>;
  hazards: Hazard[];
  warning: string | null;
}

export type SetupKind = "mix" | "metal-solution" | "solid-solution" | "heat" | "burn" | "chamber";

export type LabEffect =
  | { kind: "bubbles"; gas: string; vigor: number }
  | { kind: "precipitate"; formula: string; color: string }
  | { kind: "deposit"; formula: string; color: string }
  | { kind: "dissolve"; formula: string }
  | { kind: "flame"; color: string }
  | { kind: "residue"; formula: string; color: string }
  | { kind: "temperature"; direction: 1 | -1; dH: number }
  | { kind: "solution-color"; from: string | null; to: string | null };

export interface TimelineStep {
  id: string;
  label: string;
  t0: number;
  t1: number;
}

export interface Experiment {
  setup: SetupKind;
  /** index (into reactants) of the substance already in the main vessel */
  vesselReagent: number | null;
  effects: LabEffect[];
  steps: TimelineStep[];
  duration: number;
  reaction: [number, number];
  apparatus: string[];
  /** how this particular reaction unfolds in time and what it looks like */
  dynamics: ReactionDynamics;
}

export interface Thermo {
  dH: number | null;
  missing: string[];
}

export interface Analysis {
  status: "ok" | "unbalanced" | "error" | "prediction-none";
  message?: string;
  input: string;
  parsed?: ParsedEquation;
  check?: BalanceCheck;
  /** balanced copy offered to the student when the input is unbalanced */
  suggestion?: { equation: ParsedEquation; unique: boolean } | { error: string };
  prediction?: { rule: string };
  species: Species[];
  types: Classified[];
  profile?: ReactionProfile;
  fidelity: Fidelity;
  thermo: Thermo;
  safety: { level: SafetyLevel; notes: string[] };
  experiment?: Experiment;
  observations: string[];
  explanation: { what: string; why: string; molecular: string; principle: string };
  warnings: string[];
}

const EMPTY_EXPL = { what: "", why: "", molecular: "", principle: "" };

function termKey(t: Term) {
  return hillKey(t.formula.counts, t.formula.charge);
}

const PROFILE_INDEX = PROFILES.map((p) => {
  const eq = parseEquation(p.equation);
  const keys = (ts: Term[]) => ts.map(termKey).sort().join("|");
  return { profile: p, eq, r: keys(eq.reactants), p: keys(eq.products) };
});

export function findProfile(eq: ParsedEquation) {
  const keys = (ts: Term[]) => ts.map(termKey).sort().join("|");
  const r = keys(eq.reactants);
  const p = keys(eq.products);
  return PROFILE_INDEX.find((x) => x.r === r && x.p === p);
}

export const EXAMPLES = PROFILES.filter((p) => p.example).map((p) => ({ id: p.id, title: p.title, equation: p.equation.replace(/\((s|l|g|aq)\)/g, "").replace(/->\[[^\]]*\]/, "->").replace(/<=>\[[^\]]*\]/, "<=>") }));
export const ALL_PROFILES = PROFILES;

const mass = (el: string) => BY_SYMBOL[el]?.mass ?? 0;

/** Main entry: analyse what the student typed. `useBalanced` analyses the auto-balanced copy. */
export function analyzeEquation(input: string, opts: { useBalanced?: boolean } = {}): Analysis {
  const base: Analysis = { status: "error", input, species: [], types: [], fidelity: "unsupported", thermo: { dH: null, missing: [] }, safety: { level: "low", notes: [] }, observations: [], explanation: EMPTY_EXPL, warnings: [] };
  let parsed: ParsedEquation;
  try {
    parsed = parseEquation(input);
  } catch (e) {
    return { ...base, message: e instanceof ChemError ? e.message : "Tenglamani tushunib bo‘lmadi" };
  }

  // Only reactants → rule-based prediction (clearly labelled as such)
  let prediction: Analysis["prediction"];
  if (parsed.products.length === 0) {
    const pred = predictProducts(parsed.reactants.map((t) => t.formula));
    if (!pred) {
      return { ...base, parsed, status: "prediction-none", message: "Bu moddalar uchun ishonchli bashorat qoidasi yo‘q. Mahsulotlarni o‘zingiz yozing (masalan: A + B -> C + D)." };
    }
    if (pred.products.length === 0) return { ...base, parsed, status: "prediction-none", message: pred.rule, prediction: { rule: pred.rule } };
    const predicted: ParsedEquation = { ...parsed, arrow: "forward", products: pred.products.map((f) => ({ coef: 1, explicit: false, formula: parseFormula(f) })) };
    const bal = autoBalance(predicted);
    if (!bal.ok) return { ...base, parsed, status: "prediction-none", message: bal.message };
    parsed = bal.equation;
    prediction = { rule: pred.rule };
  }
  if (parsed.arrow === "none") parsed = { ...parsed, arrow: "forward" };

  const check = checkBalance(parsed);
  let working = parsed;
  if (!check.balanced) {
    if (check.onlyOneSide.length) {
      return {
        ...base,
        parsed,
        check,
        status: "unbalanced",
        message: `Tenglama tenglashtirilmagan. ${check.onlyOneSide.join(", ")} elementi faqat bir tomonda bor — bunday tenglamani koeffitsiyentlar bilan tenglashtirib bo‘lmaydi.`,
        suggestion: { error: "Moddalar tarkibini tekshiring: har bir element ikkala tomonda ham bo‘lishi kerak." },
      };
    }
    const bal = autoBalance(parsed);
    const suggestion = bal.ok ? { equation: bal.equation, unique: bal.unique } : { error: bal.message };
    if (!opts.useBalanced || !bal.ok) {
      return { ...base, parsed, check, status: "unbalanced", message: "Tenglama tenglashtirilmagan.", suggestion, prediction };
    }
    working = bal.equation;
  }

  const found = findProfile(working);
  const profile = found?.profile;
  const profileStates = new Map<string, StateSymbol | null>();
  found?.eq.reactants.concat(found.eq.products).forEach((t) => profileStates.set(termKey(t), t.formula.state));

  const anyAq = working.reactants.some((t) => t.formula.state === "aq" || (!t.formula.state && findSubstance(t.formula.counts, t.formula.charge)?.std === "aq"));
  const species: Species[] = [
    ...working.reactants.map((t, i) => makeSpecies(t, "reactant", i)),
    ...working.products.map((t, i) => makeSpecies(t, "product", i)),
  ];
  function makeSpecies(t: Term, side: Species["side"], i: number): Species {
    const sub = findSubstance(t.formula.counts, t.formula.charge);
    let state: StateSymbol | null = t.formula.state;
    let stateSource: Species["stateSource"] = state ? "student" : "unknown";
    if (!state && profileStates.get(termKey(t))) {
      state = profileStates.get(termKey(t))!;
      stateSource = "profile";
    }
    if (!state && sub) {
      state = defaultState(sub, anyAq);
      if (side === "product" && sub.sol === "i") state = sub.std;
      stateSource = "data";
    }
    if (!state && t.formula.mark === "gas") state = "g";
    if (!state && t.formula.mark === "precipitate") state = "s";
    return {
      id: `${side[0]}${i}`,
      side,
      coef: t.coef,
      formula: t.formula,
      sub,
      name: sub?.uz ?? (Object.keys(t.formula.counts).length === 1 ? (BY_SYMBOL[Object.keys(t.formula.counts)[0]]?.uz ?? t.formula.text) : t.formula.text),
      className: sub ? CLASS_UZ[sub.cls] : null,
      state,
      stateSource,
      molarMass: Math.round(molarMass(t.formula.counts, mass) * 1000) / 1000,
      ox: oxidationStates(t.formula, sub),
      hazards: sub?.haz ?? [],
      warning: formulaPlausibility(t.formula, sub),
    };
  }

  const facts = species.map((s) => ({ term: { coef: s.coef, explicit: true, formula: { ...s.formula, state: s.state } }, side: s.side, sub: s.sub, state: s.state }));
  const types: Classified[] = profile ? profile.types.map((type) => classify(working, facts).find((c) => c.type === type) ?? { type, reason: "Reaksiya profili bo‘yicha" }) : classify(working, facts);

  // thermochemistry from reference ΔfH° values
  const missing: string[] = [];
  let dH = 0;
  for (const s of species) {
    const v = s.state && s.sub ? s.sub.dHf[s.state] : undefined;
    if (v === undefined) missing.push(`${s.formula.text}${s.state ? `(${s.state})` : ""}`);
    else dH += (s.side === "product" ? 1 : -1) * s.coef * v;
  }
  const thermo: Thermo = { dH: missing.length ? null : Math.round(dH * 10) / 10, missing };

  const allKnown = species.every((s) => s.sub);
  const fidelity: Fidelity = profile ? "verified" : allKnown ? "approximate" : "conceptual";

  // safety
  const hz = new Set(species.flatMap((s) => s.hazards));
  let level: SafetyLevel = profile?.safety ?? (hz.has("toxic") || hz.has("explosive-mix") || hz.has("water-reactive") ? "danger" : hz.size ? "caution" : "low");
  if (!profile && hz.has("water-reactive") && species.some((s) => s.side === "reactant" && s.formula.text === "H2O")) level = "restricted";
  const notes = [profile?.safetyNote, ...[...hz].map((h) => `${HAZARD_UZ[h]}: ${species.filter((s) => s.hazards.includes(h)).map((s) => s.formula.text).join(", ")}`)].filter(Boolean) as string[];

  const warnings = species.map((s) => s.warning).filter(Boolean) as string[];
  if (!allKnown) warnings.push(`Bazada yo‘q moddalar: ${species.filter((s) => !s.sub).map((s) => s.formula.text).join(", ")}. Ular uchun holat, rang va issiqlik ma’lumotlari ko‘rsatilmaydi.`);

  const experiment = fidelity === "conceptual" ? conceptualExperiment(species) : buildExperiment(species, types, working, thermo, profile, level);

  const observations = profile?.observations ?? genericObservations(experiment, species);
  const explanation = profile ? { what: profile.what, why: profile.why, molecular: profile.molecular, principle: profile.principle } : genericExplanation(species, types);

  return {
    ...base,
    status: "ok",
    parsed: working,
    check: checkBalance(working),
    suggestion: working !== parsed ? { equation: working, unique: true } : undefined,
    prediction,
    species,
    types,
    profile,
    fidelity,
    thermo,
    safety: { level, notes },
    experiment,
    observations,
    explanation,
    warnings,
  };
}

const COLORLESS = null;

function solutionColor(list: Species[]): string | null {
  const colors = list.filter((s) => s.state === "aq" && s.sub?.color.aq).map((s) => s.sub!.color.aq!);
  return colors[0] ?? COLORLESS;
}

function buildExperiment(species: Species[], types: Classified[], eq: ParsedEquation, thermo: Thermo, profile: ReactionProfile | undefined, safety: SafetyLevel): Experiment {
  const R = species.filter((s) => s.side === "reactant");
  const P = species.filter((s) => s.side === "product");
  const has = (t: string) => types.some((x) => x.type === t);
  const heat = eq.conditions.some((c) => c.kind === "heat");
  const aq = R.some((s) => s.state === "aq" || s.state === "l");
  const allGas = R.every((s) => s.state === "g");

  let setup: SetupKind;
  if (safety === "restricted" || (allGas && !has("combustion")) || eq.arrow === "reversible") setup = "chamber";
  else if (has("combustion")) setup = "burn";
  else if (heat || (R.length === 1 && R[0].state === "s")) setup = "heat";
  else if (R.some((s) => s.sub?.cls === "element-metal" && s.state === "s") && aq) setup = "metal-solution";
  else if (R.some((s) => s.state === "s") && aq) setup = "solid-solution";
  else if (aq && R.length === 1 && eq.conditions.some((c) => c.kind === "catalyst")) setup = "solid-solution";
  else if (aq) setup = "mix";
  else setup = "chamber";

  const effects: LabEffect[] = [];
  const vigor = profile?.vigor ?? 0.6;
  if (setup !== "chamber") {
    for (const p of P) {
      if (p.state === "g" && (setup !== "burn" || p.formula.text !== "H2O")) {
        if (setup === "burn") continue;
        effects.push({ kind: "bubbles", gas: p.formula.text, vigor });
      }
      if (p.state === "s" && p.sub) {
        const color = p.sub.color.s ?? "#f4f4f2";
        if (p.sub.cls === "element-metal") effects.push({ kind: "deposit", formula: p.formula.text, color });
        else if (setup === "burn" || setup === "heat") effects.push({ kind: "residue", formula: p.formula.text, color });
        else effects.push({ kind: "precipitate", formula: p.formula.text, color });
      }
    }
    for (const r of R) if (r.state === "s" && (setup === "metal-solution" || setup === "solid-solution") && !eq.conditions.some((c) => c.formula === r.formula.text)) effects.push({ kind: "dissolve", formula: r.formula.text });
    if (setup === "burn") effects.push({ kind: "flame", color: profile?.flame ?? "#ffb347" });
    const from = solutionColor(R);
    const to = solutionColor(P);
    if (setup !== "burn" && setup !== "heat" && (from || to)) effects.push({ kind: "solution-color", from, to });
  }
  if (thermo.dH !== null && Math.abs(thermo.dH) >= 1) effects.push({ kind: "temperature", direction: thermo.dH < 0 ? 1 : -1, dH: thermo.dH });

  const gasFx = effects.find((e): e is Extract<LabEffect, { kind: "bubbles" }> => e.kind === "bubbles");
  const pptFx = effects.find((e): e is Extract<LabEffect, { kind: "precipitate" }> => e.kind === "precipitate");
  const fuel = R.find((s) => s.formula.text !== "O2");
  const dynamics = deriveDynamics({
    profileId: profile?.id,
    setup,
    reversible: eq.arrow === "reversible",
    gas: gasFx ? { formula: gasFx.gas, color: P.find((s) => s.formula.text === gasFx.gas)?.sub?.color.g ?? null } : undefined,
    precipitate: pptFx ? { formula: pptFx.formula, cls: P.find((s) => s.formula.text === pptFx.formula)?.sub?.cls } : undefined,
    deposit: effects.some((e) => e.kind === "deposit"),
    fuelIsMetal: setup === "burn" && fuel?.sub?.cls === "element-metal",
    vigor,
  });

  const vesselReagent = setup === "mix" ? 0 : setup === "metal-solution" || setup === "solid-solution" ? R.findIndex((s) => s.state === "aq" || s.state === "l") : null;

  const timeline: Record<SetupKind, [string, string, number][]> = {
    mix: [
      ["prep", "Jihozlar va reaktivlar tayyorlanadi", 1.2],
      ["pour", "Ikkinchi reaktiv stakanga quyiladi", 2.6],
      ["stir", "Shisha tayoqcha bilan aralashtiriladi", 1.6],
      ["react", "Reaksiya boradi — kuzating", 4.5],
      ["done", "Natija: mahsulotlar hosil bo‘ldi", 2],
    ],
    "metal-solution": [
      ["prep", "Jihozlar tayyorlanadi", 1.2],
      ["pour", "Eritma stakanga quyiladi", 2.2],
      ["insert", "Metall eritmaga tushiriladi", 1.6],
      ["react", "Metall sirtida reaksiya boradi", 5.5],
      ["done", "Natija", 2],
    ],
    "solid-solution": [
      ["prep", "Jihozlar tayyorlanadi", 1.2],
      ["pour", "Eritma kolbaga quyiladi", 2.2],
      ["insert", "Qattiq modda qo‘shiladi", 1.6],
      ["react", "Reaksiya boradi — kuzating", 5],
      ["done", "Natija", 2],
    ],
    heat: [
      ["prep", "Probirka shtativga mahkamlanadi", 1.2],
      ["load", "Qattiq modda probirkaga solinadi", 1.6],
      ["ignite", "Spirt lampasi yoqiladi", 1.4],
      ["react", "Qizdirish: modda parchalanadi", 5.5],
      ["done", "Natija", 2],
    ],
    burn: [
      ["prep", "Yonish moslamasi tayyorlanadi", 1.2],
      ["ignite", "Yoqilg‘i alangalantiriladi", 1.6],
      ["react", "Yonish reaksiyasi", 6],
      ["done", "Natija", 2],
    ],
    chamber: [
      ["prep", "Virtual reaktor tayyorlanadi", 1.2],
      ["load", "Reaktivlar reaktorga kiritiladi", 2],
      ["react", "Molekulalar darajasida reaksiya", 6],
      ["done", "Natija", 2],
    ],
  };
  let t = 0;
  const steps = timeline[setup].map(([id, label, d]) => {
    const dur = id === "react" ? dynamics.window : d;
    const s = { id, label, t0: t, t1: t + dur };
    t += dur;
    return s;
  });
  const react = steps.find((s) => s.id === "react")!;
  const apparatus: Record<SetupKind, string[]> = {
    mix: ["beaker", "bottle", "rod", "thermometer"],
    "metal-solution": ["beaker", "bottle", "tongs", "thermometer"],
    "solid-solution": ["flask", "bottle", "dish", "thermometer"],
    heat: ["tube", "stand", "lamp", "dish"],
    burn: ["burner", "gasjar", "stand"],
    chamber: ["chamber"],
  };
  return { setup, vesselReagent, effects, steps, duration: t, reaction: [react.t0, react.t1], apparatus: apparatus[setup], dynamics };
}

function conceptualExperiment(species: Species[]): Experiment {
  void species;
  const steps = [
    { id: "prep", label: "Konseptual model tayyorlanadi", t0: 0, t1: 1 },
    { id: "react", label: "Atomlar qayta guruhlanadi", t0: 1, t1: 7 },
    { id: "done", label: "Natija", t0: 7, t1: 9 },
  ];
  return { setup: "chamber", vesselReagent: null, effects: [], steps, duration: 9, reaction: [1, 7], apparatus: ["chamber"], dynamics: deriveDynamics({ setup: "chamber", reversible: false }) };
}

function genericObservations(exp: Experiment, species: Species[]): string[] {
  const out: string[] = [];
  for (const e of exp.effects) {
    if (e.kind === "bubbles") out.push(`${e.gas} gazi pufakchalar holida ajraladi`);
    if (e.kind === "precipitate") out.push(`${e.formula} cho‘kmaga tushadi`);
    if (e.kind === "deposit") out.push(`${e.formula} metall holida sirtga o‘tiradi`);
    if (e.kind === "residue") out.push(`Qattiq ${e.formula} qoladi`);
    if (e.kind === "dissolve") out.push(`${e.formula} asta-sekin sarflanadi`);
    if (e.kind === "flame") out.push("Yonish alangasi kuzatiladi");
    if (e.kind === "solution-color" && e.from !== e.to) out.push(e.to ? "Eritma rangi o‘zgaradi" : "Eritma rangsizlanadi");
    if (e.kind === "temperature") out.push(e.direction > 0 ? "Issiqlik ajraladi (ekzotermik)" : "Issiqlik yutiladi (endotermik)");
  }
  if (!out.length) out.push(species.some((s) => !s.sub) ? "Makroskopik kuzatuvlar uchun ma’lumot yetarli emas — faqat molekulyar model ko‘rsatiladi" : "Ko‘zga ko‘rinadigan o‘zgarish kutilmaydi");
  return out;
}

function genericExplanation(species: Species[], types: Classified[]) {
  const R = species.filter((s) => s.side === "reactant");
  const P = species.filter((s) => s.side === "product");
  const names = (l: Species[]) => l.map((s) => `${s.name} (${s.formula.text})`).join(" va ");
  return {
    what: `${names(R)} reaksiyaga kirishib, ${names(P)} hosil bo‘ladi.`,
    why: types.length ? types.map((t) => `${TYPE_UZ[t.type]}: ${t.reason}.`).join(" ") : "Bu reaksiya turini qoidalar asosida aniqlab bo‘lmadi.",
    molecular: "Reaktivlardagi kimyoviy bog‘lar uziladi, atomlar qayta guruhlanadi va mahsulotlarda yangi bog‘lar hosil bo‘ladi. Har bir element atomlari soni o‘zgarmaydi.",
    principle: "Massaning saqlanish qonuni: reaksiyadan oldin va keyin har bir element atomlari soni teng.",
  };
}

/* ---------------- stoichiometry ---------------- */

export interface YieldRow {
  id: string;
  formula: string;
  moles: number;
  grams: number;
}

/** Limiting reagent and theoretical yields from reactant masses (grams). Pure calculation. */
export function theoreticalYield(species: Species[], massesG: Record<string, number>) {
  const R = species.filter((s) => s.side === "reactant");
  const ratios = R.map((s) => {
    const m = massesG[s.id];
    if (!(m > 0) || !s.molarMass) return null;
    return { s, moles: m / s.molarMass, ratio: m / s.molarMass / s.coef };
  });
  if (ratios.some((r) => r === null)) return null;
  const valid = ratios as { s: Species; moles: number; ratio: number }[];
  const limiting = valid.reduce((a, b) => (b.ratio < a.ratio ? b : a));
  const extent = limiting.ratio;
  const products: YieldRow[] = species
    .filter((s) => s.side === "product")
    .map((s) => ({ id: s.id, formula: s.formula.text, moles: extent * s.coef, grams: extent * s.coef * s.molarMass }));
  const leftovers: YieldRow[] = valid.map((v) => ({ id: v.s.id, formula: v.s.formula.text, moles: v.moles - extent * v.s.coef, grams: (v.moles - extent * v.s.coef) * v.s.molarMass }));
  return { limiting: limiting.s.id, extent, products, leftovers };
}
