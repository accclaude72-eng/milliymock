import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APPARATUS, APPARATUS_BY_ID, CATEGORY_UZ, FOCUS_RADIUS, isFixed } from "@/components/lab/catalog";
import { CAMERA_VIEWS } from "@/components/lab/bench-scene-views";
import { BIO_APPARATUS, BIO_APPARATUS_BY_ID, BIO_CATEGORY_UZ, BIO_VIEWS } from "@/components/lab/bio/bio-bench-data";

const src = (f: string) => readFileSync(join(__dirname, "..", "src", "components", "lab", f), "utf8");

describe("ATLAS CHEM equipment catalogue", () => {
  it("ids are unique and every entry has a category, purpose and material", () => {
    const ids = APPARATUS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of APPARATUS) {
      expect(CATEGORY_UZ[a.category]).toBeTruthy();
      expect(a.use.length).toBeGreaterThan(10);
      expect(a.material).toBeTruthy();
    }
  });

  it("every selectable object in the room and on the bench has a catalogue card", () => {
    for (const file of ["chem-room.tsx", "bench-scene.tsx"]) {
      const ids = [...src(file).matchAll(/<Selectable[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
      expect(ids.length).toBeGreaterThan(5);
      for (const id of ids) expect(APPARATUS_BY_ID[id.split(":")[0]], `${file}: ${id}`).toBeTruthy();
    }
  });

  it("focus radii refer to real entries", () => {
    for (const k of Object.keys(FOCUS_RADIUS)) expect(APPARATUS_BY_ID[k], k).toBeTruthy();
  });

  it("room fixtures are fixed, bench items stay movable", () => {
    expect(isFixed("hood")).toBe(true);
    expect(isFixed("turret:1")).toBe(true);
    expect(isFixed("waste:acid")).toBe(true);
    expect(isFixed("waste")).toBe(false); // bench waste bin
    expect(isFixed("beaker")).toBe(false);
    expect(isFixed("bottle:0")).toBe(false);
  });

  it("covers the equipment groups of the directive", () => {
    const need = ["beaker", "flask", "rbflask", "condenser", "sepfunnel", "volumetric", "cylinder", "watchglass", "petri", "funnel", "balance", "spectro", "phmeter", "conductivity", "mantle", "centrifuge", "hood", "eyewash", "shower", "extinguisher", "washbottle", "spatula", "tray"];
    for (const id of need) expect(APPARATUS_BY_ID[id], id).toBeTruthy();
  });

  it("camera views target points inside the room", () => {
    for (const [k, v] of Object.entries(CAMERA_VIEWS)) {
      expect(Math.abs(v.target[0]), k).toBeLessThan(2.7);
      expect(v.target[2], k).toBeGreaterThan(-0.52);
    }
  });
});


const bioSrc = (f: string) => readFileSync(join(__dirname, "..", "src", "components", "lab", "bio", f), "utf8");

describe("ATLAS BIO equipment catalogue", () => {
  it("unique ids, valid categories, purpose text", () => {
    const ids = BIO_APPARATUS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of BIO_APPARATUS) {
      expect(BIO_CATEGORY_UZ[a.category], a.id).toBeTruthy();
      expect(a.use.length, a.id).toBeGreaterThan(10);
    }
  });

  it("every object in the biology room and on the bench has a card", () => {
    const room = [...bioSrc("bio-room.tsx").matchAll(/<Item id="([^"]+)"/g)].map((m) => m[1]);
    const bench = [...bioSrc("bio-bench.tsx").matchAll(/<Selectable id="([^"]+)"/g)].map((m) => m[1]);
    expect(room.length).toBeGreaterThan(15);
    for (const id of [...room, ...bench]) expect(BIO_APPARATUS_BY_ID[id], id).toBeTruthy();
  });

  it("covers the directive's life-science equipment", () => {
    for (const id of ["microscope", "digiscope", "micropipette", "microfuge", "pcr", "gel", "biosafety", "incubator", "autoclave", "freezer", "waterbath", "skeleton", "dnamodel", "brainmodel", "biohazard", "growshelf"]) expect(BIO_APPARATUS_BY_ID[id], id).toBeTruthy();
  });

  it("modules that a card opens exist as tabs", () => {
    const tabs = ["lab", "cell", "nucleic", "genetics", "microscope", "anatomy", "brain", "experiments"];
    for (const a of BIO_APPARATUS) if (a.opens) expect(tabs, a.id).toContain(a.opens);
  });

  it("camera views target points inside the biology room", () => {
    for (const [k, v] of Object.entries(BIO_VIEWS)) {
      expect(Math.abs(v.target[0]), k).toBeLessThan(2.7);
      expect(v.target[2], k).toBeGreaterThan(-0.47);
    }
  });
});

describe("ATLAS PHYS room", () => {
  it("every fixture in the physics room has a catalogue card", async () => {
    const { PHYS_EQUIPMENT_BY_ID } = await import("@/lib/lab/phys/equipment");
    const room = readFileSync(join(__dirname, "..", "src", "components", "lab", "phys", "phys-room.tsx"), "utf8");
    const ids = [...room.matchAll(/<Item id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    for (const id of ids) expect(PHYS_EQUIPMENT_BY_ID[id], id).toBeTruthy();
  });

  it("constants board shows the defining SI values exactly", async () => {
    const { CONSTANTS, SI_UNITS } = await import("@/lib/lab/phys/equipment");
    const by = Object.fromEntries(CONSTANTS.map((c) => [c.sym, c]));
    expect(by.c.value).toBe("299 792 458 m/s");
    expect(by.h.value).toContain("6,626 070 15");
    expect(by.e.value).toContain("1,602 176 634");
    expect(by.k_B.value).toContain("1,380 649");
    expect(by.N_A.value).toContain("6,022 140 76");
    expect(by.G.exact).toBe(false); // G is measured, not defined
    expect(SI_UNITS.map((u) => u[2])).toEqual(["m", "kg", "s", "A", "K", "mol", "cd"]);
  });
});
