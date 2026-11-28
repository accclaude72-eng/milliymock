import { describe, expect, it } from "vitest";
import { complement, gcContent, meltingTemp, meselsonStahl, cleanSequence, hydrogenBonds } from "@/lib/lab/bio/dna";
import { EXPERIMENTS, defaults, diffusionCoef, mitosisDNA, meiosisDNA, osmosisSim, selection, tempFactor, naclOsm, sampleAt } from "@/lib/lab/bio/experiments";
import { ORGANELLES, organellesOf, compareCells } from "@/lib/lab/bio/cells";
import { ORGANS, SYSTEMS, BRAIN_PARTS } from "@/lib/lab/bio/anatomy";
import { OBJECTIVES, fieldOfView, resolution, depthOfField, blurRadius, SAMPLES, shapesInView } from "@/lib/lab/bio/microscope";

describe("DNA", () => {
  it("complement, GC, H-bonds, Tm", () => {
    expect(complement("ATGC")).toBe("TACG");
    expect(gcContent("GGCC")).toBe(1);
    expect(hydrogenBonds("AG")).toBe(5);
    expect(meltingTemp("ATGC")).toBe(12); // Wallace rule
    expect(cleanSequence("at gx-c1").seq).toBe("ATGC");
    expect(cleanSequence("ATGX").bad).toEqual(["X"]);
  });
  it("Meselson–Stahl fractions", () => {
    expect(meselsonStahl(1, "semiconservative")).toEqual({ heavy: 0, hybrid: 1, light: 0 });
    expect(meselsonStahl(2, "semiconservative")).toEqual({ heavy: 0, hybrid: 0.5, light: 0.5 });
    expect(meselsonStahl(1, "conservative")).toEqual({ heavy: 0.5, hybrid: 0, light: 0.5 });
  });
});

describe("biology models", () => {
  it("osmosis direction follows tonicity; RBC lyses in strongly hypotonic, plant wall prevents it", () => {
    expect(naclOsm(0.9)).toBeCloseTo(0.286, 2);
    expect(osmosisSim(0.9, 1, false).final).toBeCloseTo(1, 2);
    expect(osmosisSim(2, 1, false).final).toBeLessThan(0.9);
    expect(osmosisSim(0.1, 1, false).lysedAt).not.toBeNull();
    const plant = osmosisSim(0.1, 1, true);
    expect(plant.lysedAt).toBeNull();
    expect(plant.final).toBeLessThanOrEqual(1.05);
  });
  it("diffusion: glucose D at 25 °C, faster when warmer, slower for big molecules", () => {
    expect(diffusionCoef(180, 25)).toBeCloseTo(6.7e-10, 12);
    expect(diffusionCoef(180, 37)).toBeGreaterThan(diffusionCoef(180, 25));
    expect(diffusionCoef(66500, 25)).toBeLessThan(diffusionCoef(180, 25) / 5);
  });
  it("temperature factor peaks at the optimum and is zero past denaturation", () => {
    expect(tempFactor(37, 37, 70)).toBe(1);
    expect(tempFactor(27, 37, 70)).toBeCloseTo(0.5, 5);
    expect(tempFactor(75, 37, 70)).toBe(0);
  });
  it("photosynthesis is limited by the scarcest factor", () => {
    const e = EXPERIMENTS.find((x) => x.id === "photosynthesis")!;
    const dark = e.run({ light: 0, co2: 100, temp: 25 });
    expect(dark.summary[0].value.startsWith("0")).toBe(true);
    const lowCo2 = e.run({ light: 1500, co2: 2, temp: 25 });
    expect(lowCo2.summary[1].value).toBe("CO₂");
    const lowLight = e.run({ light: 50, co2: 100, temp: 25 });
    expect(lowLight.summary[1].value).toBe("yorug‘lik");
  });
  it("cell division DNA content", () => {
    expect(mitosisDNA(0.05)).toBe(2);
    expect(mitosisDNA(0.5)).toBe(4);
    expect(mitosisDNA(0.95)).toBe(2);
    expect(meiosisDNA(0.3)).toBe(4);
    expect(meiosisDNA(0.6)).toBe(2);
    expect(meiosisDNA(0.95)).toBe(1);
  });
  it("selection: no selection keeps HWE; selection against light raises the dark phenotype", () => {
    const none = selection(0.3, 0, 50);
    expect(none[50].p).toBeCloseTo(0.3, 10);
    const s = selection(0.05, 0.2, 60);
    expect(s[60].dark).toBeGreaterThan(s[0].dark + 0.5);
    const rev = selection(0.9, -0.2, 60);
    expect(rev[60].p).toBeLessThan(0.9);
  });
  it("every experiment runs with default parameters and returns finite charts", () => {
    for (const e of EXPERIMENTS) {
      const r = e.run(defaults(e), e.text?.value);
      expect(r.observations.length, e.id).toBeGreaterThan(0);
      for (const c of r.charts) for (const s of c.series) for (const [x, y] of s.points) expect(Number.isFinite(x) && Number.isFinite(y), `${e.id}:${c.title}`).toBe(true);
    }
    expect(EXPERIMENTS).toHaveLength(12);
  });
  it("transport: passive equilibrates, active exceeds outside with ATP", () => {
    const e = EXPERIMENTS.find((x) => x.id === "transport")!;
    const r = e.run({ out: 20, carriers: 1, atp: 5 });
    const v = r.viz as { ci1: number; ci3: number };
    expect(v.ci1).toBeLessThanOrEqual(20);
    expect(v.ci3).toBeGreaterThan(20);
    const noAtp = e.run({ out: 20, carriers: 1, atp: 0 }).viz as { ci3: number };
    expect(noAtp.ci3).toBe(0);
  });
  it("sampleAt interpolates", () => {
    expect(sampleAt([[0, 0], [10, 10]], 5)).toBe(5);
  });
});

describe("biology data", () => {
  it("cells: unique ids, plant has chloroplast, animal has no wall, bacteria no nucleus", () => {
    expect(new Set(ORGANELLES.map((o) => o.id)).size).toBe(ORGANELLES.length);
    expect(organellesOf("plant").some((o) => o.id === "chloroplast")).toBe(true);
    expect(organellesOf("animal").some((o) => o.id === "cell-wall")).toBe(false);
    expect(organellesOf("bacteria").some((o) => o.id === "nucleus")).toBe(false);
    expect(compareCells("animal", "plant").find((r) => r.id === "vacuole")).toMatchObject({ a: false, b: true });
  });
  it("anatomy covers all eight systems", () => {
    for (const s of SYSTEMS) expect(ORGANS.some((o) => o.system === s.id), s.id).toBe(true);
    expect(new Set(ORGANS.map((o) => o.id)).size).toBe(ORGANS.length);
    expect(BRAIN_PARTS.length).toBeGreaterThanOrEqual(10);
  });
  it("microscope optics", () => {
    expect(fieldOfView(OBJECTIVES[2])).toBe(450);
    expect(resolution(OBJECTIVES[3])).toBeCloseTo(0.22, 2);
    expect(depthOfField(OBJECTIVES[0])).toBeGreaterThan(depthOfField(OBJECTIVES[2]));
    expect(blurRadius(OBJECTIVES[2], 0)).toBe(0);
    expect(blurRadius(OBJECTIVES[2], 20)).toBeGreaterThan(10);
  });
  it("specimens are deterministic and seamless", () => {
    for (const s of SAMPLES) {
      const a = shapesInView(s, 0, 0, 100);
      const b = shapesInView(s, 0, 0, 100);
      expect(a, s.id).toEqual(b);
    }
  });
});
