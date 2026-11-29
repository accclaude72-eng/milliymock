/*
 * ChemicalIdentityResolver + MolecularStructureService.
 *
 * Deterministic pipeline, no AI involved:
 *   1. normalise the query and classify it (name / CAS / CID / SMILES / InChI / InChIKey / formula / PDB id)
 *   2. translate common Uzbek names to the English PubChem synonym (identity still comes from PubChem)
 *   3. resolve to PubChem CIDs (or RCSB PDB entries for macromolecules)
 *   4. several hits → the user chooses among grounded candidates; none → spelling suggestions
 *   5. load the structure: PubChem3D conformer (OMEGA + MMFF94s) → else 2D record + our
 *      force-field conformer (labelled as such) → else flat 2D, honestly labelled
 *   6. validate the structure against the identity record (formula, charge, valence, geometry)
 *
 * Sources (official, documented, CORS-enabled):
 *   PubChem PUG REST  https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest
 *   RCSB Search API   https://search.rcsb.org  ·  RCSB Data API (GraphQL)  ·  files.rcsb.org
 */

import { optimizeGeometry, type SMol } from "../molstudio";
import { parsePdb, parseSdf, sdfField, validateStructure, type Check, type Structure } from "./structure";

const PUG = "https://pubchem.ncbi.nlm.nih.gov/rest/pug";
const AUTOCOMPLETE = "https://pubchem.ncbi.nlm.nih.gov/rest/autocomplete/compound";
const RCSB_SEARCH = "https://search.rcsb.org/rcsbsearch/v2/query";
const RCSB_GQL = "https://data.rcsb.org/graphql";
const RCSB_FILES = "https://files.rcsb.org/download";

export type QueryKind = "cid" | "cas" | "inchi" | "inchikey" | "smiles" | "formula" | "pdb" | "name";

export const KIND_UZ: Record<QueryKind, string> = {
  cid: "PubChem CID",
  cas: "CAS raqami",
  inchi: "InChI",
  inchikey: "InChIKey",
  smiles: "SMILES",
  formula: "Molekulyar formula",
  pdb: "PDB identifikatori",
  name: "Nom",
};

/** Common Uzbek (and Russian-style) names → PubChem English synonyms. Only a translation table. */
export const UZ_NAMES: Record<string, string> = {
  suv: "water",
  "osh tuzi": "sodium chloride",
  "natriy xlorid": "sodium chloride",
  etanol: "ethanol",
  "etil spirti": "ethanol",
  metanol: "methanol",
  glyukoza: "glucose",
  glukoza: "glucose",
  fruktoza: "fructose",
  saxaroza: "sucrose",
  shakar: "sucrose",
  kofein: "caffeine",
  benzol: "benzene",
  "sirka kislota": "acetic acid",
  "sirka kislotasi": "acetic acid",
  xolesterin: "cholesterol",
  nikotin: "nicotine",
  ammiak: "ammonia",
  metan: "methane",
  etan: "ethane",
  propan: "propane",
  butan: "butane",
  atseton: "acetone",
  "karbonat angidrid": "carbon dioxide",
  "is gazi": "carbon monoxide",
  "sulfat kislota": "sulfuric acid",
  "xlorid kislota": "hydrochloric acid",
  "nitrat kislota": "nitric acid",
  "fosfat kislota": "phosphoric acid",
  "glutamin kislota": "glutamic acid",
  "limon kislota": "citric acid",
  "askorbin kislota": "ascorbic acid",
  "c vitamini": "ascorbic acid",
  mochevina: "urea",
  karbamid: "urea",
  glitsin: "glycine",
  alanin: "alanine",
  adrenalin: "epinephrine",
  dofamin: "dopamine",
  paratsetamol: "acetaminophen",
  penitsillin: "penicillin G",
  xlorofill: "chlorophyll a",
  "natriy gidroksid": "sodium hydroxide",
  "kaliy permanganat": "potassium permanganate",
  "vodorod peroksid": "hydrogen peroxide",
  ozon: "ozone",
  kislorod: "oxygen",
  azot: "nitrogen",
  vodorod: "hydrogen",
};

/** Well-known macromolecules → canonical, citable PDB entries. The atoms still come from RCSB. */
export const MACRO_REFS: { keys: string[]; pdb: string; note: string; also?: string[] }[] = [
  { keys: ["hemoglobin", "haemoglobin", "gemoglobin"], pdb: "2DN2", note: "Inson deoksigemoglobini, rentgen 1,25 Å (Park va b., 2006)", also: ["4HHB", "2DN1"] },
  { keys: ["dna", "dnk", "b-dna", "deoxyribonucleic acid"], pdb: "1BNA", note: "B-DNK dodekameri (Dickerson–Drew, 1981), rentgen 1,9 Å" },
  { keys: ["trna", "t-rna", "t-rnk", "rna", "rnk"], pdb: "1EHZ", note: "Xamirturush tRNK^Phe, rentgen 1,93 Å" },
  { keys: ["insulin", "insulin hormone"], pdb: "4INS", note: "Cho‘chqa insulini (2Zn), rentgen 1,5 Å" },
  { keys: ["myoglobin", "mioglobin"], pdb: "1MBN", note: "Kashalot mioglobini (Kendrew), rentgen 2,0 Å" },
  { keys: ["lysozyme", "lizotsim"], pdb: "1LYZ", note: "Tovuq tuxumi oqi lizotsimi" },
  { keys: ["gfp", "green fluorescent protein", "yashil flyuoressent oqsil"], pdb: "1EMA", note: "Aequorea victoria GFP, rentgen 1,9 Å" },
  { keys: ["crambin", "krambin"], pdb: "1CRN", note: "Krambin — yuqori aniqlikdagi kichik oqsil" },
];

export interface ClassifiedQuery {
  kind: QueryKind;
  value: string;
  translatedFrom?: string;
}

const SMILES_ONLY = /[=#()[\]@\\/%]/;
const FORMULA = /^([A-Z][a-z]?\d*)+$/;
/** Text made only of organic-subset atoms (no lowercase except Cl/Br), e.g. "CCO", "CN", "OCCO". */
const ORGANIC_SMILES = /^(?:Cl|Br|[BCNOSPFI])+$/;

export function isValidCas(s: string) {
  const m = s.match(/^(\d{2,7})-(\d{2})-(\d)$/);
  if (!m) return false;
  const digits = (m[1] + m[2]).split("").reverse();
  const sum = digits.reduce((t, d, i) => t + parseInt(d, 10) * (i + 1), 0);
  return sum % 10 === parseInt(m[3], 10);
}

export function classifyQuery(raw: string): ClassifiedQuery {
  const q = raw.trim().replace(/\s+/g, " ");
  if (!q) return { kind: "name", value: "" };
  const cid = q.match(/^(?:cid[:\s]*)?(\d{1,10})$/i);
  if (cid) return { kind: "cid", value: cid[1] };
  const pdb = q.match(/^(?:pdb[:\s]*)?(\d[a-z0-9]{3})$/i);
  if (pdb && /[a-z]/i.test(pdb[1])) return { kind: "pdb", value: pdb[1].toUpperCase() };
  if (/^\d{2,7}-\d{2}-\d$/.test(q)) return { kind: "cas", value: q };
  if (/^InChI=/i.test(q)) return { kind: "inchi", value: q.replace(/^inchi=/i, "InChI=") };
  if (/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(q)) return { kind: "inchikey", value: q };
  // SMILES: bond/branch/stereo symbols, or an aromatic atom with a ring-closure digit ("c1ccccc1O")
  if (!q.includes(" ") && (SMILES_ONLY.test(q) || /[cnops]\d/.test(q))) return { kind: "smiles", value: q };
  if (!q.includes(" ") && FORMULA.test(q) && /\d/.test(q)) return { kind: "formula", value: q };
  const low = q.toLowerCase();
  if (UZ_NAMES[low]) return { kind: "name", value: UZ_NAMES[low], translatedFrom: q };
  return { kind: "name", value: q };
}

export function macroRef(q: string) {
  const low = q.trim().toLowerCase();
  return MACRO_REFS.find((m) => m.keys.includes(low));
}

/* ---------- network layer (cached, time-limited) ---------- */

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export class SourceError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

const cache = new Map<string, Promise<unknown>>();

async function get(f: Fetcher, url: string, as: "json" | "text", init?: RequestInit): Promise<unknown> {
  const key = `${as}:${url}:${init?.body ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = (async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    let r: Response;
    try {
      r = await f(url, { ...init, signal: ctl.signal });
    } catch (e) {
      if ((e as Error).name === "AbortError") throw new SourceError("Manba javob bermadi (15 s). Internet aloqasini tekshiring.");
      throw new SourceError("Tarmoq xatosi: manbaga ulanib bo‘lmadi.");
    } finally {
      clearTimeout(timer);
    }
    if (r.status === 404 || r.status === 204) throw new SourceError("not-found", 404); // RCSB: 204 = no hits
    if (r.status === 503 || r.status === 429) throw new SourceError("Manba band (so‘rovlar chegarasi). Birozdan keyin qayta urinib ko‘ring.", r.status);
    if (!r.ok) throw new SourceError(`Manba xatosi: HTTP ${r.status}`, r.status);
    const body = await r.text();
    if (as === "text") return body;
    try {
      return JSON.parse(body);
    } catch {
      throw new SourceError("Manba kutilmagan javob qaytardi (JSON emas).", r.status);
    }
  })();
  cache.set(key, p);
  p.catch(() => cache.delete(key)); // do not cache failures
  return p;
}

const enc = encodeURIComponent;
const isNotFound = (e: unknown) => e instanceof SourceError && e.status === 404;

/* ---------- PubChem ---------- */

export interface CompoundProps {
  CID: number;
  Title?: string;
  IUPACName?: string;
  MolecularFormula: string;
  MolecularWeight: string;
  SMILES?: string;
  ConnectivitySMILES?: string;
  InChI?: string;
  InChIKey?: string;
  Charge?: number;
  HeavyAtomCount?: number;
  XLogP?: number;
  TPSA?: number;
  ExactMass?: string;
  HBondDonorCount?: number;
  HBondAcceptorCount?: number;
  RotatableBondCount?: number;
  DefinedAtomStereoCount?: number;
  UndefinedAtomStereoCount?: number;
  DefinedBondStereoCount?: number;
  Complexity?: number;
}

const PROPS =
  "Title,IUPACName,MolecularFormula,MolecularWeight,SMILES,ConnectivitySMILES,InChI,InChIKey,Charge,HeavyAtomCount,XLogP,TPSA,ExactMass,HBondDonorCount,HBondAcceptorCount,RotatableBondCount,DefinedAtomStereoCount,UndefinedAtomStereoCount,DefinedBondStereoCount,Complexity";

async function cidsFor(f: Fetcher, q: ClassifiedQuery): Promise<number[]> {
  let j: { IdentifierList?: { CID?: number[] } };
  switch (q.kind) {
    case "cid":
      return [parseInt(q.value, 10)];
    case "name":
    case "cas":
      j = (await get(f, `${PUG}/compound/name/${enc(q.value)}/cids/JSON`, "json")) as typeof j;
      break;
    case "inchikey":
      j = (await get(f, `${PUG}/compound/inchikey/${enc(q.value)}/cids/JSON`, "json")) as typeof j;
      break;
    case "smiles":
      j = (await get(f, `${PUG}/compound/smiles/cids/JSON?smiles=${enc(q.value)}`, "json")) as typeof j;
      break;
    case "inchi":
      j = (await get(f, `${PUG}/compound/inchi/cids/JSON`, "json", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `inchi=${enc(q.value)}` })) as typeof j;
      break;
    case "formula":
      j = (await get(f, `${PUG}/compound/fastformula/${enc(q.value)}/cids/JSON?MaxRecords=12`, "json")) as typeof j;
      break;
    default:
      return [];
  }
  // PubChem answers "0" for a SMILES/InChI it parsed but does not hold
  return (j.IdentifierList?.CID ?? []).filter((c) => c > 0);
}

export async function compoundProps(f: Fetcher, cids: number[]): Promise<CompoundProps[]> {
  if (!cids.length) return [];
  const j = (await get(f, `${PUG}/compound/cid/${cids.slice(0, 20).join(",")}/property/${PROPS}/JSON`, "json")) as { PropertyTable: { Properties: CompoundProps[] } };
  return j.PropertyTable.Properties;
}

/** Common names for typo suggestions (each one still has to resolve through PubChem when chosen). */
const COMMON_NAMES = [
  ...new Set([
    ...Object.values(UZ_NAMES),
    ...Object.keys(UZ_NAMES),
    "aspirin",
    "caffeine",
    "cholesterol",
    "glucose",
    "benzene",
    "ethanol",
    "nicotine",
    "sucrose",
    "serotonin",
    "ibuprofen",
    "toluene",
    "phenol",
    "naphthalene",
    "testosterone",
    "estradiol",
    "morphine",
    "dopamine",
    "melatonin",
    "adenine",
    "guanine",
    "cytosine",
    "thymine",
    "uracil",
  ]),
];

export function levenshtein(a: string, b: string) {
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Close matches among common names (edit distance ≤ 1 for short words, ≤ 2 otherwise). */
export function fuzzyNames(q: string, limit = 3) {
  const low = q.trim().toLowerCase();
  const max = low.length <= 5 ? 1 : 2;
  return COMMON_NAMES.map((n) => ({ n, d: levenshtein(low, n) }))
    .filter((x) => x.d > 0 && x.d <= max)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.n);
}

export async function suggestions(f: Fetcher, q: string): Promise<string[]> {
  const local = fuzzyNames(q);
  let remote: string[] = [];
  try {
    const j = (await get(f, `${AUTOCOMPLETE}/${enc(q)}/json?limit=6`, "json")) as { dictionary_terms?: { compound?: string[] } };
    remote = j.dictionary_terms?.compound ?? [];
  } catch {
    /* autocomplete is optional */
  }
  const seen = new Set<string>();
  return [...local, ...remote].filter((s) => (seen.has(s.toLowerCase()) ? false : (seen.add(s.toLowerCase()), true))).slice(0, 6);
}

/* ---------- RCSB ---------- */

export interface MacroSummary {
  id: string;
  title: string;
  method?: string;
  resolution?: number;
  atoms?: number;
  note?: string;
}

export async function rcsbSearch(f: Fetcher, text: string, rows = 6): Promise<string[]> {
  const body = JSON.stringify({ query: { type: "terminal", service: "full_text", parameters: { value: text } }, return_type: "entry", request_options: { paginate: { start: 0, rows } } });
  try {
    const j = (await get(f, RCSB_SEARCH, "json", { method: "POST", headers: { "Content-Type": "application/json" }, body })) as { result_set?: { identifier: string }[] };
    return (j.result_set ?? []).map((r) => r.identifier);
  } catch (e) {
    if (isNotFound(e)) return [];
    throw e;
  }
}

export async function rcsbMeta(f: Fetcher, ids: string[]): Promise<MacroSummary[]> {
  if (!ids.length) return [];
  const query = `{entries(entry_ids:[${ids.map((i) => `"${i}"`).join(",")}]){rcsb_id struct{title} exptl{method} rcsb_entry_info{deposited_atom_count resolution_combined}}}`;
  const j = (await get(f, `${RCSB_GQL}?query=${enc(query)}`, "json")) as {
    data?: { entries?: { rcsb_id: string; struct?: { title?: string }; exptl?: { method?: string }[]; rcsb_entry_info?: { deposited_atom_count?: number; resolution_combined?: number[] } }[] };
  };
  return (j.data?.entries ?? []).map((e) => ({
    id: e.rcsb_id,
    title: e.struct?.title ?? e.rcsb_id,
    method: e.exptl?.[0]?.method,
    resolution: e.rcsb_entry_info?.resolution_combined?.[0],
    atoms: e.rcsb_entry_info?.deposited_atom_count,
  }));
}

/* ---------- resolution ---------- */

export type Resolution =
  | { type: "compounds"; query: ClassifiedQuery; candidates: CompoundProps[]; total: number; matchedAs?: Record<number, string> }
  | { type: "macro"; query: ClassifiedQuery; candidates: MacroSummary[] }
  | { type: "none"; query: ClassifiedQuery; suggestions: string[]; message: string };

export async function resolve(raw: string, f: Fetcher = fetch): Promise<Resolution> {
  const query = classifyQuery(raw);
  if (!query.value) return { type: "none", query, suggestions: [], message: "So‘rov bo‘sh. Modda nomi, formula, SMILES, CAS yoki CID kiriting." };
  if (query.kind === "cas" && !isValidCas(query.value)) return { type: "none", query, suggestions: [], message: `“${query.value}” — CAS raqamining nazorat raqami noto‘g‘ri.` };

  // macromolecules: curated reference entry first, then RCSB full-text hits
  const ref = macroRef(raw);
  if (query.kind === "pdb" || ref) {
    const ids = query.kind === "pdb" ? [query.value] : [...new Set([ref!.pdb, ...(ref!.also ?? []), ...(await rcsbSearch(f, ref!.keys[0], 5).catch(() => [] as string[]))])].slice(0, 6);
    const meta = await rcsbMeta(f, ids);
    if (!meta.length) return { type: "none", query, suggestions: [], message: `PDB arxivida “${query.value}” yozuvi topilmadi.` };
    if (ref) meta.forEach((m) => m.id === ref.pdb && (m.note = ref.note));
    return { type: "macro", query, candidates: meta };
  }

  let cids: number[] = [];
  let used = query;
  const matchedAs: Record<number, string> = {};
  try {
    cids = await cidsFor(f, query);
    cids.forEach((c) => (matchedAs[c] = KIND_UZ[query.kind]));
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
  // "CCO", "CO", "CN": a valid SMILES and also a name/formula → offer both readings instead of guessing
  if (query.kind === "name" && ORGANIC_SMILES.test(query.value)) {
    try {
      const sm = await cidsFor(f, { kind: "smiles", value: query.value });
      for (const c of sm) if (!matchedAs[c]) matchedAs[c] = KIND_UZ.smiles;
      cids = [...new Set([...sm, ...cids])];
    } catch (e) {
      if (!isNotFound(e) && !(e instanceof SourceError && e.status === 400)) throw e;
    }
  }
  // a bare word that PubChem does not know as a name may still be a SMILES ("CCO") or a formula ("NaCl")
  if (!cids.length && query.kind === "name" && !query.value.includes(" ")) {
    for (const alt of [/^[BCNOPSFIclbrnosp0-9]+$/.test(query.value) ? "smiles" : null, FORMULA.test(query.value) ? "formula" : null] as (QueryKind | null)[]) {
      if (!alt) continue;
      try {
        const c = { kind: alt, value: query.value };
        cids = await cidsFor(f, c);
        if (cids.length) {
          used = c;
          cids.forEach((x) => (matchedAs[x] = KIND_UZ[c.kind]));
          break;
        }
      } catch (e) {
        if (!isNotFound(e) && !(e instanceof SourceError && e.status === 400)) throw e;
      }
    }
  }
  if (!cids.length) {
    const sug = query.kind === "name" ? await suggestions(f, query.value) : [];
    const msg =
      query.kind === "name"
        ? sug.length
          ? `PubChem’da “${raw.trim()}” nomli modda topilmadi. Balki shulardan birini nazarda tutgandirsiz:`
          : `PubChem’da “${raw.trim()}” nomli modda topilmadi. Imloni yoki inglizcha nomini tekshiring.`
        : `${KIND_UZ[query.kind]} bo‘yicha PubChem’da modda topilmadi.`;
    return { type: "none", query, suggestions: sug, message: msg };
  }
  const props = await compoundProps(f, cids.slice(0, 12));
  return { type: "compounds", query: used, candidates: props, total: cids.length, matchedAs };
}

/* ---------- structures ---------- */

export type StructureMethod = "experimental" | "computed-source" | "computed-here" | "flat-2d";

export const METHOD_UZ: Record<StructureMethod, { label: string; detail: string; tone: "ok" | "info" | "warn" }> = {
  experimental: { label: "Olingan eksperimental tuzilma", detail: "RCSB PDB: tajribada (rentgen, krio-EM yoki YaMR) aniqlangan atom koordinatalari.", tone: "ok" },
  "computed-source": { label: "Olingan hisoblangan tuzilma", detail: "PubChem3D konformeri: OpenEye OMEGA bilan qurilgan va MMFF94s kuch maydonida optimallashtirilgan.", tone: "ok" },
  "computed-here": {
    label: "Shu yerda hisoblangan konformer",
    detail: "PubChem’da 3D konformer yo‘q. Atomlar, bog‘lar, bog‘ tartiblari va zaryadlar PubChem 2D yozuvidan olingan; 3D koordinatalar ATLAS VSEPR kuch maydonida hisoblandi (2-daraja). Stereokimyo kafolatlanmaydi.",
    tone: "warn",
  },
  "flat-2d": { label: "To‘liq bo‘lmagan (faqat 2D)", detail: "3D konformer yo‘q va tuzilma ishonchli 3D hisoblash uchun juda katta. Atomlar va bog‘lar to‘liq, lekin koordinatalar tekis.", tone: "warn" },
};

export interface LoadedCompound {
  type: "compound";
  props: CompoundProps;
  structure: Structure;
  flat: Structure | null;
  method: StructureMethod;
  raw: string;
  rawName: string;
  checks: Check[];
  conformerId?: string;
  mmffEnergy?: string;
}

export interface LoadedMacro {
  type: "macro";
  meta: MacroSummary;
  structure: Structure;
  raw: string;
  rawName: string;
  checks: Check[];
  waters: number;
}

const GENERATE_LIMIT = 220;

/** 2D graph → 3D coordinates with the studio force field (connectivity, orders and charges kept). */
export function conformerFrom2d(flat: Structure): Structure {
  const m: SMol = {
    atoms: flat.atoms.map((a) => ({ id: a.i, el: a.el, charge: a.charge, pos: [a.x * 1.5, a.y * 1.5, ((a.i * 37) % 11) * 0.02 - 0.1] })),
    bonds: flat.bonds.map((b) => ({ a: b.a, b: b.b, order: b.aromatic ? 1.5 : b.order })),
  };
  const o = optimizeGeometry(m, 2500);
  const byId = new Map(o.atoms.map((a) => [a.id, a.pos]));
  return {
    ...flat,
    dim: 3,
    atoms: flat.atoms.map((a) => {
      const p = byId.get(a.i)!;
      return { ...a, x: p[0], y: p[1], z: p[2] };
    }),
  };
}

/** PubChem annotates aromatic bonds only in the 2D record; both records share the atom numbering. */
export function transferAromaticity(from: Structure, to: Structure) {
  if (from.atoms.length !== to.atoms.length) return;
  const arom = new Set(from.bonds.filter((b) => b.aromatic).map((b) => (b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`)));
  for (const b of to.bonds) if (arom.has(b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`)) b.aromatic = true;
}

export async function loadCompound(cid: number, f: Fetcher = fetch, known?: CompoundProps): Promise<LoadedCompound> {
  const [props] = known ? [known] : await compoundProps(f, [cid]);
  if (!props) throw new SourceError(`CID ${cid} PubChem’da topilmadi.`, 404);
  const sdf2dP = get(f, `${PUG}/compound/cid/${cid}/record/SDF?record_type=2d`, "text").catch(() => null) as Promise<string | null>;
  let sdf3d: string | null = null;
  try {
    sdf3d = (await get(f, `${PUG}/compound/cid/${cid}/record/SDF?record_type=3d`, "text")) as string;
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
  const sdf2d = await sdf2dP;
  const flat = sdf2d ? parseSdf(sdf2d) : null;
  let structure: Structure;
  let method: StructureMethod;
  let raw: string;
  if (sdf3d) {
    structure = parseSdf(sdf3d);
    method = "computed-source";
    raw = sdf3d;
    if (flat) transferAromaticity(flat, structure);
  } else if (flat) {
    raw = sdf2d!;
    if (flat.atoms.length <= GENERATE_LIMIT) {
      structure = conformerFrom2d(flat);
      method = "computed-here";
    } else {
      structure = flat;
      method = "flat-2d";
    }
  } else throw new SourceError("Bu modda uchun PubChem’da tuzilma yozuvi yo‘q (aralashma yoki tuzilmasi aniqlanmagan modda bo‘lishi mumkin).", 404);
  const checks = validateStructure(structure, { formula: props.MolecularFormula, charge: props.Charge ?? 0 });
  if (method === "computed-source" && (props.DefinedAtomStereoCount || props.DefinedBondStereoCount))
    checks.push({ id: "stereo", label: "Stereokimyo", status: "pass", detail: `${props.DefinedAtomStereoCount ?? 0} ta stereomarkaz va ${props.DefinedBondStereoCount ?? 0} ta stereo-bog‘ PubChem konformerining koordinatalarida saqlangan` });
  else if (method !== "computed-source" && (props.DefinedAtomStereoCount || props.DefinedBondStereoCount))
    checks.push({ id: "stereo", label: "Stereokimyo", status: "warn", detail: "Moddada stereomarkazlar bor, lekin bu konformerda ular tekshirilmagan" });
  else checks.push({ id: "stereo", label: "Stereokimyo", status: "skip", detail: "Aniqlangan stereomarkaz yo‘q" });
  return {
    type: "compound",
    props,
    structure,
    flat,
    method,
    raw,
    rawName: `CID_${cid}_${method === "computed-source" ? "3d" : "2d"}.sdf`,
    checks,
    conformerId: sdf3d ? (sdfField(sdf3d, "PUBCHEM_CONFORMER_ID") ?? undefined) : undefined,
    mmffEnergy: sdf3d ? (sdfField(sdf3d, "PUBCHEM_MMFF94_ENERGY") ?? undefined) : undefined,
  };
}

export async function loadMacro(id: string, f: Fetcher = fetch, known?: MacroSummary): Promise<LoadedMacro> {
  if (!/^\d[A-Z0-9]{3}$/i.test(id)) throw new SourceError("PDB identifikatori noto‘g‘ri");
  const [meta] = known ? [known] : await rcsbMeta(f, [id.toUpperCase()]);
  let pdb: string;
  try {
    pdb = (await get(f, `${RCSB_FILES}/${id.toUpperCase()}.pdb`, "text")) as string;
  } catch (e) {
    if (isNotFound(e)) throw new SourceError(`${id} uchun PDB formatidagi fayl yo‘q (juda katta yozuvlar faqat mmCIF’da). Hozircha bu yozuvni ko‘rsatib bo‘lmaydi.`, 404);
    throw e;
  }
  const structure = parsePdb(pdb);
  const waters = (pdb.match(/^HETATM.{11}HOH/gm) ?? []).length;
  const checks = validateStructure(structure);
  return { type: "macro", meta: meta ?? { id, title: id }, structure, raw: pdb, rawName: `${id.toUpperCase()}.pdb`, checks, waters };
}

