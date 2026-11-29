import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { classifyQuery, conformerFrom2d, fuzzyNames, isValidCas, loadCompound, macroRef, resolve, transferAromaticity, type Fetcher } from "@/lib/lab/chem/resolver";
import { elementCounts, hill, parseFormulaCounts, parsePdb, parseSdf, sameCounts, validateStructure, validationOk } from "@/lib/lab/chem/structure";

// Real records saved from PubChem PUG REST and RCSB (see tests/fixtures/chem)
const fx = (n: string) => readFileSync(join(__dirname, "fixtures", "chem", n), "utf8");

describe("query classification", () => {
  it.each([
    ["caffeine", "name"],
    ["2519", "cid"],
    ["CID 2244", "cid"],
    ["58-08-2", "cas"],
    ["InChI=1S/H2O/h1H2", "inchi"],
    ["RYYVLZVUVIJVGH-UHFFFAOYSA-N", "inchikey"],
    ["CC(=O)O", "smiles"],
    ["c1ccccc1O", "smiles"],
    ["C2H6O", "formula"],
    ["4HHB", "pdb"],
    ["1bna", "pdb"],
  ])("%s → %s", (q, kind) => expect(classifyQuery(q).kind).toBe(kind));

  it("translates Uzbek names to PubChem synonyms but keeps the original", () => {
    const c = classifyQuery("Sirka kislota");
    expect(c).toMatchObject({ kind: "name", value: "acetic acid", translatedFrom: "Sirka kislota" });
  });
  it("validates CAS check digits", () => {
    expect(isValidCas("58-08-2")).toBe(true); // caffeine
    expect(isValidCas("50-78-2")).toBe(true); // aspirin
    expect(isValidCas("58-08-3")).toBe(false);
  });
  it("maps macromolecule names to citable PDB entries", () => {
    // 1.25 Å structure first (the 1984 4HHB entry has heme geometry outliers), 4HHB still offered
    expect(macroRef("Hemoglobin")?.pdb).toBe("2DN2");
    expect(macroRef("Hemoglobin")?.also).toContain("4HHB");
    expect(macroRef("DNK")?.pdb).toBe("1BNA");
    expect(macroRef("water")).toBeUndefined();
  });
});

describe("SDF parsing and validation", () => {
  it("caffeine 3D conformer: 24 atoms, 25 bonds, formula and valence pass", () => {
    const s = parseSdf(fx("caffeine_3d.sdf"));
    expect(s.dim).toBe(3);
    expect(s.atoms).toHaveLength(24);
    expect(s.bonds).toHaveLength(25);
    expect(hill(elementCounts(s.atoms))).toBe("C8H10N4O2");
    const checks = validateStructure(s, { formula: "C8H10N4O2", charge: 0 });
    expect(validationOk(checks)).toBe(true);
    expect(checks.find((c) => c.id === "bondlen")?.status).toBe("pass");
    expect(checks.find((c) => c.id === "clash")?.status).toBe("pass");
  });
  it("acetate: M  CHG charge is read and matches the record charge", () => {
    const s = parseSdf(fx("acetate_3d.sdf"));
    expect(s.atoms.reduce((t, a) => t + a.charge, 0)).toBe(-1);
    expect(validationOk(validateStructure(s, { formula: "C2H3O2-", charge: -1 }))).toBe(true);
    expect(validationOk(validateStructure(s, { formula: "C2H3O2-", charge: 0 }))).toBe(false);
  });
  it("detects a formula mismatch instead of accepting a wrong structure", () => {
    const s = parseSdf(fx("caffeine_3d.sdf"));
    const c = validateStructure(s, { formula: "C8H11N4O2", charge: 0 });
    expect(c.find((x) => x.id === "formula")?.status).toBe("fail");
  });
  it("benzene: aromaticity comes from the 2D annotations onto the 3D bonds", () => {
    const s3 = parseSdf(fx("benzene_3d.sdf"));
    const s2 = parseSdf(fx("benzene_2d.sdf"));
    expect(s2.bonds.filter((b) => b.aromatic)).toHaveLength(6);
    expect(s3.bonds.filter((b) => b.aromatic)).toHaveLength(0);
    // planar molecule (all z = 0) in a genuine 3D record is still 3D (header line says "3D")
    expect(s3.dim).toBe(3);
    expect(s2.dim).toBe(2);
    transferAromaticity(s2, s3);
    expect(s3.bonds.filter((b) => b.aromatic)).toHaveLength(6);
  });
  it("NaCl: two ions, no bonds, valence rule accepts free ions", () => {
    const s = parseSdf(fx("nacl_2d.sdf"));
    expect(s.dim).toBe(2);
    expect(s.bonds).toHaveLength(0);
    const c = validateStructure(s, { formula: "ClNa", charge: 0 });
    expect(c.find((x) => x.id === "valence")?.status).toBe("pass");
    expect(c.find((x) => x.id === "formula")?.status).toBe("pass");
  });
  it("rejects broken files", () => {
    expect(() => parseSdf("garbage")).toThrow();
    expect(() => parseSdf("x\n\n\n  1  1  0  0  0  0            999 V2000\n    0.0    0.0    0.0 C   0  0\n  1  5  1  0\nM  END")).toThrow();
  });
  it("formula strings: charges, salts, hydrates", () => {
    expect(parseFormulaCounts("C2H3O2-")).toEqual({ C: 2, H: 3, O: 2 });
    expect(sameCounts(parseFormulaCounts("ClNa")!, { Na: 1, Cl: 1 })).toBe(true);
    expect(parseFormulaCounts("C6H12O6.H2O")).toEqual({ C: 6, H: 14, O: 7 });
    expect(parseFormulaCounts("Xx2")).toBeNull();
  });
});

describe("PDB parsing", () => {
  it("crambin 1CRN: 327 atoms, one chain, bonds inferred, no clashes", () => {
    const s = parsePdb(fx("1CRN.pdb"));
    expect(s.atoms).toHaveLength(327);
    expect(new Set(s.atoms.map((a) => a.chain))).toEqual(new Set(["A"]));
    expect(s.atoms.filter((a) => a.name === "CA")).toHaveLength(46);
    // every heavy atom of a protein is covalently bonded to something
    const bonded = new Set(s.bonds.flatMap((b) => [b.a, b.b]));
    expect(s.atoms.every((a) => bonded.has(a.i))).toBe(true);
    const c = validateStructure(s);
    expect(validationOk(c)).toBe(true);
    // 3 disulfide bridges (Cys3–Cys40, Cys4–Cys32, Cys16–Cys26) found by distance
    const ss = s.bonds.filter((b) => s.atoms[b.a].el === "S" && s.atoms[b.b].el === "S");
    expect(ss).toHaveLength(3);
  });
});

describe("conformer generation when PubChem has no 3D record", () => {
  it("keeps graph, charges and formula; produces non-planar 3D geometry", () => {
    const flat = parseSdf(fx("caffeine_3d.sdf"));
    flat.atoms.forEach((a) => (a.z = 0));
    flat.dim = 2;
    const g = conformerFrom2d(flat);
    expect(g.dim).toBe(3);
    expect(g.bonds).toEqual(flat.bonds);
    expect(hill(elementCounts(g.atoms))).toBe("C8H10N4O2");
    const c = validateStructure(g, { formula: "C8H10N4O2", charge: 0 });
    expect(c.find((x) => x.id === "bondlen")?.status).not.toBe("fail");
    expect(g.atoms.some((a) => Math.abs(a.z) > 0.3)).toBe(true); // methyl H leave the ring plane
  });
});

/* ---------- resolver with a fake network (no live calls in unit tests) ---------- */

function fakeFetch(routes: Record<string, { status?: number; body: unknown }>): Fetcher {
  return async (url: string) => {
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (!key) return new Response("not found", { status: 404 });
    const r = routes[key];
    return new Response(typeof r.body === "string" ? r.body : JSON.stringify(r.body), { status: r.status ?? 200 });
  };
}

const caffeineProps = { CID: 2519, Title: "Caffeine", MolecularFormula: "C8H10N4O2", MolecularWeight: "194.19", Charge: 0 };

describe("identity resolution", () => {
  it("single hit → one candidate", async () => {
    const f = fakeFetch({ "/compound/name/caffeine/cids": { body: { IdentifierList: { CID: [2519] } } }, "/compound/cid/2519/property": { body: { PropertyTable: { Properties: [caffeineProps] } } } });
    const r = await resolve("caffeine", f);
    expect(r.type).toBe("compounds");
    if (r.type === "compounds") expect(r.candidates.map((c) => c.CID)).toEqual([2519]);
  });
  it("unknown name → honest 'none' with grounded spelling suggestions, never a guessed molecule", async () => {
    const f = fakeFetch({ "autocomplete/compound/cafein": { body: { dictionary_terms: { compound: ["Cafeina"] } } } });
    const r = await resolve("cafein", f);
    expect(r.type).toBe("none");
    if (r.type === "none") expect(r.suggestions).toEqual(expect.arrayContaining(["caffeine", "Cafeina"]));
  });
  it("typo suggestions from common names", () => {
    expect(fuzzyNames("asprin")).toContain("aspirin");
    expect(fuzzyNames("cholestrol")).toContain("cholesterol");
    expect(fuzzyNames("xyzzyqq")).toEqual([]);
  });
  it("bad CAS checksum is rejected before any request", async () => {
    let called = false;
    const r = await resolve("58-08-3", async () => ((called = true), new Response("{}")));
    expect(r.type).toBe("none");
    expect(called).toBe(false);
  });
  it("empty query", async () => {
    expect((await resolve("   ", fakeFetch({}))).type).toBe("none");
  });
  it("formula with several isomers → the user chooses", async () => {
    const f = fakeFetch({
      "/fastformula/C2H6O/cids": { body: { IdentifierList: { CID: [702, 8254] } } },
      "/compound/cid/702,8254/property": { body: { PropertyTable: { Properties: [{ ...caffeineProps, CID: 702, Title: "Ethanol" }, { ...caffeineProps, CID: 8254, Title: "Dimethyl Ether" }] } } },
    });
    const r = await resolve("C2H6O", f);
    expect(r.type === "compounds" && r.candidates.length).toBe(2);
  });
  it("'CCO' is both a SMILES (ethanol) and a PubChem synonym → both offered, SMILES first", async () => {
    const f = fakeFetch({
      "/compound/name/CCO/cids": { body: { IdentifierList: { CID: [446195] } } },
      "/compound/smiles/cids/JSON?smiles=CCO": { body: { IdentifierList: { CID: [702] } } },
      "/compound/cid/702,446195/property": { body: { PropertyTable: { Properties: [{ ...caffeineProps, CID: 702, Title: "Ethanol" }, { ...caffeineProps, CID: 446195, Title: "Other" }] } } },
    });
    const r = await resolve("CCO", f);
    expect(r.type).toBe("compounds");
    if (r.type === "compounds") {
      expect(r.candidates.map((c) => c.CID)).toEqual([702, 446195]);
      expect(r.matchedAs?.[702]).toBe("SMILES");
      expect(r.matchedAs?.[446195]).toBe("Nom");
    }
  });
  it("Uzbek macromolecule name: curated PDB entries survive an empty (204) RCSB text search", async () => {
    const f: Fetcher = async (url) => {
      if (url.includes("search.rcsb.org")) return new Response(null, { status: 204 });
      if (url.includes("data.rcsb.org/graphql")) return new Response(JSON.stringify({ data: { entries: [{ rcsb_id: "2DN2", struct: { title: "Hb" } }, { rcsb_id: "4HHB", struct: { title: "Hb 1984" } }] } }));
      return new Response("", { status: 404 });
    };
    const r = await resolve("Gemoglobin", f);
    expect(r.type).toBe("macro");
    if (r.type === "macro") expect(r.candidates[0]).toMatchObject({ id: "2DN2" });
  });
  it("service overload is reported, not swallowed", async () => {
    const f = fakeFetch({ "/compound/name/water/cids": { status: 503, body: "busy" } });
    await expect(resolve("water", f)).rejects.toThrow(/band/);
  });
  it("loadCompound uses the PubChem 3D conformer and validates it", async () => {
    const f = fakeFetch({ "/cid/2519/record/SDF?record_type=3d": { body: fx("caffeine_3d.sdf") }, "/cid/2519/record/SDF?record_type=2d": { body: fx("caffeine_3d.sdf") } });
    const l = await loadCompound(2519, f, caffeineProps);
    expect(l.method).toBe("computed-source");
    expect(validationOk(l.checks)).toBe(true);
    expect(l.conformerId).toBeTruthy();
  });
  it("loadCompound falls back to a labelled computed conformer when no 3D record exists", async () => {
    const f = fakeFetch({ "/cid/5234/record/SDF?record_type=2d": { body: fx("nacl_2d.sdf") } });
    const l = await loadCompound(5234, f, { CID: 5234, MolecularFormula: "ClNa", MolecularWeight: "58.44", Charge: 0 });
    expect(l.method).toBe("computed-here");
    expect(l.structure.atoms).toHaveLength(2);
  });
});
