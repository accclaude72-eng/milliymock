import { describe, expect, it } from "vitest";
import { addAtom, angle, distance, fillHydrogens, formula, fromProject, fromSmiles, functionalGroups, geometryError, geometryOf, molarMass, optimizeGeometry, PRESETS, setBond, toProject, toSmiles, validate, type SMol } from "@/lib/lab/molstudio";

const centre = (m: SMol, el: string) => m.atoms.find((a) => a.el === el)!;
const nbH = (m: SMol, id: number) => m.bonds.filter((b) => b.a === id || b.b === id).map((b) => (b.a === id ? b.b : b.a));

describe("Molecular Studio", () => {
  it("builds H2O, CO2, CH4, NH3 atom by atom with correct geometry", () => {
    // water: place O, fill hydrogens, optimise
    let w: SMol = { atoms: [], bonds: [] };
    w = addAtom(w, "O", [0, 0, 0]);
    expect(validate(w).ok).toBe(false); // O needs two bonds
    w = optimizeGeometry(fillHydrogens(w));
    expect(formula(w)).toBe("H2O");
    expect(validate(w).ok).toBe(true);
    const o = centre(w, "O");
    const [h1, h2] = nbH(w, o.id);
    expect(angle(w, h1, o.id, h2)).toBeCloseTo(104.5, 0);
    expect(distance(w, o.id, h1)).toBeCloseTo(0.97, 1);

    let co2: SMol = { atoms: [], bonds: [] };
    co2 = addAtom(co2, "C", [0, 0, 0]);
    co2 = addAtom(co2, "O", [1.2, 0, 0]);
    co2 = addAtom(co2, "O", [-1.2, 0.2, 0]);
    co2 = setBond(setBond(co2, 1, 2, 2), 1, 3, 2);
    co2 = optimizeGeometry(co2);
    expect(validate(co2).ok).toBe(true);
    expect(angle(co2, 2, 1, 3)).toBeCloseTo(180, 0);
    expect(geometryOf(co2, centre(co2, "C"))).toMatch(/chiziqli/);

    const ch4 = optimizeGeometry(fillHydrogens(addAtom({ atoms: [], bonds: [] }, "C", [0, 0, 0])));
    const c = centre(ch4, "C");
    const hs = nbH(ch4, c.id);
    expect(angle(ch4, hs[0], c.id, hs[1])).toBeCloseTo(109.5, 0);
    expect(geometryOf(ch4, c)).toMatch(/tetraedr/);

    const nh3 = optimizeGeometry(fillHydrogens(addAtom({ atoms: [], bonds: [] }, "N", [0, 0, 0])));
    const n = centre(nh3, "N");
    const nh = nbH(nh3, n.id);
    expect(angle(nh3, nh[0], n.id, nh[1])).toBeCloseTo(107, 0);
    expect(geometryOf(nh3, n)).toMatch(/piramida/);
  });

  it("changes bond types and rejects impossible structures", () => {
    let m: SMol = { atoms: [], bonds: [] };
    m = addAtom(addAtom(m, "C", [0, 0, 0]), "C", [1.5, 0, 0]);
    m = setBond(m, 1, 2, 3);
    m = fillHydrogens(m);
    expect(formula(m)).toBe("C2H2");
    // a pentavalent carbon is invalid
    let bad = addAtom({ atoms: [], bonds: [] }, "C", [0, 0, 0]);
    for (let i = 0; i < 5; i++) {
      bad = addAtom(bad, "H", [i, 1, 0]);
      bad = setBond(bad, 1, bad.atoms[bad.atoms.length - 1].id, 1);
    }
    const v = validate(bad);
    expect(v.ok).toBe(false);
    expect(v.over).toHaveLength(1);
    expect(v.messages[0]).toMatch(/mumkin emas/);
  });

  it("reads SMILES with rings and aromaticity, writes it back", () => {
    const benzene = fromSmiles("c1ccccc1");
    expect(formula(benzene)).toBe("C6H6");
    expect(validate(benzene).ok).toBe(true);
    expect(functionalGroups(benzene)).toContain("aromatik halqa");
    const cyclo = fromSmiles("C1CCCCC1");
    expect(formula(cyclo)).toBe("C6H12");
    expect(geometryError(cyclo).bondRms).toBeLessThan(0.05);
    const acid = fromSmiles("CC(=O)O");
    expect(formula(acid)).toBe("C2H4O2");
    expect(molarMass(acid)).toBeCloseTo(60.05, 1);
    expect(functionalGroups(acid)).toContain("karboksil guruh (–COOH)");
    expect(formula(fromSmiles(toSmiles(acid)))).toBe("C2H4O2");
    expect(formula(fromSmiles(toSmiles(benzene)))).toBe("C6H6");
    expect(formula(fromSmiles("[NH4+]"))).toBe("H4N⁺");
    expect(() => fromSmiles("C1CC")).toThrow(/halqa/);
    expect(() => fromSmiles("C(C")).toThrow();
    expect(() => fromSmiles("Xx")).toThrow();
  });

  it("every preset parses into a valid structure", () => {
    for (const p of PRESETS) {
      const m = fromSmiles(p.smiles);
      expect(validate(m).over, p.name).toHaveLength(0);
      expect(m.atoms.every((a) => a.pos.every(Number.isFinite)), p.name).toBe(true);
    }
  });

  it("exports and reloads a project", () => {
    const m = fromSmiles("CCO");
    const json = JSON.parse(JSON.stringify(toProject("Etanol", m)));
    const back = fromProject(json);
    expect(back.name).toBe("Etanol");
    expect(formula(back.molecule)).toBe("C2H6O");
    expect(() => fromProject({ format: "x" })).toThrow();
  });
});
