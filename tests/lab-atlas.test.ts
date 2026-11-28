import { describe, expect, it } from "vitest";
import { ANALYTES, equivalenceVolume, indicatorSuitable, INDICATORS, keyPoints, pHAt } from "@/lib/lab/titration";
import { punnett, ratio, sample, TRAITS } from "@/lib/lab/bio/genetics";
import { innerRadiusAt, levelForVolume, wallProfile, BEAKER_250, ERLENMEYER_250 } from "@/components/lab/glass";

const A = (id: string) => ANALYTES.find((a) => a.id === id)!;
const T = (id: string) => TRAITS.find((t) => t.id === id)!;

describe("titration (charge balance)", () => {
  it("strong acid / strong base: pH 1 → 7 at equivalence", () => {
    const s = { analyte: A("hcl"), ca: 0.1, va: 25, ct: 0.1 };
    expect(pHAt(s, 0)).toBeCloseTo(1, 3);
    expect(equivalenceVolume(s)).toBeCloseTo(25, 9);
    expect(pHAt(s, 25)).toBeCloseTo(7, 3);
    // 12.5 mL: 1.25 mmol HCl left in 37.5 mL
    expect(pHAt(s, 12.5)).toBeCloseTo(-Math.log10(1.25 / 37.5), 3);
  });
  it("acetic acid: pH(start) ≈ 2.88, half-equivalence = pKa, equivalence ≈ 8.72", () => {
    const k = keyPoints({ analyte: A("acetic"), ca: 0.1, va: 25, ct: 0.1 });
    expect(k.pH0).toBeCloseTo(2.88, 1);
    expect(k.pHhalf).toBeCloseTo(-Math.log10(1.75e-5), 2);
    expect(k.pHeq).toBeCloseTo(8.72, 1);
  });
  it("ammonia with HCl: acidic equivalence point", () => {
    const k = keyPoints({ analyte: A("nh3"), ca: 0.1, va: 25, ct: 0.1 });
    expect(k.pHeq).toBeLessThan(7);
    expect(k.pHeq).toBeCloseTo(5.28, 1);
  });
  it("indicator suitability", () => {
    const weak = { analyte: A("acetic"), ca: 0.1, va: 25, ct: 0.1 };
    expect(indicatorSuitable(weak, INDICATORS.find((i) => i.id === "phenolphthalein")!)).toBe(true);
    expect(indicatorSuitable(weak, INDICATORS.find((i) => i.id === "methyl-orange")!)).toBe(false);
  });
});

describe("genetics", () => {
  it("monohybrid Aa × Aa → 3 : 1 and 1 : 2 : 1", () => {
    const r = punnett({ traits: [T("pea-colour")], mother: ["Aa"], father: ["Aa"] });
    expect(ratio(r.phenotypes.map(([, p]) => p))).toBe("3 : 1");
    expect(ratio(r.genotypes.map(([, p]) => p))).toBe("2 : 1 : 1");
  });
  it("dihybrid AaBb × AaBb → 9 : 3 : 3 : 1", () => {
    const r = punnett({ traits: [T("pea-colour"), T("pea-shape")], mother: ["Aa", "Bb"], father: ["Aa", "Bb"] });
    expect(r.grid.length).toBe(4);
    expect(ratio(r.phenotypes.map(([, p]) => p))).toBe("9 : 3 : 3 : 1");
  });
  it("incomplete dominance, ABO codominance and X-linked inheritance", () => {
    const snap = punnett({ traits: [T("snapdragon")], mother: ["Rr"], father: ["Rr"] });
    expect(Object.fromEntries(snap.phenotypes)).toEqual({ pushti: 0.5, qizil: 0.25, oq: 0.25 });
    const abo = punnett({ traits: [T("abo")], mother: ["Iᴬi"], father: ["Iᴮi"] });
    expect(abo.phenotypes.map(([p]) => p).sort()).toEqual(["0 (I)", "A (II)", "AB (IV)", "B (III)"]);
    const x = punnett({ traits: [T("colourblind")], mother: ["XᴰXᵈ"], father: ["XᴰY"] });
    const ph = Object.fromEntries(x.phenotypes);
    expect(ph["♂ daltonik"]).toBeCloseTo(0.25, 9);
    expect(ph["♀ daltonik"]).toBeUndefined();
  });
  it("large samples pass the χ² test", () => {
    const r = punnett({ traits: [T("pea-colour")], mother: ["Aa"], father: ["Aa"] });
    const s = sample(r.phenotypes, 10000, 7);
    expect(s.chi).toBeLessThan(3.841);
  });
});

describe("glass geometry", () => {
  it("thick wall profile closes back to the axis", () => {
    const pts = wallProfile(BEAKER_250, 0.0015);
    expect(pts[0].x).toBe(0);
    expect(pts[pts.length - 1].x).toBe(0);
    expect(pts[pts.length - 1].y).toBeCloseTo(0.0015 * 1.5, 9);
  });
  it("volume → level: 100 mL in a 250 mL beaker sits near 2/5 of its height", () => {
    const y = levelForVolume(BEAKER_250, 0.0015, 100);
    const r = innerRadiusAt(BEAKER_250, 0.0015, 0.05);
    expect(r).toBeCloseTo(0.0335, 4);
    expect(y).toBeCloseTo(0.0022 + 100e-6 / (Math.PI * r * r), 2);
    expect(levelForVolume(ERLENMEYER_250, 0.0016, 50)).toBeLessThan(levelForVolume(ERLENMEYER_250, 0.0016, 150));
  });
});
