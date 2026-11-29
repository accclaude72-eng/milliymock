// Live adversarial run against PubChem / RCSB. Not part of `npm test`:
//   copy to tests/zz-live.test.ts temporarily, run `LIVE_OUT=out.txt npx vitest run tests/zz-live.test.ts`, delete the copy
import { describe, it } from "vitest";
import { loadCompound, loadMacro, resolve } from "@/lib/lab/chem/resolver";
import { validationOk } from "@/lib/lab/chem/structure";

const QUERIES = ["Water", "Ethanol", "Glucose", "Caffeine", "Aspirin", "Benzene", "Cholesterol", "Sodium chloride", "Acetic acid", "ATP", "Hemoglobin", "DNA",
  "cafein", "asprin", "suv", "Osh tuzi", "C2H6O", "CCO", "c1ccccc1O", "50-78-2", "58-08-3", "InChI=1S/H2O/h1H2", "RYYVLZVUVIJVGH-UHFFFAOYSA-N", "2244", "1CRN",
  "xyzzyqq", "", "air", "L-alanine", "D-glucose", "ammonium", "sulfate", "chlorophyll a", "vitamin B12", "C60", "NaCl", "insulin"];

describe("live molecule search", () => {
  it("runs", { timeout: 600000 }, async () => {
    const rows: string[] = [];
    for (const q of QUERIES) {
      const t0 = Date.now();
      try {
        const r = await resolve(q);
        let line = `${JSON.stringify(q)} [${r.query.kind}${r.query.translatedFrom ? "←uz" : ""}] → ${r.type}`;
        if (r.type === "none") line += `: ${r.message} ${r.suggestions.slice(0, 3).join(" | ")}`;
        else if (r.type === "compounds") {
          line += ` ${r.candidates.length}/${r.total}: ${r.candidates.slice(0, 3).map((c) => `${c.Title ?? "?"}(${c.CID})`).join(", ")}`;
          const l = await loadCompound(r.candidates[0].CID, fetch, r.candidates[0]);
          const bad = l.checks.filter((c) => c.status === "fail" || c.status === "warn").map((c) => `${c.status}:${c.id}:${c.detail}`);
          line += ` ⇒ ${l.method} ${l.structure.atoms.length}at ${validationOk(l.checks) ? "OK" : "FAIL"} ${bad.join("; ")}`;
        } else {
          line += ` ${r.candidates.map((c) => c.id).join(",")}`;
          const l = await loadMacro(r.candidates[0].id, fetch, r.candidates[0]);
          const bad = l.checks.filter((c) => c.status !== "pass" && c.status !== "skip").map((c) => `${c.status}:${c.id}:${c.detail}`);
          line += ` ⇒ ${l.structure.atoms.length}at ${l.structure.bonds.length}b ${validationOk(l.checks) ? "OK" : "FAIL"} ${bad.join("; ")}`;
        }
        rows.push(`${line} (${Date.now() - t0} ms)`);
      } catch (e) {
        rows.push(`${JSON.stringify(q)} → ERROR ${(e as Error).message}`);
      }
      await new Promise((r) => setTimeout(r, 250)); // PubChem: ≤ 5 requests/s
    }
    (await import("node:fs")).writeFileSync(process.env.LIVE_OUT ?? "molsearch-live.txt", rows.join("\n"));
  });
});
