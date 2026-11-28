/*
 * Periodic table data for the virtual laboratory.
 * Atomic weights: IUPAC abridged standard atomic weights (2021); for elements without a standard
 * weight the mass number of the longest-lived isotope is given (flagged `estimated`).
 * Colours: Jmol/CPK convention. Covalent radii: Cordero et al. 2008. Van der Waals radii: Bondi 1964
 * (Mantina 2009 for main-group gaps). Electronegativity: Pauling scale. See SOURCES.md.
 */

export interface ElementInfo {
  z: number;
  symbol: string;
  mass: number;
  /** true when `mass` is a mass number (no stable isotopes, no standard atomic weight). */
  estimatedMass: boolean;
  uz: string;
  en: string;
  category: ElementCategory;
  group: number | null;
  period: number;
  color: string;
  covalentRadius: number;
  vdwRadius: number;
  electronegativity: number | null;
}

export type ElementCategory =
  | "alkali"
  | "alkaline-earth"
  | "transition"
  | "post-transition"
  | "metalloid"
  | "nonmetal"
  | "halogen"
  | "noble-gas"
  | "lanthanide"
  | "actinide";

export const CATEGORY_UZ: Record<ElementCategory, string> = {
  alkali: "Ishqoriy metall",
  "alkaline-earth": "Ishqoriy-yer metall",
  transition: "O‘tish metali",
  "post-transition": "Boshqa metall",
  metalloid: "Yarimmetall (metalloid)",
  nonmetal: "Metallmas",
  halogen: "Galogen",
  "noble-gas": "Inert (asl) gaz",
  lanthanide: "Lantanoid",
  actinide: "Aktinoid",
};

// symbol, mass ("[n]" = mass number), Uzbek name, English name
const RAW = `H 1.008 Vodorod Hydrogen
He 4.0026 Geliy Helium
Li 6.94 Litiy Lithium
Be 9.0122 Berilliy Beryllium
B 10.81 Bor Boron
C 12.011 Uglerod Carbon
N 14.007 Azot Nitrogen
O 15.999 Kislorod Oxygen
F 18.998 Ftor Fluorine
Ne 20.180 Neon Neon
Na 22.990 Natriy Sodium
Mg 24.305 Magniy Magnesium
Al 26.982 Alyuminiy Aluminium
Si 28.085 Kremniy Silicon
P 30.974 Fosfor Phosphorus
S 32.06 Oltingugurt Sulfur
Cl 35.45 Xlor Chlorine
Ar 39.95 Argon Argon
K 39.098 Kaliy Potassium
Ca 40.078 Kalsiy Calcium
Sc 44.956 Skandiy Scandium
Ti 47.867 Titan Titanium
V 50.942 Vanadiy Vanadium
Cr 51.996 Xrom Chromium
Mn 54.938 Marganes Manganese
Fe 55.845 Temir Iron
Co 58.933 Kobalt Cobalt
Ni 58.693 Nikel Nickel
Cu 63.546 Mis Copper
Zn 65.38 Rux Zinc
Ga 69.723 Galliy Gallium
Ge 72.630 Germaniy Germanium
As 74.922 Mishyak Arsenic
Se 78.971 Selen Selenium
Br 79.904 Brom Bromine
Kr 83.798 Kripton Krypton
Rb 85.468 Rubidiy Rubidium
Sr 87.62 Stronsiy Strontium
Y 88.906 Ittriy Yttrium
Zr 91.224 Sirkoniy Zirconium
Nb 92.906 Niobiy Niobium
Mo 95.95 Molibden Molybdenum
Tc [98] Texnetsiy Technetium
Ru 101.07 Ruteniy Ruthenium
Rh 102.91 Rodiy Rhodium
Pd 106.42 Palladiy Palladium
Ag 107.87 Kumush Silver
Cd 112.41 Kadmiy Cadmium
In 114.82 Indiy Indium
Sn 118.71 Qalay Tin
Sb 121.76 Surma Antimony
Te 127.60 Tellur Tellurium
I 126.90 Yod Iodine
Xe 131.29 Ksenon Xenon
Cs 132.91 Seziy Caesium
Ba 137.33 Bariy Barium
La 138.91 Lantan Lanthanum
Ce 140.12 Seriy Cerium
Pr 140.91 Prazeodim Praseodymium
Nd 144.24 Neodim Neodymium
Pm [145] Prometiy Promethium
Sm 150.36 Samariy Samarium
Eu 151.96 Yevropiy Europium
Gd 157.25 Gadoliniy Gadolinium
Tb 158.93 Terbiy Terbium
Dy 162.50 Disproziy Dysprosium
Ho 164.93 Golmiy Holmium
Er 167.26 Erbiy Erbium
Tm 168.93 Tuliy Thulium
Yb 173.05 Itterbiy Ytterbium
Lu 174.97 Lyutetsiy Lutetium
Hf 178.49 Gafniy Hafnium
Ta 180.95 Tantal Tantalum
W 183.84 Volfram Tungsten
Re 186.21 Reniy Rhenium
Os 190.23 Osmiy Osmium
Ir 192.22 Iridiy Iridium
Pt 195.08 Platina Platinum
Au 196.97 Oltin Gold
Hg 200.59 Simob Mercury
Tl 204.38 Talliy Thallium
Pb 207.2 Qo‘rg‘oshin Lead
Bi 208.98 Vismut Bismuth
Po [209] Poloniy Polonium
At [210] Astat Astatine
Rn [222] Radon Radon
Fr [223] Fransiy Francium
Ra [226] Radiy Radium
Ac [227] Aktiniy Actinium
Th 232.04 Toriy Thorium
Pa 231.04 Protaktiniy Protactinium
U 238.03 Uran Uranium
Np [237] Neptuniy Neptunium
Pu [244] Plutoniy Plutonium
Am [243] Ameritsiy Americium
Cm [247] Kyuriy Curium
Bk [247] Berkliy Berkelium
Cf [251] Kaliforniy Californium
Es [252] Eynshteyniy Einsteinium
Fm [257] Fermiy Fermium
Md [258] Mendeleviy Mendelevium
No [259] Nobeliy Nobelium
Lr [266] Lourensiy Lawrencium
Rf [267] Rezerfordiy Rutherfordium
Db [268] Dubniy Dubnium
Sg [269] Siborgiy Seaborgium
Bh [270] Boriy Bohrium
Hs [269] Xassiy Hassium
Mt [278] Meytneriy Meitnerium
Ds [281] Darmshtadtiy Darmstadtium
Rg [282] Rentgeniy Roentgenium
Cn [285] Kopernitsiy Copernicium
Nh [286] Nixoniy Nihonium
Fl [289] Fleroviy Flerovium
Mc [290] Moskoviy Moscovium
Lv [293] Livermoriy Livermorium
Ts [294] Tennessin Tennessine
Og [294] Oganesson Oganesson`;

// symbol: [cpk colour, covalent radius Å, vdW radius Å, Pauling EN]
const PROPS: Record<string, [string, number, number, number | null]> = {
  H: ["#ffffff", 0.31, 1.2, 2.2],
  He: ["#d9ffff", 0.28, 1.4, null],
  Li: ["#cc80ff", 1.28, 1.82, 0.98],
  Be: ["#c2ff00", 0.96, 1.53, 1.57],
  B: ["#ffb5b5", 0.84, 1.92, 2.04],
  C: ["#909090", 0.76, 1.7, 2.55],
  N: ["#3050f8", 0.71, 1.55, 3.04],
  O: ["#ff0d0d", 0.66, 1.52, 3.44],
  F: ["#90e050", 0.57, 1.47, 3.98],
  Ne: ["#b3e3f5", 0.58, 1.54, null],
  Na: ["#ab5cf2", 1.66, 2.27, 0.93],
  Mg: ["#8aff00", 1.41, 1.73, 1.31],
  Al: ["#bfa6a6", 1.21, 1.84, 1.61],
  Si: ["#f0c8a0", 1.11, 2.1, 1.9],
  P: ["#ff8000", 1.07, 1.8, 2.19],
  S: ["#ffff30", 1.05, 1.8, 2.58],
  Cl: ["#1ff01f", 1.02, 1.75, 3.16],
  Ar: ["#80d1e3", 1.06, 1.88, null],
  K: ["#8f40d4", 2.03, 2.75, 0.82],
  Ca: ["#3dff00", 1.76, 2.31, 1.0],
  Ti: ["#bfc2c7", 1.6, 2.15, 1.54],
  V: ["#a6a6ab", 1.53, 2.05, 1.63],
  Cr: ["#8a99c7", 1.39, 2.05, 1.66],
  Mn: ["#9c7ac7", 1.39, 2.05, 1.55],
  Fe: ["#e06633", 1.32, 2.0, 1.83],
  Co: ["#f090a0", 1.26, 2.0, 1.88],
  Ni: ["#50d050", 1.24, 1.63, 1.91],
  Cu: ["#c88033", 1.32, 1.4, 1.9],
  Zn: ["#7d80b0", 1.22, 1.39, 1.65],
  Br: ["#a62929", 1.2, 1.85, 2.96],
  Rb: ["#702eb0", 2.2, 3.03, 0.82],
  Sr: ["#00ff00", 1.95, 2.49, 0.95],
  Ag: ["#c0c0c0", 1.45, 1.72, 1.93],
  Sn: ["#668080", 1.39, 2.17, 1.96],
  I: ["#940094", 1.39, 1.98, 2.66],
  Cs: ["#57178f", 2.44, 3.43, 0.79],
  Ba: ["#00c900", 2.15, 2.68, 0.89],
  Pt: ["#d0d0e0", 1.36, 1.75, 2.28],
  Au: ["#ffd123", 1.36, 1.66, 2.54],
  Hg: ["#b8b8d0", 1.32, 1.55, 2.0],
  Pb: ["#575961", 1.46, 2.02, 2.33],
};

function categoryOf(z: number, symbol: string): ElementCategory {
  if (z >= 57 && z <= 71) return "lanthanide";
  if (z >= 89 && z <= 103) return "actinide";
  if (["He", "Ne", "Ar", "Kr", "Xe", "Rn", "Og"].includes(symbol)) return "noble-gas";
  if (["F", "Cl", "Br", "I", "At", "Ts"].includes(symbol)) return "halogen";
  if (["Li", "Na", "K", "Rb", "Cs", "Fr"].includes(symbol)) return "alkali";
  if (["Be", "Mg", "Ca", "Sr", "Ba", "Ra"].includes(symbol)) return "alkaline-earth";
  if (["B", "Si", "Ge", "As", "Sb", "Te"].includes(symbol)) return "metalloid";
  if (["H", "C", "N", "O", "P", "S", "Se"].includes(symbol)) return "nonmetal";
  if ((z >= 21 && z <= 30) || (z >= 39 && z <= 48) || (z >= 72 && z <= 80) || (z >= 104 && z <= 112)) return "transition";
  return "post-transition";
}

function periodOf(z: number) {
  return z <= 2 ? 1 : z <= 10 ? 2 : z <= 18 ? 3 : z <= 36 ? 4 : z <= 54 ? 5 : z <= 86 ? 6 : 7;
}

function groupOf(z: number): number | null {
  const starts = [0, 2, 10, 18, 36, 54, 86, 118];
  const p = periodOf(z);
  const pos = z - starts[p - 1]; // 1-based position in the period
  if (p === 1) return z === 1 ? 1 : 18;
  if (p <= 3) return pos <= 2 ? pos : pos + 10;
  if (p <= 5) return pos;
  // periods 6-7: positions 3..17 are the f-block (group 3 assigned to La/Ac)
  if (pos <= 2) return pos;
  if (pos === 3) return 3;
  if (pos <= 17) return null;
  return pos - 14;
}

export const ELEMENTS: ElementInfo[] = RAW.split("\n").map((line, i) => {
  const [symbol, m, uz, en] = line.split(" ");
  const z = i + 1;
  const estimatedMass = m.startsWith("[");
  const mass = Number(m.replace(/[[\]]/g, ""));
  const p = PROPS[symbol];
  const category = categoryOf(z, symbol);
  const metal = !["nonmetal", "halogen", "noble-gas"].includes(category);
  return {
    z,
    symbol,
    mass,
    estimatedMass,
    uz,
    en,
    category,
    group: groupOf(z),
    period: periodOf(z),
    color: p?.[0] ?? (metal ? "#b9b9c4" : "#ff1493"),
    covalentRadius: p?.[1] ?? (metal ? 1.5 : 1.2),
    vdwRadius: p?.[2] ?? 2.0,
    electronegativity: p?.[3] ?? null,
  };
});

export const BY_SYMBOL: Record<string, ElementInfo> = Object.fromEntries(ELEMENTS.map((e) => [e.symbol, e]));

export function element(symbol: string): ElementInfo | undefined {
  return BY_SYMBOL[symbol];
}

export function isMetal(symbol: string) {
  const c = BY_SYMBOL[symbol]?.category;
  return !!c && !["nonmetal", "halogen", "noble-gas", "metalloid"].includes(c);
}

/** Valence electrons of main-group elements (used for VSEPR lone pairs); null for d/f-block. */
export function valenceElectrons(symbol: string): number | null {
  const e = BY_SYMBOL[symbol];
  if (!e || e.group === null) return null;
  if (e.symbol === "He") return 2;
  if (e.group <= 2) return e.group;
  if (e.group >= 13) return e.group - 10;
  return null;
}
