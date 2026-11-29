import { describe, expect, it } from "vitest";
import { ALL_PROFILES, analyzeEquation, EXAMPLES } from "@/lib/lab/analyze";
import { CURATED, curve, deriveDynamics, extentAt, rateAt, settledAt, type ReactionDynamics } from "@/lib/lab/dynamics";

const dyn = (eq: string) => {
  const a = analyzeEquation(eq);
  expect(a.status, eq).toBe("ok");
  return a.experiment!.dynamics;
};

describe("reaction dynamics profiles", () => {
  it("every curated entry belongs to a real reaction profile", () => {
    const ids = new Set(ALL_PROFILES.map((p) => p.id));
    for (const id of Object.keys(CURATED)) expect(ids.has(id), id).toBe(true);
  });

  it("every example reaction gets a dynamics profile with a stated real duration", () => {
    for (const e of EXAMPLES) {
      const d = dyn(e.equation);
      expect(d.realTime.length, e.id).toBeGreaterThan(3);
      expect(d.signature.length, e.id).toBeGreaterThan(20);
      expect(d.window).toBeGreaterThan(2);
    }
  });

  it("reactions do not all share one animation: several kinetic models and signatures", () => {
    const ds = EXAMPLES.map((e) => dyn(e.equation));
    expect(new Set(ds.map((d) => d.model)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(ds.map((d) => d.signature)).size).toBe(ds.length);
  });

  it("extent is monotone, starts at 0 and ends at 1 (or ξ_eq for equilibria)", () => {
    for (const [id, c] of Object.entries(CURATED)) {
      const d = { source: "curated", ...c } as ReactionDynamics;
      let prev = -1;
      for (const [, xi] of curve(d, 100)) {
        expect(xi, id).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = xi;
      }
      expect(extentAt(d, 0)).toBe(0);
      expect(extentAt(d, 1), id).toBeCloseTo(d.model === "equilibrium" ? d.xiEq! * (1 - Math.exp(-d.k)) : 1, 2);
    }
  });

  it("ionic reactions are practically complete at once; dissolution slows down; decomposition waits for its onset", () => {
    const neut = dyn("HCl + NaOH -> NaCl + H2O");
    expect(neut.model).toBe("instant");
    expect(extentAt(neut, 0.1)).toBeGreaterThan(0.95);

    const zn = dyn("Zn + 2HCl -> ZnCl2 + H2");
    expect(zn.model).toBe("shrinking-core");
    expect(rateAt(zn, 0.2)).toBeGreaterThan(rateAt(zn, 0.8)); // smaller granule → slower

    const lime = dyn("CaCO3 -> CaO + CO2");
    expect(lime.model).toBe("thermal-onset");
    expect(extentAt(lime, (lime.onset ?? 0.3) * 0.9)).toBe(0);
    expect(extentAt(lime, 0.9)).toBeGreaterThan(0.5);
  });

  it("equilibria stop short of completion: Haber ≈ 18 %, contact process ≈ 97 %", () => {
    const haber = dyn("N2 + 3H2 <=> 2NH3");
    const so3 = dyn("2SO2 + O2 <=> 2SO3");
    expect(extentAt(haber, 1)).toBeLessThan(0.2);
    expect(extentAt(so3, 1)).toBeGreaterThan(0.9);
  });

  it("precipitate textures match the chemistry", () => {
    expect(dyn("AgNO3 + NaCl -> AgCl + NaNO3").precipitate?.texture).toBe("curdy");
    expect(dyn("BaCl2 + Na2SO4 -> BaSO4 + 2NaCl").precipitate?.texture).toBe("fine");
    expect(dyn("CuSO4 + 2NaOH -> Cu(OH)2 + Na2SO4").precipitate?.texture).toBe("gelatinous");
    // fine BaSO4 settles more slowly than curdy AgCl
    const agcl = dyn("AgNO3 + NaCl -> AgCl + NaNO3");
    const baso4 = dyn("BaCl2 + Na2SO4 -> BaSO4 + 2NaCl");
    expect(settledAt(agcl, 0.6)).toBeGreaterThan(settledAt(baso4, 0.6));
  });

  it("gas signatures: H₂ fine bubbles from the metal, CO₂ large bubbles and foam, O₂ on the catalyst", () => {
    const zn = dyn("Zn + 2HCl -> ZnCl2 + H2");
    const marble = dyn("CaCO3 + 2HCl -> CaCl2 + H2O + CO2");
    const perox = dyn("2H2O2 ->[MnO2] 2H2O + O2");
    expect(zn.gas?.site).toBe("metal");
    expect(marble.gas!.size[1]).toBeGreaterThan(zn.gas!.size[1]);
    expect(perox.gas?.site).toBe("catalyst");
    expect(perox.gas!.foam).toBeGreaterThan(zn.gas!.foam);
  });

  it("derived profiles cover reactions without a curated entry", () => {
    const d = deriveDynamics({ setup: "mix", reversible: false, precipitate: { formula: "AgBr" } });
    expect(d.source).toBe("derived");
    expect(d.precipitate?.texture).toBe("curdy");
    expect(deriveDynamics({ setup: "chamber", reversible: true }).model).toBe("equilibrium");
  });

  it("rate is normalised to [0, 1]", () => {
    for (const e of EXAMPLES) {
      const d = dyn(e.equation);
      for (let u = 0; u <= 1; u += 0.05) {
        const r = rateAt(d, u);
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(1);
      }
    }
  });
});
