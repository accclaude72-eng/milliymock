/*
 * Mendelian genetics: Punnett squares for one or two independently assorting genes, complete /
 * incomplete dominance, codominance (ABO blood groups) and X-linked inheritance. Fidelity LEVEL 2:
 * assumes independent assortment (no linkage), equal gamete viability, no mutation, large numbers.
 */

export type Mode = "complete" | "incomplete" | "abo" | "xlinked";

export interface Trait {
  id: string;
  uz: string;
  mode: Mode;
  /** allele letters: dominant first */
  alleles: string[];
  phenotype: (genotype: string, sex?: "♀" | "♂") => string;
  colour: (phenotype: string) => string;
  note: string;
}

const sortAlleles = (a: string, b: string, order: string[]) => (order.indexOf(a) <= order.indexOf(b) ? a + b : b + a);

export const TRAITS: Trait[] = [
  {
    id: "pea-colour",
    uz: "No‘xat urug‘i rangi (Mendel)",
    mode: "complete",
    alleles: ["A", "a"],
    phenotype: (g) => (g.includes("A") ? "sariq" : "yashil"),
    colour: (p) => (p === "sariq" ? "#f2c94c" : "#6fbf4a"),
    note: "To‘liq dominantlik: A (sariq) a (yashil) ustidan ustun.",
  },
  {
    id: "pea-shape",
    uz: "No‘xat urug‘i shakli (Mendel)",
    mode: "complete",
    alleles: ["B", "b"],
    phenotype: (g) => (g.includes("B") ? "silliq" : "burishgan"),
    colour: (p) => (p === "silliq" ? "#d9b68c" : "#a1785a"),
    note: "To‘liq dominantlik: B (silliq) b (burishgan) ustidan ustun.",
  },
  {
    id: "snapdragon",
    uz: "Arslonog‘iz guli rangi",
    mode: "incomplete",
    alleles: ["R", "r"],
    phenotype: (g) => (g === "RR" ? "qizil" : g === "rr" ? "oq" : "pushti"),
    colour: (p) => ({ qizil: "#d62839", pushti: "#f4a6b4", oq: "#f8fafc" })[p] ?? "#ccc",
    note: "Chala dominantlik: geterozigota oraliq (pushti) belgiga ega.",
  },
  {
    id: "abo",
    uz: "AB0 qon guruhi",
    mode: "abo",
    alleles: ["Iᴬ", "Iᴮ", "i"],
    phenotype: (g) => {
      const a = g.includes("Iᴬ");
      const b = g.includes("Iᴮ");
      return a && b ? "AB (IV)" : a ? "A (II)" : b ? "B (III)" : "0 (I)";
    },
    colour: (p) => ({ "A (II)": "#ef4444", "B (III)": "#3b82f6", "AB (IV)": "#a855f7", "0 (I)": "#9ca3af" })[p] ?? "#ccc",
    note: "Kodominantlik: Iᴬ va Iᴮ ikkalasi ham namoyon bo‘ladi; i retsessiv.",
  },
  {
    id: "colourblind",
    uz: "Daltonizm (X ga bog‘langan)",
    mode: "xlinked",
    alleles: ["Xᴰ", "Xᵈ", "Y"],
    phenotype: (g, sex) => {
      if (sex === "♂") return g.includes("Xᵈ") ? "♂ daltonik" : "♂ sog‘lom";
      return g === "XᵈXᵈ" ? "♀ daltonik" : g.includes("Xᵈ") ? "♀ tashuvchi" : "♀ sog‘lom";
    },
    colour: (p) => (p.includes("daltonik") ? "#ef4444" : p.includes("tashuvchi") ? "#f59e0b" : "#22c55e"),
    note: "Retsessiv gen X xromosomada: o‘g‘il bolalar onadan olgan bitta X bilan belgi namoyon qiladi.",
  },
];

/** Gametes of a genotype for one gene, e.g. "Aa" → ["A","a"]. Multi-char alleles supported. */
export function splitGenotype(g: string, alleles: string[]): [string, string] {
  for (const a of alleles) if (g.startsWith(a)) return [a, g.slice(a.length)];
  return [g.slice(0, 1), g.slice(1)];
}

export function genotypesOf(t: Trait, sex?: "♀" | "♂"): string[] {
  if (t.mode === "xlinked") return sex === "♂" ? ["XᴰY", "XᵈY"] : ["XᴰXᴰ", "XᴰXᵈ", "XᵈXᵈ"];
  const al = t.alleles;
  const out: string[] = [];
  for (let i = 0; i < al.length; i++) for (let j = i; j < al.length; j++) out.push(sortAlleles(al[i], al[j], al));
  return out;
}

export interface Cross {
  traits: Trait[];
  mother: string[]; // genotype per trait
  father: string[];
}

export interface Cell {
  genotype: string[];
  sex?: "♀" | "♂";
  phenotype: string;
}

/** Gametes of a parent across all genes (independent assortment). */
export function gametes(traits: Trait[], genotype: string[]) {
  let out: string[][] = [[]];
  traits.forEach((t, k) => {
    const [x, y] = splitGenotype(genotype[k], t.alleles);
    const opts = x === y ? [x] : [x, y];
    out = out.flatMap((g) => opts.map((o) => [...g, o]));
  });
  // keep duplicates collapsed but remember multiplicity for probabilities
  const map = new Map<string, { g: string[]; n: number }>();
  for (const g of out) {
    const key = g.join("|");
    map.set(key, { g, n: (map.get(key)?.n ?? 0) + 1 });
  }
  const total = out.length;
  return [...map.values()].map((v) => ({ alleles: v.g, p: v.n / total }));
}

export function punnett(c: Cross) {
  const mg = gametes(c.traits, c.mother);
  const fg = gametes(c.traits, c.father);
  const grid: (Cell & { p: number })[][] = mg.map((m) =>
    fg.map((f) => {
      const genotype = c.traits.map((t, k) => (t.mode === "xlinked" ? (f.alleles[k] === "Y" ? m.alleles[k] + "Y" : sortAlleles(m.alleles[k], f.alleles[k], t.alleles)) : sortAlleles(m.alleles[k], f.alleles[k], t.alleles)));
      const sex = c.traits.some((t) => t.mode === "xlinked") ? (f.alleles[c.traits.findIndex((t) => t.mode === "xlinked")] === "Y" ? "♂" : "♀") : undefined;
      const phenotype = c.traits.map((t, k) => t.phenotype(genotype[k], sex)).join(", ");
      return { genotype, sex, phenotype, p: m.p * f.p };
    }),
  );
  const geno = new Map<string, number>();
  const pheno = new Map<string, number>();
  for (const row of grid)
    for (const cell of row) {
      const g = cell.genotype.join(" ");
      geno.set(g, (geno.get(g) ?? 0) + cell.p);
      pheno.set(cell.phenotype, (pheno.get(cell.phenotype) ?? 0) + cell.p);
    }
  return { mg, fg, grid, genotypes: [...geno.entries()].sort((a, b) => b[1] - a[1]), phenotypes: [...pheno.entries()].sort((a, b) => b[1] - a[1]) };
}

/** Simplest integer ratio of probabilities (e.g. 9:3:3:1). */
export function ratio(ps: number[]) {
  const min = Math.min(...ps.filter((p) => p > 0));
  const r = ps.map((p) => Math.round((p / min) * 1000) / 1000);
  return r.every((x) => Math.abs(x - Math.round(x)) < 1e-6) ? r.map(Math.round).join(" : ") : ps.map((p) => `${(p * 100).toFixed(1)} %`).join(" : ");
}

/** Random sample of n offspring (seeded) — shows chance deviation from the expected ratio. */
export function sample(phenotypes: [string, number][], n: number, seed: number) {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const counts = new Map(phenotypes.map(([p]) => [p, 0]));
  for (let i = 0; i < n; i++) {
    let r = rnd();
    for (const [p, q] of phenotypes) {
      if ((r -= q) <= 0) {
        counts.set(p, (counts.get(p) ?? 0) + 1);
        break;
      }
    }
  }
  // chi-square goodness of fit
  let chi = 0;
  for (const [p, q] of phenotypes) {
    const e = q * n;
    chi += ((counts.get(p)! - e) ** 2) / e;
  }
  return { counts, chi, df: phenotypes.length - 1 };
}

/** 5 % critical values of χ² for 1–8 degrees of freedom. */
export const CHI_CRIT = [0, 3.841, 5.991, 7.815, 9.488, 11.07, 12.592, 14.067, 15.507];
