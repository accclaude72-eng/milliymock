/*
 * Nucleic acids: helix geometries (A-, B-, Z-DNA, A-form RNA), the catalogue of DNA and RNA types
 * with their structural facts, the standard genetic code, transcription and translation.
 * Helix parameters: Lehninger Principles of Biochemistry / Saenger "Principles of Nucleic Acid
 * Structure" (average fibre values). Facts: OpenStax Biology 2e ch. 14–15. See SOURCES.md.
 */

export type V3 = [number, number, number];

export interface HelixForm {
  id: "B" | "A" | "Z" | "RNA";
  uz: string;
  hand: "o‘ng" | "chap";
  /** rise per base pair, nm */
  rise: number;
  /** base pairs per turn */
  bpTurn: number;
  /** helix diameter, nm */
  diameter: number;
  /** pitch, nm */
  pitch: number;
  /** base-pair tilt, degrees */
  tilt: number;
  /** displacement of base pairs from the helix axis, nm */
  displacement: number;
  sugar: string;
  majorGroove: string;
  minorGroove: string;
  where: string;
  /** angular offset of the second strand around the axis (sets groove widths), degrees */
  strandOffset: number;
}

export const HELIX_FORMS: Record<HelixForm["id"], HelixForm> = {
  B: { id: "B", uz: "B-DNK", hand: "o‘ng", rise: 0.338, bpTurn: 10.5, diameter: 2.0, pitch: 3.54, tilt: 6, displacement: 0, sugar: "C2′-endo", majorGroove: "keng va chuqur", minorGroove: "tor va chuqur", where: "Hujayradagi DNKning asosiy shakli (suvli muhit, fiziologik tuz).", strandOffset: 150 },
  A: { id: "A", uz: "A-DNK", hand: "o‘ng", rise: 0.26, bpTurn: 11, diameter: 2.6, pitch: 2.86, tilt: 20, displacement: 0.45, sugar: "C3′-endo", majorGroove: "tor va juda chuqur", minorGroove: "keng va sayoz", where: "Suvsizlantirilgan DNK; DNK–RNK gibridlari va ikki zanjirli RNK ham A-shaklga yaqin.", strandOffset: 130 },
  Z: { id: "Z", uz: "Z-DNK", hand: "chap", rise: 0.37, bpTurn: 12, diameter: 1.8, pitch: 4.5, tilt: 7, displacement: 0.3, sugar: "pirimidinda C2′-endo, purinda C3′-endo", majorGroove: "deyarli tekis (yo‘q)", minorGroove: "tor va juda chuqur", where: "Navbatlashuvchi GC (CGCGCG…) ketma-ketliklarda, yuqori tuz konsentratsiyasi yoki manfiy superburalishda. Shakar-fosfat zanjiri zigzag ko‘rinishida.", strandOffset: 160 },
  RNA: { id: "RNA", uz: "Ikki zanjirli RNK (A-shakl)", hand: "o‘ng", rise: 0.28, bpTurn: 11, diameter: 2.6, pitch: 3.0, tilt: 16, displacement: 0.44, sugar: "C3′-endo (riboza 2′-OH tufayli)", majorGroove: "tor va chuqur", minorGroove: "keng va sayoz", where: "RNK soch-to‘g‘nog‘ichlari (stem), tRNK poyalari, siRNK va virus dsRNK.", strandOffset: 130 },
};

/** Points of both strands (phosphate positions) and base-pair centres of a helix segment. */
export function helixGeometry(form: HelixForm, n: number, start: V3 = [0, 0, 0], dir: V3 = [0, 1, 0], phase = 0) {
  const d = norm(dir);
  // perpendicular frame
  const helper: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(helper, d));
  const v = cross(d, u);
  const r = form.diameter / 2 - 0.1;
  const sign = form.hand === "chap" ? -1 : 1;
  const twist = (2 * Math.PI) / form.bpTurn;
  const off = (form.strandOffset * Math.PI) / 180;
  const s1: V3[] = [];
  const s2: V3[] = [];
  const centre: V3[] = [];
  let angle = phase;
  for (let i = 0; i < n; i++) {
    // Z-DNA: dinucleotide repeat — alternating small and large twist steps and a zigzag radius
    const zig = form.id === "Z" ? (i % 2 ? 0.12 : -0.12) : 0;
    const along = i * form.rise;
    const base: V3 = add(start, scale(d, along));
    const p1 = add(base, add(scale(u, Math.cos(angle) * (r + zig)), scale(v, Math.sin(angle) * (r + zig))));
    const a2 = angle + sign * off;
    const p2 = add(base, add(scale(u, Math.cos(a2) * (r - zig)), scale(v, Math.sin(a2) * (r - zig))));
    // base-pair centre: displaced from the axis toward the minor groove side in A/Z forms
    const mid = angle + (sign * off) / 2;
    const c = add(base, add(scale(u, Math.cos(mid + Math.PI) * form.displacement), scale(v, Math.sin(mid + Math.PI) * form.displacement)));
    s1.push(p1);
    s2.push(p2);
    centre.push(c);
    const step = form.id === "Z" ? (i % 2 ? twist * 1.7 : twist * 0.3) : twist;
    angle += sign * step;
  }
  return { s1, s2, centre, axisEnd: add(start, scale(d, n * form.rise)) };
}

/* ---------- small vector helpers ---------- */
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => scale(a, 1 / (len(a) || 1));

/* ---------- catalogue ---------- */

export type NaGroup = "dna" | "rna" | "process";

export interface NaType {
  id: string;
  group: NaGroup;
  uz: string;
  en: string;
  summary: string;
  facts: string[];
  where: string;
  size: string;
}

export const NA_TYPES: NaType[] = [
  // DNA
  { id: "b-dna", group: "dna", uz: "B-DNK (qo‘sh spiral)", en: "B-DNA", summary: "Uotson–Krik qo‘sh spirali: ikki antiparallel zanjir, A–T (2 vodorod bog‘) va G–C (3 vodorod bog‘) juftlari, o‘ng spiral.", facts: ["1 o‘ram ≈ 10,5 juft asos, qadam ≈ 3,4–3,6 nm", "Diametr ≈ 2 nm", "Katta va kichik ariqchalar — oqsillar DNKni shu ariqchalar orqali «o‘qiydi»"], where: "Barcha hujayralarning genomida asosiy shakl", size: "Inson hujayrasida ≈ 6,4 mlrd juft asos (diploid), cho‘zilsa ≈ 2 m" },
  { id: "a-dna", group: "dna", uz: "A-DNK", en: "A-DNA", summary: "Kalta va yo‘g‘onroq o‘ng spiral; juftlar o‘qdan chetga surilgan va ~20° qiyshaygan, markazda bo‘shliq bor.", facts: ["1 o‘ram ≈ 11 juft", "Diametr ≈ 2,6 nm", "Shakar burilishi C3′-endo"], where: "Suvsiz sharoitda, DNK–RNK gibridlarida (transkripsiya, teskari transkripsiya)", size: "—" },
  { id: "z-dna", group: "dna", uz: "Z-DNK", en: "Z-DNA", summary: "Chap spiral; shakar-fosfat zanjiri zigzag. Navbatlashuvchi purin-pirimidin (CGCG…) ketma-ketliklarida hosil bo‘ladi.", facts: ["1 o‘ram ≈ 12 juft (dinukleotid takror birligi)", "Diametr ≈ 1,8 nm", "Purinlar syn-konformatsiyada"], where: "Faol transkripsiya ortidagi manfiy superburalish sohalarida; ayrim oqsillar (ADAR1 Zα) taniydi", size: "Qisqa sohalar" },
  { id: "ss-dna", group: "dna", uz: "Bir zanjirli DNK", en: "Single-stranded DNA", summary: "Juftlashmagan bitta zanjir; egiluvchan, ichki juftlashib halqalar hosil qilishi mumkin.", facts: ["Replikatsiyada vaqtincha hosil bo‘ladi va SSB oqsillari bilan qoplanadi", "Ayrim viruslar (masalan, parvoviruslar) genomi"], where: "Replikatsiya vilkasi, viruslar", size: "—" },
  { id: "circular", group: "dna", uz: "Halqasimon bakterial xromosoma", en: "Circular bacterial chromosome", summary: "Bakteriya genomi odatda bitta halqasimon ikki zanjirli DNK; nukleoidda superburalgan holda joylashadi.", facts: ["E. coli: ≈ 4,6 mln juft asos, ≈ 4 300 gen", "Bitta replikatsiya boshlanish nuqtasi (oriC)", "Giraza manfiy superburalishni hosil qiladi"], where: "Bakteriyalar va arxeylar", size: "E. coli genomi cho‘zilsa ≈ 1,5 mm" },
  { id: "plasmid", group: "dna", uz: "Plazmida", en: "Plasmid", summary: "Xromosomadan tashqari kichik halqasimon DNK; mustaqil replikatsiyalanadi.", facts: ["Odatda 1–200 ming juft asos", "Antibiotikka chidamlilik va boshqa foydali genlarni tashiydi", "Gen muhandisligida vektor sifatida ishlatiladi"], where: "Bakteriyalar, ayrim achitqilar", size: "≈ 1–200 kb" },
  { id: "mtdna", group: "dna", uz: "Mitoxondrial DNK", en: "Mitochondrial DNA", summary: "Mitoxondriyadagi alohida halqasimon genom; asosan ona orqali nasldan naslga o‘tadi.", facts: ["Inson mtDNK: 16 569 juft asos", "37 gen: 13 oqsil, 22 tRNK, 2 rRNK", "Og‘ir (H) va yengil (L) zanjirlar; D-halqa (nazorat sohasi)"], where: "Mitoxondriya matriksi (hujayrada yuzlab–minglab nusxa)", size: "16,6 kb" },
  { id: "nucleosome", group: "dna", uz: "Nukleosoma (xromatin birligi)", en: "Nucleosome", summary: "147 juft asos DNK gistonlar oktameri (H2A, H2B, H3, H4 — har biridan 2 tadan) atrofiga ≈ 1,65 marta chap superspiral bo‘lib o‘raladi.", facts: ["Gistonlar musbat zaryadli (lizin, arginin) — manfiy DNK fosfatlarini bog‘laydi", "Bog‘lovchi (linker) DNK ≈ 20–80 juft, H1 gistoni bilan", "«Ipdagi munchoqlar» ko‘rinishi ≈ 11 nm"], where: "Eukariotlar yadrosi", size: "Diametr ≈ 11 nm" },
  { id: "chromatin", group: "dna", uz: "Xromatin tolasi", en: "Chromatin fibre", summary: "Nukleosomalar zanjiri zichroq tolaga yig‘iladi; geteroxromatin zich (genlar o‘chiq), euxromatin bo‘sh (faol).", facts: ["11 nm «munchoqlar» → zichroq toladan halqalarga", "Gistonlarning atsetillanishi xromatinni bo‘shatadi"], where: "Interfaza yadrosi", size: "—" },
  { id: "chromosome", group: "dna", uz: "Metafaza xromosomasi", en: "Metaphase chromosome", summary: "Bo‘linish oldidan maksimal zichlangan DNK: ikkita opa-singil xromatida sentromerada birikkan, uchlarida telomeralar.", facts: ["Inson: 46 xromosoma (23 juft)", "Kinetoxor — urchuq iplari birikadigan joy", "Telomeralar: TTAGGG takrorlari"], where: "Mitoz va meyozda", size: "≈ 1–10 µm" },
  { id: "g4", group: "dna", uz: "G-kvadrupleks (telomera)", en: "G-quadruplex", summary: "Guaninga boy zanjirda to‘rtta G Xugsten bog‘lari bilan tekis «tetrada» hosil qiladi; tetradalar ustma-ust taxlanadi, markazda K⁺ ioni.", facts: ["Inson telomerasi: (TTAGGG)n", "K⁺ yoki Na⁺ ionlari tetradalar orasini barqarorlashtiradi", "Gen boshqaruvi va telomeraza faolligiga ta’sir qiladi"], where: "Telomeralar, onkogen promotorlari", size: "—" },
  // RNA
  { id: "mrna", group: "rna", uz: "mRNK (matritsa RNK)", en: "Messenger RNA", summary: "Gendan nusxa: oqsil aminokislotalar ketma-ketligini kodonlar (3 nukleotid) bilan tashiydi.", facts: ["Eukariot mRNK: 5′-qalpoqcha (m⁷G), 5′-UTR, kodlovchi qism (AUG … stop), 3′-UTR, poli(A) dum", "Kodonlar 5′→3′ yo‘nalishda o‘qiladi", "Hujayra RNKsining ≈ 3–5 %"], where: "Yadroda hosil bo‘ladi, sitoplazmada translyatsiya qilinadi", size: "Yuzlab–o‘n minglab nukleotid" },
  { id: "pre-mrna", group: "rna", uz: "Pre-mRNK (ekzon va intronlar)", en: "Pre-mRNA", summary: "Birlamchi transkript: ekzonlar (saqlanadi) va intronlar (splaysingda kesib tashlanadi).", facts: ["Intron chegaralari: 5′ GU … AG 3′", "Intron lariat (arqon halqasi) shaklida chiqariladi", "Muqobil splaysing bitta gendan bir nechta oqsil beradi"], where: "Eukariotlar yadrosi", size: "—" },
  { id: "trna", group: "rna", uz: "tRNK (transport RNK)", en: "Transfer RNA", summary: "Aminokislotani ribosomaga olib keladi: antikodoni mRNK kodoniga komplementar juftlashadi.", facts: ["≈ 76 nukleotid", "Ikkilamchi tuzilish — «beda bargi»: akseptor, D-, antikodon, T(ΨC) shoxlari", "Uchlamchi tuzilish — L-shakl (≈ 7 nm × 7 nm)", "3′-uchida CCA — aminokislota shu yerga birikadi"], where: "Sitoplazma", size: "≈ 25 kDa" },
  { id: "rrna", group: "rna", uz: "rRNK va ribosoma", en: "Ribosomal RNA", summary: "Ribosomaning asosiy qismi va katalizatori (peptidil-transferaza markazi rRNKdan iborat — ribozim).", facts: ["Prokariot 70S = 30S (16S rRNK) + 50S (23S, 5S rRNK)", "Eukariot 80S = 40S (18S) + 60S (28S, 5,8S, 5S rRNK)", "Hujayra RNKsining ≈ 80 %", "A, P, E saytlari"], where: "Sitoplazma, ER, mitoxondriya", size: "Ribosoma ≈ 20–30 nm" },
  { id: "snrna", group: "rna", uz: "snRNK (kichik yadro RNK)", en: "Small nuclear RNA", summary: "U1, U2, U4, U5, U6 snRNK oqsillar bilan snRNP hosil qilib, splaysosomada intronni taniydi va kesadi.", facts: ["U1 — 5′ splays saytini taniydi", "U2 — tarmoqlanish nuqtasini taniydi", "U6 — katalitik markazda"], where: "Yadro", size: "≈ 100–200 nukleotid" },
  { id: "snorna", group: "rna", uz: "snoRNK (yadrocha RNK)", en: "Small nucleolar RNA", summary: "rRNKdagi aniq nukleotidlarni kimyoviy o‘zgartirishga yo‘naltiradi: C/D quti — 2′-O-metillash, H/ACA quti — psevdouridinlash.", facts: ["Komplementar qismi bilan rRNKga juftlashadi", "Yadrochada ishlaydi"], where: "Yadrocha", size: "≈ 60–300 nukleotid" },
  { id: "mirna", group: "rna", uz: "miRNK (mikro-RNK)", en: "MicroRNA", summary: "Gen ifodasini o‘chiruvchi kichik RNK: soch-to‘g‘nog‘ich ko‘rinishdagi prekursordan Drosha va Dicer kesib ≈ 22 nukleotidli dupleks hosil qiladi; RISC kompleksi mRNKning 3′-UTRiga bog‘lanadi.", facts: ["Urug‘ (seed) sohasi: 2–8-nukleotidlar", "Odatda translyatsiyani to‘xtatadi yoki mRNK parchalanishini tezlashtiradi", "Inson genomida ≈ 2 000 miRNK"], where: "Yadro → sitoplazma", size: "≈ 22 nukleotid" },
  { id: "sirna", group: "rna", uz: "siRNK (kichik interferensiyalovchi RNK)", en: "Small interfering RNA", summary: "≈ 21 juftli dupleks, har ikki 3′-uchida 2 nukleotidli osilib turgan qism; to‘liq komplementar mRNKni kestiradi (RNK interferensiyasi).", facts: ["Argonaute-2 nishon mRNKni kesadi", "Viruslardan himoya va laboratoriyada genlarni «o‘chirish»"], where: "Sitoplazma", size: "21–23 nukleotid" },
  { id: "pirna", group: "rna", uz: "piRNK", en: "Piwi-interacting RNA", summary: "PIWI oqsillari bilan ishlaydigan 24–31 nukleotidli RNK; jinsiy hujayralarda transpozonlarni bostiradi.", facts: ["Genom yaxlitligini himoya qiladi", "Dicersiz hosil bo‘ladi"], where: "Jinsiy hujayralar", size: "24–31 nukleotid" },
  { id: "lncrna", group: "rna", uz: "lncRNK (uzun nokodlovchi RNK)", en: "Long non-coding RNA", summary: "200 nukleotiddan uzun, oqsil kodlamaydigan RNK; xromatin va genlarni boshqaradi.", facts: ["Misol: XIST — ayollarda bitta X xromosomani o‘chiradi", "Ko‘p soch-to‘g‘nog‘ichli murakkab tuzilish"], where: "Yadro va sitoplazma", size: "> 200 nukleotid" },
  { id: "ribozyme", group: "rna", uz: "Ribozim (bolg‘asimon)", en: "Hammerhead ribozyme", summary: "Katalitik RNK: uchta spiral markaziy yadro atrofida joylashadi va o‘z zanjirini aniq joydan kesadi.", facts: ["RNK ham ferment bo‘la olishi — «RNK dunyosi» gipotezasining dalili", "Kesish uchun Mg²⁺ kerak"], where: "Ayrim o‘simlik viroidlari va boshqalar", size: "≈ 40–60 nukleotid" },
  { id: "grna", group: "rna", uz: "Yo‘naltiruvchi RNK (CRISPR sgRNK)", en: "CRISPR guide RNA", summary: "20 nukleotidli spacer nishon DNKga juftlashadi, qolgan qismi Cas9 oqsilini bog‘laydi; Cas9 DNKni PAM (NGG) yonidan kesadi.", facts: ["Bakteriyalarning viruslarga qarshi immuniteti", "2020-yil Nobel mukofoti (Sharpentye, Dudna) — genom tahriri"], where: "Bakteriyalar; laboratoriyada istalgan hujayra", size: "≈ 100 nukleotid" },
  // processes
  { id: "replication", group: "process", uz: "Replikatsiya vilkasi", en: "Replication fork", summary: "Xelikaza zanjirlarni ajratadi; yetakchi zanjir uzluksiz, ortda qoluvchi zanjir Okazaki fragmentlari bilan sintezlanadi.", facts: ["DNK polimeraza faqat 5′→3′ yo‘nalishda sintezlaydi", "Praymaza RNK praymer qo‘yadi", "Ligaza fragmentlarni ulaydi", "Yarim konservativ replikatsiya"], where: "S-davr (yadro)", size: "—" },
  { id: "transcription", group: "process", uz: "Transkripsiya", en: "Transcription", summary: "RNK polimeraza DNKning qolip zanjirini 3′→5′ o‘qib, komplementar RNKni 5′→3′ sintezlaydi; T o‘rniga U qo‘yiladi.", facts: ["Promotordan boshlanadi, terminatorda tugaydi", "Transkripsiya pufagi ≈ 12–14 juft asos"], where: "Yadro (eukariot), sitoplazma (prokariot)", size: "—" },
  { id: "translation", group: "process", uz: "Translyatsiya", en: "Translation", summary: "Ribosoma mRNK kodonlarini o‘qiydi, tRNKlar mos aminokislotalarni olib keladi va polipeptid zanjiri o‘sadi.", facts: ["Start kodon AUG (metionin)", "Stop kodonlar: UAA, UAG, UGA", "Ribosoma A → P → E saytlari bo‘ylab siljiydi"], where: "Sitoplazma, donador ER", size: "—" },
];

export const NA_BY_ID = Object.fromEntries(NA_TYPES.map((t) => [t.id, t]));

/* ---------- genetic code ---------- */

const BASES = "UCAG";
const AA_STRING = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";

export const AMINO: Record<string, { three: string; uz: string; kind: "nonpolar" | "polar" | "acidic" | "basic" | "stop" }> = {
  A: { three: "Ala", uz: "Alanin", kind: "nonpolar" },
  R: { three: "Arg", uz: "Arginin", kind: "basic" },
  N: { three: "Asn", uz: "Asparagin", kind: "polar" },
  D: { three: "Asp", uz: "Asparagin kislota", kind: "acidic" },
  C: { three: "Cys", uz: "Sistein", kind: "polar" },
  Q: { three: "Gln", uz: "Glutamin", kind: "polar" },
  E: { three: "Glu", uz: "Glutamin kislota", kind: "acidic" },
  G: { three: "Gly", uz: "Glitsin", kind: "nonpolar" },
  H: { three: "His", uz: "Gistidin", kind: "basic" },
  I: { three: "Ile", uz: "Izoleytsin", kind: "nonpolar" },
  L: { three: "Leu", uz: "Leytsin", kind: "nonpolar" },
  K: { three: "Lys", uz: "Lizin", kind: "basic" },
  M: { three: "Met", uz: "Metionin", kind: "nonpolar" },
  F: { three: "Phe", uz: "Fenilalanin", kind: "nonpolar" },
  P: { three: "Pro", uz: "Prolin", kind: "nonpolar" },
  S: { three: "Ser", uz: "Serin", kind: "polar" },
  T: { three: "Thr", uz: "Treonin", kind: "polar" },
  W: { three: "Trp", uz: "Triptofan", kind: "nonpolar" },
  Y: { three: "Tyr", uz: "Tirozin", kind: "polar" },
  V: { three: "Val", uz: "Valin", kind: "nonpolar" },
  "*": { three: "Stop", uz: "Stop", kind: "stop" },
};

/** Standard genetic code (RNA codons). */
export function codonToAa(codon: string): string | null {
  const c = codon.toUpperCase().replace(/T/g, "U");
  if (c.length !== 3) return null;
  const idx = [...c].map((b) => BASES.indexOf(b));
  if (idx.some((i) => i < 0)) return null;
  return AA_STRING[idx[0] * 16 + idx[1] * 4 + idx[2]];
}

export const RNA_PAIR: Record<string, string> = { A: "U", U: "A", G: "C", C: "G" };

/** Anticodon (5′→3′) of the tRNA that reads a codon. */
export function anticodon(codon: string) {
  return [...codon.toUpperCase()].reverse().map((b) => RNA_PAIR[b] ?? "?").join("");
}

/** mRNA from the coding (sense) DNA strand. */
export function transcribe(codingDna: string) {
  return codingDna.toUpperCase().replace(/[^ATGC]/g, "").replace(/T/g, "U");
}

/** Template strand (3′→5′ written left to right) for a coding strand. */
export function templateOf(codingDna: string) {
  const P: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
  return [...codingDna.toUpperCase().replace(/[^ATGC]/g, "")].map((b) => P[b]).join("");
}

export interface Translation {
  start: number;
  codons: { codon: string; aa: string; anticodon: string; index: number }[];
  protein: string;
  stoppedBy: string | null;
}

/** Translate from the first AUG to the first in-frame stop codon. */
export function translate(mrna: string): Translation | null {
  const s = mrna.toUpperCase().replace(/T/g, "U").replace(/[^ACGU]/g, "");
  const start = s.indexOf("AUG");
  if (start < 0) return null;
  const codons: Translation["codons"] = [];
  let stoppedBy: string | null = null;
  for (let i = start; i + 3 <= s.length; i += 3) {
    const codon = s.slice(i, i + 3);
    const aa = codonToAa(codon)!;
    if (aa === "*") {
      stoppedBy = codon;
      break;
    }
    codons.push({ codon, aa, anticodon: anticodon(codon), index: i });
  }
  return { start, codons, protein: codons.map((c) => c.aa).join(""), stoppedBy };
}

/** All 64 codons for the code table. */
export function codonTable() {
  const rows: { codon: string; aa: string }[] = [];
  for (const a of BASES) for (const b of BASES) for (const c of BASES) rows.push({ codon: a + b + c, aa: codonToAa(a + b + c)! });
  return rows;
}

/** Human mitochondrial genome map (approximate positions, revised Cambridge Reference Sequence). */
export const MT_GENES: { name: string; kind: "rRNA" | "protein" | "control"; start: number; end: number }[] = [
  { name: "D-halqa", kind: "control", start: 16024, end: 576 },
  { name: "12S rRNK", kind: "rRNA", start: 648, end: 1601 },
  { name: "16S rRNK", kind: "rRNA", start: 1671, end: 3229 },
  { name: "ND1", kind: "protein", start: 3307, end: 4262 },
  { name: "ND2", kind: "protein", start: 4470, end: 5511 },
  { name: "COX1", kind: "protein", start: 5904, end: 7445 },
  { name: "COX2", kind: "protein", start: 7586, end: 8269 },
  { name: "ATP8/6", kind: "protein", start: 8366, end: 9207 },
  { name: "COX3", kind: "protein", start: 9207, end: 9990 },
  { name: "ND3", kind: "protein", start: 10059, end: 10404 },
  { name: "ND4L/4", kind: "protein", start: 10470, end: 12137 },
  { name: "ND5", kind: "protein", start: 12337, end: 14148 },
  { name: "ND6", kind: "protein", start: 14149, end: 14673 },
  { name: "CYTB", kind: "protein", start: 14747, end: 15887 },
];
export const MT_LENGTH = 16569;
