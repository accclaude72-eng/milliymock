/*
 * Substance knowledge base. Standard enthalpies of formation ΔfH° (kJ/mol, 298.15 K) are reference
 * values from the NBS tables of chemical thermodynamic properties / CRC Handbook (see SOURCES.md).
 * Colours are qualitative appearance used for the visual simulation, not measured spectra.
 * SMILES describe the formula unit used for the 3D model (ionic solids are shown as one ion set).
 */

import { hillKey, parseFormula, type StateSymbol } from "./formula";

export type Hazard = "flammable" | "oxidizer" | "corrosive" | "toxic" | "harmful" | "environment" | "water-reactive" | "explosive-mix" | "irritant";

export const HAZARD_UZ: Record<Hazard, string> = {
  flammable: "Yonuvchan",
  oxidizer: "Oksidlovchi",
  corrosive: "O‘yuvchi (korroziv)",
  toxic: "Zaharli",
  harmful: "Zararli",
  environment: "Atrof-muhit uchun xavfli",
  "water-reactive": "Suv bilan shiddatli reaksiyaga kirishadi",
  "explosive-mix": "Havo/kislorod bilan portlovchi aralashma hosil qiladi",
  irritant: "Ta’sirlantiruvchi",
};

export type SubstanceClass = "element-metal" | "element-nonmetal" | "oxide" | "acid" | "base" | "salt" | "water" | "organic" | "peroxide";

export const CLASS_UZ: Record<SubstanceClass, string> = {
  "element-metal": "Oddiy modda (metall)",
  "element-nonmetal": "Oddiy modda (metallmas)",
  oxide: "Oksid",
  acid: "Kislota",
  base: "Asos (gidroksid)",
  salt: "Tuz",
  water: "Suv",
  organic: "Organik modda",
  peroxide: "Peroksid",
};

/** Solubility in water at room temperature: soluble, slightly soluble, insoluble, reacts, miscible. */
export type Solubility = "s" | "sl" | "i" | "r" | "m";

export interface Substance {
  key: string;
  formula: string;
  uz: string;
  en: string;
  cls: SubstanceClass;
  std: StateSymbol;
  sol: Solubility;
  color: Partial<Record<StateSymbol, string>>;
  dHf: Partial<Record<StateSymbol, number>>;
  smiles: string;
  /** cation / anion for ionic substances (formula text + charge). */
  ions?: { cat: [string, number]; an: [string, number] };
  haz: Hazard[];
}

type Row = Omit<Substance, "key">;

const C = (formula: string, uz: string, en: string, cls: SubstanceClass, std: StateSymbol, sol: Solubility, smiles: string, dHf: Substance["dHf"], color: Substance["color"] = {}, haz: Hazard[] = [], ions?: Substance["ions"]): Row => ({
  formula,
  uz,
  en,
  cls,
  std,
  sol,
  smiles,
  dHf,
  color,
  haz,
  ions,
});

const NO3 = "[O-][N+](=O)[O-]";
const SO4 = "[O-]S(=O)(=O)[O-]";
const CO3 = "[O-]C(=O)[O-]";

const ROWS: Row[] = [
  // simple substances
  C("H2", "Vodorod", "Hydrogen", "element-nonmetal", "g", "i", "[H][H]", { g: 0 }, {}, ["flammable", "explosive-mix"]),
  C("O2", "Kislorod", "Oxygen", "element-nonmetal", "g", "sl", "O=O", { g: 0 }, {}, ["oxidizer"]),
  C("N2", "Azot", "Nitrogen", "element-nonmetal", "g", "i", "N#N", { g: 0 }),
  C("Cl2", "Xlor", "Chlorine", "element-nonmetal", "g", "sl", "ClCl", { g: 0 }, { g: "#d6e86a" }, ["toxic", "oxidizer"]),
  C("Br2", "Brom", "Bromine", "element-nonmetal", "l", "sl", "BrBr", { l: 0, g: 30.9 }, { l: "#8a2a10", aq: "#d98a2b" }, ["toxic", "corrosive"]),
  C("I2", "Yod", "Iodine", "element-nonmetal", "s", "sl", "II", { s: 0, g: 62.4 }, { s: "#3b2a4a", aq: "#b8772a" }, ["harmful"]),
  C("C", "Uglerod (grafit)", "Carbon (graphite)", "element-nonmetal", "s", "i", "[C]", { s: 0 }, { s: "#2a2a2a" }),
  C("S", "Oltingugurt", "Sulfur", "element-nonmetal", "s", "i", "[S]", { s: 0 }, { s: "#f2d22e" }),
  C("Na", "Natriy", "Sodium", "element-metal", "s", "r", "[Na]", { s: 0 }, { s: "#c9ccd1" }, ["water-reactive", "flammable"]),
  C("K", "Kaliy", "Potassium", "element-metal", "s", "r", "[K]", { s: 0 }, { s: "#c4c7cc" }, ["water-reactive", "flammable"]),
  C("Li", "Litiy", "Lithium", "element-metal", "s", "r", "[Li]", { s: 0 }, { s: "#cfd2d6" }, ["water-reactive"]),
  C("Ca", "Kalsiy", "Calcium", "element-metal", "s", "r", "[Ca]", { s: 0 }, { s: "#d9dcdf" }, ["water-reactive"]),
  C("Mg", "Magniy", "Magnesium", "element-metal", "s", "i", "[Mg]", { s: 0 }, { s: "#c7cace" }, ["flammable"]),
  C("Al", "Alyuminiy", "Aluminium", "element-metal", "s", "i", "[Al]", { s: 0 }, { s: "#c8ccd2" }),
  C("Zn", "Rux", "Zinc", "element-metal", "s", "i", "[Zn]", { s: 0 }, { s: "#a7abb3" }),
  C("Fe", "Temir", "Iron", "element-metal", "s", "i", "[Fe]", { s: 0 }, { s: "#6b6e73" }),
  C("Cu", "Mis", "Copper", "element-metal", "s", "i", "[Cu]", { s: 0 }, { s: "#b8653a" }),
  C("Ag", "Kumush", "Silver", "element-metal", "s", "i", "[Ag]", { s: 0 }, { s: "#d4d6d9" }),
  C("Pb", "Qo‘rg‘oshin", "Lead", "element-metal", "s", "i", "[Pb]", { s: 0 }, { s: "#5d6066" }, ["toxic"]),
  C("Sn", "Qalay", "Tin", "element-metal", "s", "i", "[Sn]", { s: 0 }, { s: "#b9bcc0" }),
  C("Ni", "Nikel", "Nickel", "element-metal", "s", "i", "[Ni]", { s: 0 }, { s: "#a9a99e" }),
  C("Au", "Oltin", "Gold", "element-metal", "s", "i", "[Au]", { s: 0 }, { s: "#e2b13c" }),
  // water, peroxide, oxides
  C("H2O", "Suv", "Water", "water", "l", "m", "O", { l: -285.83, g: -241.82 }),
  C("H2O2", "Vodorod peroksid", "Hydrogen peroxide", "peroxide", "l", "m", "OO", { l: -187.8, aq: -191.2 }, {}, ["oxidizer", "corrosive"]),
  C("CO2", "Uglerod(IV) oksid (karbonat angidrid)", "Carbon dioxide", "oxide", "g", "sl", "O=C=O", { g: -393.51 }),
  C("CO", "Uglerod(II) oksid (is gazi)", "Carbon monoxide", "oxide", "g", "i", "[C-]#[O+]", { g: -110.53 }, {}, ["toxic", "flammable"]),
  C("SO2", "Oltingugurt(IV) oksid", "Sulfur dioxide", "oxide", "g", "s", "O=S=O", { g: -296.83 }, {}, ["toxic"]),
  C("SO3", "Oltingugurt(VI) oksid", "Sulfur trioxide", "oxide", "g", "r", "O=S(=O)=O", { g: -395.7, l: -441.0 }, {}, ["corrosive"]),
  C("NO2", "Azot(IV) oksid", "Nitrogen dioxide", "oxide", "g", "r", "[O-][N+]=O", { g: 33.18 }, { g: "#a3471c" }, ["toxic", "oxidizer"]),
  C("CaO", "Kalsiy oksid (so‘ndirilmagan ohak)", "Calcium oxide", "oxide", "s", "r", "[Ca+2].[O-2]", { s: -634.9 }, { s: "#f2f0ea" }, ["corrosive"], { cat: ["Ca", 2], an: ["O", -2] }),
  C("MgO", "Magniy oksid", "Magnesium oxide", "oxide", "s", "i", "[Mg+2].[O-2]", { s: -601.6 }, { s: "#f4f4f2" }, [], { cat: ["Mg", 2], an: ["O", -2] }),
  C("ZnO", "Rux oksid", "Zinc oxide", "oxide", "s", "i", "[Zn+2].[O-2]", { s: -350.5 }, { s: "#f6f6f2" }, [], { cat: ["Zn", 2], an: ["O", -2] }),
  C("CuO", "Mis(II) oksid", "Copper(II) oxide", "oxide", "s", "i", "[Cu+2].[O-2]", { s: -157.3 }, { s: "#1f1d1b" }, ["harmful"], { cat: ["Cu", 2], an: ["O", -2] }),
  C("Na2O", "Natriy oksid", "Sodium oxide", "oxide", "s", "r", "[Na+].[Na+].[O-2]", { s: -414.2 }, { s: "#f4f4f2" }, ["corrosive"], { cat: ["Na", 1], an: ["O", -2] }),
  C("Fe2O3", "Temir(III) oksid", "Iron(III) oxide", "oxide", "s", "i", "[Fe+3].[Fe+3].[O-2].[O-2].[O-2]", { s: -824.2 }, { s: "#8b2e16" }, [], { cat: ["Fe", 3], an: ["O", -2] }),
  C("Al2O3", "Alyuminiy oksid", "Aluminium oxide", "oxide", "s", "i", "[Al+3].[Al+3].[O-2].[O-2].[O-2]", { s: -1675.7 }, { s: "#f4f4f2" }, [], { cat: ["Al", 3], an: ["O", -2] }),
  C("MnO2", "Marganes(IV) oksid", "Manganese dioxide", "oxide", "s", "i", "O=[Mn]=O", { s: -520.0 }, { s: "#2b2622" }, ["harmful"]),
  // acids
  C("HCl", "Xlorid kislota (vodorod xlorid)", "Hydrochloric acid", "acid", "aq", "s", "Cl", { g: -92.31, aq: -167.16 }, {}, ["corrosive"], { cat: ["H", 1], an: ["Cl", -1] }),
  C("HBr", "Bromid kislota", "Hydrobromic acid", "acid", "aq", "s", "Br", { g: -36.4, aq: -121.6 }, {}, ["corrosive"], { cat: ["H", 1], an: ["Br", -1] }),
  C("HNO3", "Nitrat kislota", "Nitric acid", "acid", "aq", "s", "O[N+](=O)[O-]", { l: -174.1, aq: -207.4 }, {}, ["corrosive", "oxidizer"], { cat: ["H", 1], an: ["NO3", -1] }),
  C("H2SO4", "Sulfat kislota", "Sulfuric acid", "acid", "aq", "s", "OS(=O)(=O)O", { l: -814.0, aq: -909.27 }, {}, ["corrosive"], { cat: ["H", 1], an: ["SO4", -2] }),
  C("H2CO3", "Karbonat kislota", "Carbonic acid", "acid", "aq", "s", "OC(=O)O", { aq: -699.65 }, {}, [], { cat: ["H", 1], an: ["CO3", -2] }),
  C("CH3COOH", "Sirka kislota", "Acetic acid", "acid", "aq", "s", "CC(=O)O", { l: -484.3, aq: -486.0 }, {}, ["corrosive", "flammable"], { cat: ["H", 1], an: ["CH3COO", -1] }),
  C("H2S", "Vodorod sulfid", "Hydrogen sulfide", "acid", "g", "sl", "S", { g: -20.6 }, {}, ["toxic", "flammable"], { cat: ["H", 1], an: ["S", -2] }),
  // bases
  C("NaOH", "Natriy gidroksid (o‘yuvchi natriy)", "Sodium hydroxide", "base", "aq", "s", "[Na+].[OH-]", { s: -425.6, aq: -470.11 }, { s: "#f6f6f4" }, ["corrosive"], { cat: ["Na", 1], an: ["OH", -1] }),
  C("KOH", "Kaliy gidroksid", "Potassium hydroxide", "base", "aq", "s", "[K+].[OH-]", { s: -424.6, aq: -482.37 }, { s: "#f6f6f4" }, ["corrosive"], { cat: ["K", 1], an: ["OH", -1] }),
  C("Ca(OH)2", "Kalsiy gidroksid (ohakli suv)", "Calcium hydroxide", "base", "aq", "sl", "[Ca+2].[OH-].[OH-]", { s: -985.2, aq: -1002.82 }, { s: "#f6f6f4" }, ["corrosive"], { cat: ["Ca", 2], an: ["OH", -1] }),
  C("Ba(OH)2", "Bariy gidroksid", "Barium hydroxide", "base", "aq", "s", "[Ba+2].[OH-].[OH-]", { aq: -998.22 }, { s: "#f6f6f4" }, ["corrosive", "toxic"], { cat: ["Ba", 2], an: ["OH", -1] }),
  C("Cu(OH)2", "Mis(II) gidroksid", "Copper(II) hydroxide", "base", "s", "i", "[Cu+2].[OH-].[OH-]", { s: -449.8 }, { s: "#4aa3df" }, ["harmful"], { cat: ["Cu", 2], an: ["OH", -1] }),
  C("Fe(OH)3", "Temir(III) gidroksid", "Iron(III) hydroxide", "base", "s", "i", "[Fe+3].[OH-].[OH-].[OH-]", { s: -823.0 }, { s: "#8a4a1f" }, [], { cat: ["Fe", 3], an: ["OH", -1] }),
  C("Fe(OH)2", "Temir(II) gidroksid", "Iron(II) hydroxide", "base", "s", "i", "[Fe+2].[OH-].[OH-]", { s: -569.0 }, { s: "#6f8f5a" }, [], { cat: ["Fe", 2], an: ["OH", -1] }),
  C("Mg(OH)2", "Magniy gidroksid", "Magnesium hydroxide", "base", "s", "i", "[Mg+2].[OH-].[OH-]", { s: -924.5 }, { s: "#f4f4f2" }, [], { cat: ["Mg", 2], an: ["OH", -1] }),
  C("Al(OH)3", "Alyuminiy gidroksid", "Aluminium hydroxide", "base", "s", "i", "[Al+3].[OH-].[OH-].[OH-]", { s: -1284 }, { s: "#f4f4f2" }, [], { cat: ["Al", 3], an: ["OH", -1] }),
  C("NH3", "Ammiak", "Ammonia", "base", "g", "s", "N", { g: -45.9, aq: -80.29 }, {}, ["toxic", "corrosive"]),
  // salts
  C("NaCl", "Natriy xlorid (osh tuzi)", "Sodium chloride", "salt", "s", "s", "[Na+].[Cl-]", { s: -411.15, aq: -407.27 }, { s: "#f8f8f6" }, [], { cat: ["Na", 1], an: ["Cl", -1] }),
  C("KCl", "Kaliy xlorid", "Potassium chloride", "salt", "s", "s", "[K+].[Cl-]", { s: -436.75, aq: -419.53 }, { s: "#f8f8f6" }, [], { cat: ["K", 1], an: ["Cl", -1] }),
  C("CaCl2", "Kalsiy xlorid", "Calcium chloride", "salt", "s", "s", "[Ca+2].[Cl-].[Cl-]", { s: -795.8, aq: -877.1 }, { s: "#f8f8f6" }, ["irritant"], { cat: ["Ca", 2], an: ["Cl", -1] }),
  C("MgCl2", "Magniy xlorid", "Magnesium chloride", "salt", "s", "s", "[Mg+2].[Cl-].[Cl-]", { s: -641.3, aq: -801.15 }, { s: "#f8f8f6" }, [], { cat: ["Mg", 2], an: ["Cl", -1] }),
  C("ZnCl2", "Rux xlorid", "Zinc chloride", "salt", "s", "s", "[Zn+2].[Cl-].[Cl-]", { s: -415.1, aq: -488.19 }, { s: "#f8f8f6" }, ["corrosive", "environment"], { cat: ["Zn", 2], an: ["Cl", -1] }),
  C("FeCl2", "Temir(II) xlorid", "Iron(II) chloride", "salt", "s", "s", "[Fe+2].[Cl-].[Cl-]", { s: -341.8, aq: -423.4 }, { aq: "#b7d29a" }, ["harmful"], { cat: ["Fe", 2], an: ["Cl", -1] }),
  C("FeCl3", "Temir(III) xlorid", "Iron(III) chloride", "salt", "s", "s", "[Fe+3].[Cl-].[Cl-].[Cl-]", { s: -399.5, aq: -550.2 }, { aq: "#c98a2b", s: "#5a3a1a" }, ["corrosive"], { cat: ["Fe", 3], an: ["Cl", -1] }),
  C("MnCl2", "Marganes(II) xlorid", "Manganese(II) chloride", "salt", "s", "s", "[Mn+2].[Cl-].[Cl-]", { s: -481.3, aq: -555.05 }, { aq: "#f3dfe4", s: "#f0c9d3" }, ["harmful"], { cat: ["Mn", 2], an: ["Cl", -1] }),
  C("CuCl2", "Mis(II) xlorid", "Copper(II) chloride", "salt", "s", "s", "[Cu+2].[Cl-].[Cl-]", { s: -220.1 }, { aq: "#3fa8a0" }, ["harmful", "environment"], { cat: ["Cu", 2], an: ["Cl", -1] }),
  C("BaCl2", "Bariy xlorid", "Barium chloride", "salt", "s", "s", "[Ba+2].[Cl-].[Cl-]", { s: -858.6, aq: -871.95 }, { s: "#f8f8f6" }, ["toxic"], { cat: ["Ba", 2], an: ["Cl", -1] }),
  C("AlCl3", "Alyuminiy xlorid", "Aluminium chloride", "salt", "s", "s", "[Al+3].[Cl-].[Cl-].[Cl-]", { s: -704.2, aq: -1033 }, { s: "#f8f8f6" }, ["corrosive"], { cat: ["Al", 3], an: ["Cl", -1] }),
  C("AgCl", "Kumush xlorid", "Silver chloride", "salt", "s", "i", "[Ag+].[Cl-]", { s: -127.07 }, { s: "#f4f4f0" }, [], { cat: ["Ag", 1], an: ["Cl", -1] }),
  C("AgBr", "Kumush bromid", "Silver bromide", "salt", "s", "i", "[Ag+].[Br-]", { s: -100.37 }, { s: "#efe7b8" }, [], { cat: ["Ag", 1], an: ["Br", -1] }),
  C("AgI", "Kumush yodid", "Silver iodide", "salt", "s", "i", "[Ag+].[I-]", { s: -61.84 }, { s: "#efe08a" }, [], { cat: ["Ag", 1], an: ["I", -1] }),
  C("KI", "Kaliy yodid", "Potassium iodide", "salt", "s", "s", "[K+].[I-]", { s: -327.9, aq: -307.57 }, { s: "#f8f8f6" }, [], { cat: ["K", 1], an: ["I", -1] }),
  C("NaBr", "Natriy bromid", "Sodium bromide", "salt", "s", "s", "[Na+].[Br-]", { s: -361.1, aq: -361.67 }, { s: "#f8f8f6" }, [], { cat: ["Na", 1], an: ["Br", -1] }),
  C("PbI2", "Qo‘rg‘oshin(II) yodid", "Lead(II) iodide", "salt", "s", "i", "[Pb+2].[I-].[I-]", { s: -175.5 }, { s: "#f2c418" }, ["toxic", "environment"], { cat: ["Pb", 2], an: ["I", -1] }),
  C("PbCl2", "Qo‘rg‘oshin(II) xlorid", "Lead(II) chloride", "salt", "s", "sl", "[Pb+2].[Cl-].[Cl-]", { s: -359.4 }, { s: "#f4f4f0" }, ["toxic", "environment"], { cat: ["Pb", 2], an: ["Cl", -1] }),
  C("AgNO3", "Kumush nitrat", "Silver nitrate", "salt", "s", "s", `[Ag+].${NO3}`, { s: -124.39, aq: -101.8 }, { s: "#f8f8f6" }, ["oxidizer", "corrosive", "environment"], { cat: ["Ag", 1], an: ["NO3", -1] }),
  C("NaNO3", "Natriy nitrat", "Sodium nitrate", "salt", "s", "s", `[Na+].${NO3}`, { s: -467.85, aq: -447.48 }, { s: "#f8f8f6" }, ["oxidizer"], { cat: ["Na", 1], an: ["NO3", -1] }),
  C("KNO3", "Kaliy nitrat (selitra)", "Potassium nitrate", "salt", "s", "s", `[K+].${NO3}`, { s: -494.63, aq: -459.74 }, { s: "#f8f8f6" }, ["oxidizer"], { cat: ["K", 1], an: ["NO3", -1] }),
  C("Pb(NO3)2", "Qo‘rg‘oshin(II) nitrat", "Lead(II) nitrate", "salt", "s", "s", `[Pb+2].${NO3}.${NO3}`, { s: -451.9, aq: -416.3 }, { s: "#f8f8f6" }, ["toxic", "oxidizer", "environment"], { cat: ["Pb", 2], an: ["NO3", -1] }),
  C("Cu(NO3)2", "Mis(II) nitrat", "Copper(II) nitrate", "salt", "s", "s", `[Cu+2].${NO3}.${NO3}`, { s: -302.9, aq: -350.0 }, { aq: "#4f9be0", s: "#2f6fb0" }, ["oxidizer", "harmful", "environment"], { cat: ["Cu", 2], an: ["NO3", -1] }),
  C("Ca(NO3)2", "Kalsiy nitrat", "Calcium nitrate", "salt", "s", "s", `[Ca+2].${NO3}.${NO3}`, { s: -938.2, aq: -957.55 }, { s: "#f8f8f6" }, ["oxidizer"], { cat: ["Ca", 2], an: ["NO3", -1] }),
  C("Ba(NO3)2", "Bariy nitrat", "Barium nitrate", "salt", "s", "s", `[Ba+2].${NO3}.${NO3}`, { s: -992.07, aq: -952.36 }, { s: "#f8f8f6" }, ["toxic", "oxidizer"], { cat: ["Ba", 2], an: ["NO3", -1] }),
  C("Zn(NO3)2", "Rux nitrat", "Zinc nitrate", "salt", "s", "s", `[Zn+2].${NO3}.${NO3}`, { aq: -568.6 }, { s: "#f8f8f6" }, ["oxidizer"], { cat: ["Zn", 2], an: ["NO3", -1] }),
  C("NH4Cl", "Ammoniy xlorid (novshadil)", "Ammonium chloride", "salt", "s", "s", "[NH4+].[Cl-]", { s: -314.43, aq: -299.66 }, { s: "#f8f8f6" }, ["harmful"], { cat: ["NH4", 1], an: ["Cl", -1] }),
  C("CuSO4", "Mis(II) sulfat", "Copper(II) sulfate", "salt", "s", "s", `[Cu+2].${SO4}`, { s: -771.36, aq: -844.5 }, { aq: "#3d8fd6", s: "#d9e6ea" }, ["harmful", "environment"], { cat: ["Cu", 2], an: ["SO4", -2] }),
  C("FeSO4", "Temir(II) sulfat", "Iron(II) sulfate", "salt", "s", "s", `[Fe+2].${SO4}`, { s: -928.4, aq: -998.3 }, { aq: "#b9d9a0", s: "#bfe0b0" }, ["harmful"], { cat: ["Fe", 2], an: ["SO4", -2] }),
  C("ZnSO4", "Rux sulfat", "Zinc sulfate", "salt", "s", "s", `[Zn+2].${SO4}`, { s: -982.8, aq: -1063.2 }, { s: "#f8f8f6" }, ["harmful", "environment"], { cat: ["Zn", 2], an: ["SO4", -2] }),
  C("MgSO4", "Magniy sulfat", "Magnesium sulfate", "salt", "s", "s", `[Mg+2].${SO4}`, { s: -1284.9, aq: -1376.1 }, { s: "#f8f8f6" }, [], { cat: ["Mg", 2], an: ["SO4", -2] }),
  C("Na2SO4", "Natriy sulfat", "Sodium sulfate", "salt", "s", "s", `[Na+].[Na+].${SO4}`, { s: -1387.08, aq: -1389.5 }, { s: "#f8f8f6" }, [], { cat: ["Na", 1], an: ["SO4", -2] }),
  C("K2SO4", "Kaliy sulfat", "Potassium sulfate", "salt", "s", "s", `[K+].[K+].${SO4}`, { s: -1437.79, aq: -1414.0 }, { s: "#f8f8f6" }, [], { cat: ["K", 1], an: ["SO4", -2] }),
  C("BaSO4", "Bariy sulfat", "Barium sulfate", "salt", "s", "i", `[Ba+2].${SO4}`, { s: -1473.2 }, { s: "#f8f8f6" }, [], { cat: ["Ba", 2], an: ["SO4", -2] }),
  C("CaSO4", "Kalsiy sulfat", "Calcium sulfate", "salt", "s", "sl", `[Ca+2].${SO4}`, { s: -1434.1 }, { s: "#f8f8f6" }, [], { cat: ["Ca", 2], an: ["SO4", -2] }),
  C("PbSO4", "Qo‘rg‘oshin(II) sulfat", "Lead(II) sulfate", "salt", "s", "i", `[Pb+2].${SO4}`, { s: -919.94 }, { s: "#f8f8f6" }, ["toxic", "environment"], { cat: ["Pb", 2], an: ["SO4", -2] }),
  C("CaCO3", "Kalsiy karbonat (bo‘r, marmar)", "Calcium carbonate", "salt", "s", "i", `[Ca+2].${CO3}`, { s: -1206.9 }, { s: "#f6f4ee" }, [], { cat: ["Ca", 2], an: ["CO3", -2] }),
  C("BaCO3", "Bariy karbonat", "Barium carbonate", "salt", "s", "i", `[Ba+2].${CO3}`, { s: -1216.3 }, { s: "#f6f4ee" }, ["harmful"], { cat: ["Ba", 2], an: ["CO3", -2] }),
  C("Na2CO3", "Natriy karbonat (soda)", "Sodium carbonate", "salt", "s", "s", `[Na+].[Na+].${CO3}`, { s: -1130.68, aq: -1157.38 }, { s: "#f8f8f6" }, ["irritant"], { cat: ["Na", 1], an: ["CO3", -2] }),
  C("K2CO3", "Kaliy karbonat (potash)", "Potassium carbonate", "salt", "s", "s", `[K+].[K+].${CO3}`, { s: -1151.0, aq: -1181.9 }, { s: "#f8f8f6" }, ["irritant"], { cat: ["K", 1], an: ["CO3", -2] }),
  C("NaHCO3", "Natriy gidrokarbonat (ichimlik sodasi)", "Sodium bicarbonate", "salt", "s", "s", "[Na+].OC(=O)[O-]", { s: -950.81, aq: -932.11 }, { s: "#f8f8f6" }, [], { cat: ["Na", 1], an: ["HCO3", -1] }),
  C("CH3COONa", "Natriy atsetat", "Sodium acetate", "salt", "s", "s", "CC(=O)[O-].[Na+]", { s: -708.8, aq: -726.1 }, { s: "#f8f8f6" }, [], { cat: ["Na", 1], an: ["CH3COO", -1] }),
  C("KMnO4", "Kaliy permanganat", "Potassium permanganate", "salt", "s", "s", "[K+].[O-][Mn](=O)(=O)=O", { s: -837.2, aq: -793.8 }, { s: "#3b1450", aq: "#8e2b9c" }, ["oxidizer", "harmful", "environment"], { cat: ["K", 1], an: ["MnO4", -1] }),
  C("K2MnO4", "Kaliy manganat", "Potassium manganate", "salt", "s", "s", "[K+].[K+].[O-][Mn](=O)(=O)[O-]", { s: -1184.0 }, { s: "#1f4a2a", aq: "#1f6b3a" }, ["oxidizer"], { cat: ["K", 1], an: ["MnO4", -2] }),
  C("KClO3", "Kaliy xlorat (Bertolle tuzi)", "Potassium chlorate", "salt", "s", "s", "[K+].[O-][Cl+2]([O-])[O-]", { s: -397.73 }, { s: "#f8f8f6" }, ["oxidizer", "harmful"], { cat: ["K", 1], an: ["ClO3", -1] }),
  // organic
  C("CH4", "Metan", "Methane", "organic", "g", "i", "C", { g: -74.87 }, {}, ["flammable", "explosive-mix"]),
  C("C2H6", "Etan", "Ethane", "organic", "g", "i", "CC", { g: -84.0 }, {}, ["flammable"]),
  C("C3H8", "Propan", "Propane", "organic", "g", "i", "CCC", { g: -103.8 }, {}, ["flammable", "explosive-mix"]),
  C("C2H4", "Eten (etilen)", "Ethene", "organic", "g", "i", "C=C", { g: 52.4 }, {}, ["flammable"]),
  C("C2H2", "Etin (atsetilen)", "Ethyne", "organic", "g", "sl", "C#C", { g: 227.4 }, {}, ["flammable", "explosive-mix"]),
  C("C2H5OH", "Etanol (etil spirti)", "Ethanol", "organic", "l", "m", "CCO", { l: -277.6, g: -234.8 }, {}, ["flammable"]),
  C("CH3OH", "Metanol", "Methanol", "organic", "l", "m", "CO", { l: -239.2, g: -201.0 }, {}, ["flammable", "toxic"]),
];

export const SUBSTANCES: Substance[] = ROWS.map((r) => {
  const f = parseFormula(r.formula);
  return { ...r, key: hillKey(f.counts, f.charge) };
});

const BY_KEY = new Map<string, Substance>();
for (const s of SUBSTANCES) if (!BY_KEY.has(s.key)) BY_KEY.set(s.key, s);

export function findSubstance(counts: Record<string, number>, charge = 0): Substance | undefined {
  return BY_KEY.get(hillKey(counts, charge));
}

export function molarMass(counts: Record<string, number>, masses: (s: string) => number) {
  return Object.entries(counts).reduce((m, [el, n]) => m + masses(el) * n, 0);
}

/** State a substance is in under the reaction's conditions when the student did not say. */
export function defaultState(s: Substance, aqueous: boolean): StateSymbol {
  if (aqueous && s.std !== "g" && (s.sol === "s" || s.sol === "m") && s.cls !== "water" && s.cls !== "organic") return "aq";
  return s.std;
}
