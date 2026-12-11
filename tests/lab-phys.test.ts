import { describe, expect, it } from "vitest";
import { bounceSeries, buoyancy, collision, rollingRace, dcCircuit, fresnel, gasProcess, incline, pendulum, PHYS_EXPERIMENTS, projectile, rcCircuit, springMass, standingWave, thinLens } from "@/lib/lab/phys/models";
import { defaults } from "@/lib/lab/bio/experiments";
import { anticodon, codonTable, codonToAa, HELIX_FORMS, helixGeometry, NA_TYPES, transcribe, translate } from "@/lib/lab/bio/nucleic";
import { analyzeEquation } from "@/lib/lab/analyze";
import { computeQuantities, MOLAR_VOLUME } from "@/lib/lab/quantities";

describe("physics models", () => {
  it("pendulum: small-angle period matches 2π√(L/g); large angle is longer", () => {
    const small = pendulum(1, 5, 0, 9.81);
    expect(small.Tmeasured!).toBeCloseTo(2.006, 2);
    const big = pendulum(1, 90, 0, 9.81);
    expect(big.Tmeasured!).toBeGreaterThan(small.Tmeasured! * 1.15); // exact: 1.180·T0
  });
  it("spring: period 2π√(m/k) and energy conservation without damping", () => {
    const r = springMass(0.5, 20, 0.1, 0);
    expect(r.T0).toBeCloseTo(0.9935, 3);
    const e = r.s.map((row) => 0.5 * 0.5 * row[2] ** 2 + 0.5 * 20 * row[1] ** 2);
    expect(Math.max(...e) - Math.min(...e)).toBeLessThan(1e-6);
  });
  it("incline: static when tanα ≤ μs, otherwise a = g(sinα − μk cosα)", () => {
    expect(incline(20, 0.4, 0.3, 9.81).stays).toBe(true);
    const r = incline(30, 0.4, 0.3, 9.81);
    expect(r.acc).toBeCloseTo(9.81 * (0.5 - 0.3 * Math.cos(Math.PI / 6)), 6);
  });
  it("projectile: vacuum range v²·sin2α/g; drag shortens it", () => {
    const v = projectile(20, 45, 0, 0, 9.81);
    expect(v.range).toBeCloseTo(40.77, 1);
    const d = projectile(20, 45, 0, 3, 9.81);
    expect(d.range).toBeLessThan(v.range * 0.7);
  });
  it("collisions conserve momentum; elastic ones conserve energy", () => {
    const e = collision(1, 1, 1, 0, 1);
    expect(e.v1f).toBeCloseTo(0, 9);
    expect(e.v2f).toBeCloseTo(1, 9);
    expect(e.lost).toBeCloseTo(0, 9);
    const p = collision(2, 1, 1, -0.5, 0);
    expect(p.p1).toBeCloseTo(p.p0, 9);
    expect(p.v1f).toBeCloseTo(p.v2f, 9);
  });
  it("buoyancy: wood floats at ρ/ρw, iron sinks", () => {
    const w = buoyancy(600, 100, 1000, 9.81);
    expect(w.floats).toBe(true);
    expect(w.fraction).toBeCloseTo(0.6, 9);
    const fe = buoyancy(7870, 100, 1000, 9.81);
    expect(fe.apparent).toBeCloseTo((7870 - 1000) * 1e-4 * 9.81, 6);
  });
  it("circuits, RC, optics, gas, waves", () => {
    const c = dcCircuit(12, 0, 10, 10, true);
    expect(c.I).toBeCloseTo(2.4, 9);
    const rc = rcCircuit(10, 10, 100, true);
    expect(rc.tau).toBeCloseTo(1, 9);
    expect(rc.pts[20][1]).toBeCloseTo(10 * (1 - Math.exp(-1)), 6);
    expect(fresnel(1.5, 1, 45).t).toBeNull(); // beyond the 41.8° critical angle
    expect(fresnel(1, 1.5, 30).t!).toBeCloseTo(19.47, 2);
    expect(fresnel(1, 1.5, 0).R).toBeCloseTo(0.04, 3);
    const lens = thinLens(10, 20, 2);
    expect(lens.di).toBeCloseTo(20, 9);
    expect(lens.m).toBeCloseTo(-1, 9);
    const iso = gasProcess(0, 1, 300, 10, 2);
    expect(iso.W).toBeCloseTo(8.314 * 300 * Math.log(2), 0);
    expect(iso.T2).toBeCloseTo(300, 6);
    const w = standingWave(1, 100, 1, 1);
    expect(w.f).toBeCloseTo(Math.sqrt(100 / 0.001) / 2, 6);
  });
  it("rolling race: a = g·sinα/(1+k) while friction allows rolling; sphere beats cylinder beats ring", () => {
    const r = rollingRace(20, 0.5, 9.81);
    const by = Object.fromEntries(r.map((x) => [x.id, x]));
    const s = Math.sin((20 * Math.PI) / 180);
    expect(by.sphere.acc).toBeCloseTo((9.81 * s) / 1.4, 9);
    expect(by.cylinder.acc).toBeCloseTo((9.81 * s) / 1.5, 9);
    expect(by.ring.acc).toBeCloseTo((9.81 * s) / 2, 9);
    expect(by.sphere.t).toBeLessThan(by.cylinder.t);
    expect(by.cylinder.t).toBeLessThan(by.ring.t);
    // energy: v² = 2gh/(1+k) at the bottom
    const h = 1.4 * s;
    expect(by.ring.v ** 2).toBeCloseTo((2 * 9.81 * h) / 2, 6);
    // box stays when tanα ≤ μ, slides otherwise
    expect(by.box.acc).toBe(0);
    expect(rollingRace(40, 0.3, 9.81).find((x) => x.id === "box")!.acc).toBeGreaterThan(0);
  });
  it("rolling race: too little friction → the ring slips (needs μ ≥ k/(1+k)·tanα)", () => {
    const r = rollingRace(40, 0.2, 9.81);
    const ring = r.find((x) => x.id === "ring")!;
    expect(ring.muNeeded).toBeCloseTo(0.5 * Math.tan((40 * Math.PI) / 180), 9);
    expect(ring.rolls).toBe(false);
    expect(ring.acc).toBeCloseTo(9.81 * (Math.sin((40 * Math.PI) / 180) - 0.2 * Math.cos((40 * Math.PI) / 180)), 9);
  });
  it("bouncing: peaks fall as h0·e^(2n) and the ball stops at t1(1+e)/(1−e)", () => {
    const b = bounceSeries(1, 0.6, 9.81, 5);
    expect(b.t1).toBeCloseTo(Math.sqrt(2 / 9.81), 9);
    expect(b.peaks[0]).toBeCloseTo(0.36, 9);
    expect(b.tRest).toBeCloseTo(b.t1 * 4, 9);
    // the sampled curve reaches the first rebound peak and never goes below the floor
    const after = b.pts.filter(([t]) => t > b.t1 && t < b.impacts[1]);
    expect(Math.max(...after.map(([, y]) => y))).toBeCloseTo(0.36, 2);
    expect(Math.min(...b.pts.map(([, y]) => y))).toBeGreaterThanOrEqual(0);
  });
  it("every physics experiment runs with defaults", () => {
    expect(PHYS_EXPERIMENTS).toHaveLength(14);
    for (const e of PHYS_EXPERIMENTS) {
      const r = e.run(defaults(e));
      expect(r.summary.length, e.id).toBeGreaterThan(0);
      for (const ch of r.charts) for (const s of ch.series) for (const [x, y] of s.points) expect(Number.isFinite(x) && Number.isFinite(y), `${e.id}:${ch.title}`).toBe(true);
    }
  });
});

describe("nucleic acids", () => {
  it("genetic code", () => {
    expect(codonToAa("AUG")).toBe("M");
    expect(codonToAa("UUU")).toBe("F");
    expect(codonToAa("UAA")).toBe("*");
    expect(codonToAa("UGG")).toBe("W");
    expect(codonToAa("GGC")).toBe("G");
    expect(codonTable()).toHaveLength(64);
    expect(codonTable().filter((c) => c.aa === "*").map((c) => c.codon).sort()).toEqual(["UAA", "UAG", "UGA"]);
    expect(anticodon("AUG")).toBe("CAU");
  });
  it("transcription and translation", () => {
    expect(transcribe("ATGGCT")).toBe("AUGGCU");
    const t = translate(transcribe("CCATGGCTTTCTGGTAAGG"))!;
    expect(t.protein).toBe("MAFW");
    expect(t.stoppedBy).toBe("UAA");
    expect(translate("CCCGGG")).toBeNull();
  });
  it("helix geometry follows the measured parameters", () => {
    const b = helixGeometry(HELIX_FORMS.B, 22);
    expect(b.axisEnd[1]).toBeCloseTo(22 * 0.338, 6);
    const r = Math.hypot(b.s1[0][0], b.s1[0][2]);
    expect(r).toBeCloseTo(0.9, 6);
    // Z-DNA is left-handed: strand 1 turns the other way round the axis
    const z = helixGeometry(HELIX_FORMS.Z, 3);
    const bb = helixGeometry(HELIX_FORMS.B, 3);
    const cross = (g: ReturnType<typeof helixGeometry>) => g.s1[0][0] * g.s1[1][2] - g.s1[0][2] * g.s1[1][0];
    expect(Math.sign(cross(z))).toBe(-Math.sign(cross(bb)));
    expect(NA_TYPES.filter((n) => n.group === "rna").length).toBeGreaterThanOrEqual(10);
    expect(NA_TYPES.filter((n) => n.group === "dna").length).toBeGreaterThanOrEqual(10);
  });
});

describe("real amounts (chemistry)", () => {
  it("1 M HCl + 1 M NaOH, 50 mL each: ΔT ≈ 6.7 °C and pH 7", () => {
    const a = analyzeEquation("HCl + NaOH -> NaCl + H2O");
    const q = computeQuantities(a, {})!;
    expect(q.extent).toBeCloseTo(0.05, 9);
    expect(q.deltaT!).toBeCloseTo(6.69, 1);
    expect(q.pH!.after).toBe(7);
    expect(q.pH!.before.find((b) => b.formula === "HCl")!.pH).toBeCloseTo(0, 6);
  });
  it("zinc + acid: hydrogen volume from the limiting reagent", () => {
    const a = analyzeEquation("Zn + 2HCl -> ZnCl2 + H2");
    const q = computeQuantities(a, { r0: { kind: "solid", conc: 1, volume: 50, mass: 6.538 }, r1: { kind: "solution", conc: 1, volume: 50, mass: 0 } })!;
    expect(q.limiting).toBe("r1"); // 0.05 mol HCl < 2 × 0.1 mol Zn
    expect(q.gasLitres).toBeCloseTo(0.025 * MOLAR_VOLUME, 6);
  });
  it("precipitate mass", () => {
    const a = analyzeEquation("AgNO3 + NaCl -> AgCl + NaNO3");
    const q = computeQuantities(a, {})!;
    expect(q.precipitateGrams).toBeCloseTo(0.05 * 143.32, 1); // 1 M × 50 mL → 0.05 mol AgCl
  });
});
