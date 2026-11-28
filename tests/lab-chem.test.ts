import { describe, expect, it } from "vitest";
import { parseFormula, prettyFormula, hillKey } from "@/lib/lab/formula";
import { parseEquation, checkBalance, autoBalance, equationText } from "@/lib/lab/equation";
import { analyzeEquation, theoreticalYield, EXAMPLES, ALL_PROFILES } from "@/lib/lab/analyze";
import { SUBSTANCES } from "@/lib/lab/compounds";
import { buildMolecule, moleculeCounts } from "@/lib/lab/molecule";
import { oxidationStates, predictProducts, composeSalt } from "@/lib/lab/reactions";
import { ELEMENTS } from "@/lib/lab/elements";

describe("formula parser", () => {
  it("parses groups, hydrates, charges, states and unicode", () => {
    expect(parseFormula("Ca(OH)2").counts).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseFormula("Al2(SO4)3").counts).toEqual({ Al: 2, S: 3, O: 12 });
    expect(parseFormula("CuSO4*5H2O").counts).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
    expect(parseFormula("CuSO₄·5H₂O").counts).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
    const so4 = parseFormula("SO4^2-");
    expect([so4.charge, so4.counts]).toEqual([-2, { S: 1, O: 4 }]);
    expect(parseFormula("SO₄²⁻").charge).toBe(-2);
    expect(parseFormula("Na+").charge).toBe(1);
    expect(parseFormula("Fe^3+").charge).toBe(3);
    expect(parseFormula("NH4^+").charge).toBe(1);
    expect(parseFormula("H2O(l)").state).toBe("l");
    expect(parseFormula("NaCl(aq)").state).toBe("aq");
    expect(parseFormula("CO2↑").mark).toBe("gas");
    expect(parseFormula("AgCl↓").mark).toBe("precipitate");
    expect(parseFormula("K4[Fe(CN)6]").counts).toEqual({ K: 4, Fe: 1, C: 6, N: 6 });
  });
  it("distinguishes CO from Co and rejects bad input", () => {
    expect(parseFormula("CO").counts).toEqual({ C: 1, O: 1 });
    expect(parseFormula("Co").counts).toEqual({ Co: 1 });
    expect(() => parseFormula("Xx2")).toThrow(/element yo/);
    expect(() => parseFormula("Nacl")).toThrow(/kichik harf|element yo/);
    expect(() => parseFormula("Ca(OH2")).toThrow(/qavs/);
    expect(() => parseFormula("H0")).toThrow();
  });
  it("hill keys and pretty print", () => {
    expect(hillKey(parseFormula("CH3COOH").counts)).toBe("C2H4O2");
    expect(hillKey(parseFormula("NaCl").counts)).toBe("ClNa");
    expect(prettyFormula("SO4^2-")).toBe("SO₄²⁻");
    expect(prettyFormula("CuSO4*5H2O")).toBe("CuSO₄·5H₂O");
  });
});

describe("equation parser + balance", () => {
  const cases: [string, number[]][] = [
    ["2H2 + O2 -> 2H2O", [2, 1, 2]],
    ["HCl + NaOH -> NaCl + H2O", [1, 1, 1, 1]],
    ["AgNO3 + NaCl -> AgCl + NaNO3", [1, 1, 1, 1]],
    ["CaCO3 -> CaO + CO2", [1, 1, 1]],
    ["Fe + CuSO4 -> FeSO4 + Cu", [1, 1, 1, 1]],
  ];
  for (const [eq, coefs] of cases) {
    it(`parses and verifies ${eq}`, () => {
      const p = parseEquation(eq);
      expect([...p.reactants, ...p.products].map((t) => t.coef)).toEqual(coefs);
      expect(checkBalance(p).balanced).toBe(true);
    });
  }
  it("detects unbalanced equations and balances without touching the original", () => {
    const p = parseEquation("H2 + O2 -> H2O");
    expect(checkBalance(p).balanced).toBe(false);
    const b = autoBalance(p);
    expect(b.ok && b.equation.reactants.map((t) => t.coef)).toEqual([2, 1]);
    expect(p.reactants[0].coef).toBe(1);
    const hard = autoBalance(parseEquation("KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O"));
    expect(hard.ok && [...hard.equation.reactants, ...hard.equation.products].map((t) => t.coef)).toEqual([2, 16, 2, 2, 5, 8]);
    const c3 = autoBalance(parseEquation("C3H8 + O2 -> CO2 + H2O"));
    expect(c3.ok && equationText(c3.equation)).toBe("C3H8 + 5O2 → 3CO2 + 4H2O");
  });
  it("handles ionic equations, arrows and conditions", () => {
    const p = parseEquation("Ag+ + Cl- -> AgCl↓");
    expect(p.reactants.map((t) => t.formula.charge)).toEqual([1, -1]);
    expect(checkBalance(p).balanced).toBe(true);
    expect(checkBalance(parseEquation("Fe^3+ + Cu -> Fe^2+ + Cu^2+")).balanced).toBe(false);
    const bal = autoBalance(parseEquation("Fe^3+ + Cu -> Fe^2+ + Cu^2+"));
    expect(bal.ok && bal.equation.reactants.map((t) => t.coef)).toEqual([2, 1]);
    const r = parseEquation("N2 + 3H2 <=>[Fe, t, p] 2NH3");
    expect(r.arrow).toBe("reversible");
    expect(r.conditions.map((c) => c.kind)).toEqual(["catalyst", "heat", "pressure"]);
    expect(parseEquation("2H2O2 ->[MnO2] 2H2O + O2").conditions[0].formula).toBe("MnO2");
    expect(parseEquation("CaCO3 → CaO + CO₂").products[1].formula.counts).toEqual({ C: 1, O: 2 });
    expect(parseEquation("CaCO3 = CaO + CO2").arrow).toBe("forward");
    expect(parseEquation("H2+O2->H2O").reactants.length).toBe(2);
  });
  it("rejects invalid and incomplete input", () => {
    expect(() => parseEquation("")).toThrow();
    expect(() => parseEquation("H2 + -> H2O")).toThrow();
    expect(() => parseEquation("H2 -> -> H2O")).toThrow();
    expect(autoBalance(parseEquation("H2 -> O2")).ok).toBe(false);
  });
});

describe("analysis", () => {
  it("recognises the five reference reactions as verified with the right types", () => {
    const want: [string, string[]][] = [
      ["2H2 + O2 -> 2H2O", ["synthesis", "combustion", "redox"]],
      ["HCl + NaOH -> NaCl + H2O", ["neutralization", "double-displacement"]],
      ["AgNO3 + NaCl -> AgCl + NaNO3", ["double-displacement", "precipitation"]],
      ["CaCO3 -> CaO + CO2", ["decomposition"]],
      ["Fe + CuSO4 -> FeSO4 + Cu", ["single-displacement", "redox"]],
    ];
    for (const [eq, types] of want) {
      const a = analyzeEquation(eq);
      expect(a.status, eq).toBe("ok");
      expect(a.fidelity, eq).toBe("verified");
      expect(a.types.map((t) => t.type), eq).toEqual(types);
      expect(a.check?.balanced, eq).toBe(true);
    }
  });
  it("computes reaction enthalpy from reference data", () => {
    const a = analyzeEquation("HCl + NaOH -> NaCl + H2O");
    expect(a.thermo.dH).toBeCloseTo(-55.9, 0);
    expect(a.experiment?.effects.find((e) => e.kind === "temperature")).toMatchObject({ direction: 1 });
    const d = analyzeEquation("CaCO3 -> CaO + CO2");
    expect(d.thermo.dH).toBeCloseTo(178.5, 0);
    expect(d.experiment?.setup).toBe("heat");
  });
  it("derives visual effects from data", () => {
    const ppt = analyzeEquation("AgNO3 + NaCl -> AgCl + NaNO3");
    expect(ppt.experiment?.effects).toContainEqual({ kind: "precipitate", formula: "AgCl", color: "#f4f4f0" });
    const dep = analyzeEquation("Fe + CuSO4 -> FeSO4 + Cu");
    expect(dep.experiment?.setup).toBe("metal-solution");
    expect(dep.experiment?.effects.some((e) => e.kind === "deposit")).toBe(true);
    expect(dep.experiment?.effects.find((e) => e.kind === "solution-color")).toMatchObject({ from: "#3d8fd6", to: "#b9d9a0" });
    const gas = analyzeEquation("Zn + 2HCl -> ZnCl2 + H2");
    expect(gas.experiment?.effects.some((e) => e.kind === "bubbles" && e.gas === "H2")).toBe(true);
    expect(analyzeEquation("CH4 + 2O2 -> CO2 + 2H2O").experiment?.setup).toBe("burn");
    expect(analyzeEquation("NaHCO3 + CH3COOH -> CH3COONa + H2O + CO2").thermo.dH! > 0).toBe(true);
  });
  it("asks before balancing and never silently changes the student's equation", () => {
    const a = analyzeEquation("H2 + O2 -> H2O");
    expect(a.status).toBe("unbalanced");
    expect(a.message).toBe("Tenglama tenglashtirilmagan.");
    expect(a.suggestion && "equation" in a.suggestion && equationText(a.suggestion.equation, false)).toBe("2H2 + O2 → 2H2O");
    const b = analyzeEquation("H2 + O2 -> H2O", { useBalanced: true });
    expect(b.status).toBe("ok");
    expect(b.input).toBe("H2 + O2 -> H2O");
  });
  it("labels unknown chemistry honestly", () => {
    const a = analyzeEquation("2NaN3 -> 2Na + 3N2");
    expect(a.status).toBe("ok");
    expect(a.fidelity).toBe("conceptual");
    const b = analyzeEquation("Mg + 2HCl -> MgCl2 + H2");
    expect(b.fidelity).toBe("approximate");
    expect(b.types.map((t) => t.type)).toContain("single-displacement");
    expect(analyzeEquation("H2 + Xy -> H2Xy").status).toBe("error");
    expect(analyzeEquation("H2 -> O2").status).toBe("unbalanced");
  });
  it("predicts products only from rules and labels them", () => {
    const a = analyzeEquation("HCl + NaOH");
    expect(a.prediction?.rule).toMatch(/neytrallanish/);
    expect(a.species.filter((s) => s.side === "product").map((s) => s.formula.text).sort()).toEqual(["H2O", "NaCl"]);
    expect(analyzeEquation("Zn + HCl").species.map((s) => `${s.coef}${s.formula.text}`)).toEqual(["1Zn", "2HCl", "1ZnCl2", "1H2"]);
    expect(analyzeEquation("Cu + FeSO4").status).toBe("prediction-none");
    expect(analyzeEquation("NaCl + KNO3").status).toBe("prediction-none");
    expect(analyzeEquation("C3H8 + O2").species.find((s) => s.formula.text === "O2")?.coef).toBe(5);
    expect(predictProducts([parseFormula("BaCl2"), parseFormula("Na2SO4")])?.products).toEqual(["BaSO4", "NaCl"]);
    expect(composeSalt("Al", 3, "SO4", -2)).toBe("Al2(SO4)3");
    expect(analyzeEquation("XeF4 + H2O").status).toBe("prediction-none");
  });
  it("oxidation states", () => {
    expect(oxidationStates(parseFormula("KMnO4"))).toMatchObject({ K: 1, O: -2, Mn: 7 });
    expect(oxidationStates(parseFormula("NH4Cl"))).toMatchObject({ N: -3 });
    expect(oxidationStates(parseFormula("SO4^2-"))).toMatchObject({ S: 6 });
    expect(oxidationStates(parseFormula("Fe2O3"))).toMatchObject({ Fe: 3 });
  });
  it("stoichiometry: limiting reagent and theoretical yield", () => {
    const a = analyzeEquation("2H2 + O2 -> 2H2O");
    const y = theoreticalYield(a.species, { r0: 4, r1: 64 })!;
    expect(y.limiting).toBe("r0");
    expect(y.products[0].grams).toBeCloseTo(35.7, 0);
  });
});

describe("data integrity", () => {
  it("118 elements with masses", () => {
    expect(ELEMENTS).toHaveLength(118);
    expect(ELEMENTS.find((e) => e.symbol === "Og")?.z).toBe(118);
    expect(ELEMENTS.find((e) => e.symbol === "Fe")?.group).toBe(8);
    expect(ELEMENTS.find((e) => e.symbol === "Rn")?.group).toBe(18);
  });
  it("every substance structure matches its formula", () => {
    for (const s of SUBSTANCES) {
      const m = buildMolecule(s.smiles);
      expect(moleculeCounts(m), s.formula).toEqual(parseFormula(s.formula).counts);
      expect(m.atoms.every((a) => a.pos.every(Number.isFinite)), s.formula).toBe(true);
    }
  });
  it("VSEPR angles: water bent, CO2 linear, CH4 tetrahedral, SO2 bent", () => {
    const angle = (smiles: string) => {
      const m = buildMolecule(smiles);
      const c = m.atoms.findIndex((a) => a.degree >= 2);
      const nb = m.bonds.filter((b) => b.a === c || b.b === c).map((b) => (b.a === c ? b.b : b.a));
      const v = (i: number) => m.atoms[i].pos.map((x, k) => x - m.atoms[c].pos[k]);
      const [a, b] = [v(nb[0]), v(nb[1])];
      const dot = a.reduce((s, x, k) => s + x * b[k], 0);
      return (Math.acos(dot / Math.hypot(...a) / Math.hypot(...b)) * 180) / Math.PI;
    };
    expect(angle("O")).toBeCloseTo(109.47, 0);
    expect(angle("O=C=O")).toBeCloseTo(180, 0);
    expect(angle("C")).toBeCloseTo(109.47, 0);
    expect(angle("O=S=O")).toBeCloseTo(120, 0);
  });
  it("every profile equation is balanced and verified", () => {
    for (const p of ALL_PROFILES) {
      expect(checkBalance(parseEquation(p.equation)).balanced, p.id).toBe(true);
      const a = analyzeEquation(p.equation);
      expect(a.status, p.id).toBe("ok");
      expect(a.fidelity, p.id).toBe("verified");
    }
    for (const e of EXAMPLES) expect(analyzeEquation(e.equation).fidelity, e.id).toBe("verified");
  });
});
