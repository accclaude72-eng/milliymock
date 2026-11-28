/*
 * Cell structures for the 3D cell explorer. Texts follow OpenStax Biology 2e, ch. 4 ("Cell
 * Structure") — see SOURCES.md. Sizes are typical textbook ranges, not measurements.
 */

export type CellType = "animal" | "plant" | "bacteria";

export const CELL_TYPES: { id: CellType; uz: string; en: string; size: string; note: string }[] = [
  { id: "animal", uz: "Hayvon hujayrasi", en: "Animal cell", size: "≈ 10–30 µm", note: "Eukariot: yadro va membranali organoidlar bor; hujayra devori, xloroplast va yirik markaziy vakuol yo‘q." },
  { id: "plant", uz: "O‘simlik hujayrasi", en: "Plant cell", size: "≈ 10–100 µm", note: "Eukariot: sellulozali hujayra devori, xloroplastlar va yirik markaziy vakuol bor; odatda sentriolalar yo‘q." },
  { id: "bacteria", uz: "Bakteriya hujayrasi", en: "Bacterial cell", size: "≈ 1–5 µm", note: "Prokariot: shakllangan yadro va membranali organoidlar yo‘q; DNK nukleoidda joylashgan." },
];

export interface Organelle {
  id: string;
  uz: string;
  en: string;
  cells: CellType[];
  structure: string;
  fn: string;
  fact?: string;
  color: string;
}

export const ORGANELLES: Organelle[] = [
  { id: "membrane", uz: "Hujayra membranasi (plazmolemma)", en: "Plasma membrane", cells: ["animal", "plant", "bacteria"], structure: "Fosfolipid qo‘sh qavati va unga botgan oqsillar (suyuq-mozaika modeli), qalinligi ≈ 7–10 nm.", fn: "Hujayrani tashqi muhitdan ajratadi va moddalar o‘tishini tanlab boshqaradi (yarim o‘tkazuvchan).", color: "#7cc4ff" },
  { id: "cytoplasm", uz: "Sitoplazma", en: "Cytoplasm", cells: ["animal", "plant", "bacteria"], structure: "Suvli sitozol va undagi organoidlar, ionlar, oqsillar.", fn: "Ko‘plab metabolik reaksiyalar (masalan, glikoliz) shu yerda boradi; organoidlarni bog‘lab turadi.", color: "#cfe9ff" },
  { id: "nucleus", uz: "Yadro", en: "Nucleus", cells: ["animal", "plant"], structure: "Ikki membranali yadro qobig‘i, yadro teshiklari, xromatin (DNK + oqsillar).", fn: "Irsiy axborotni (DNK) saqlaydi va gen ifodalanishini boshqaradi; DNK replikatsiyasi va transkripsiya shu yerda boradi.", fact: "Diametri odatda ≈ 5–10 µm.", color: "#8b6fd6" },
  { id: "nucleolus", uz: "Yadrocha", en: "Nucleolus", cells: ["animal", "plant"], structure: "Yadro ichidagi zich, membranasiz soha.", fn: "Ribosoma RNKsi (rRNK) sintezlanadi va ribosoma subbirliklari yig‘iladi.", color: "#4b2f9a" },
  { id: "mitochondria", uz: "Mitoxondriya", en: "Mitochondrion", cells: ["animal", "plant"], structure: "Ikki membranali; ichki membrana burmalar (kristalar) hosil qiladi; o‘z DNKsi va ribosomalari bor.", fn: "Hujayraviy nafas olishning asosiy bosqichlari boradi va ATF ko‘rinishida energiya hosil bo‘ladi.", fact: "Uzunligi ≈ 1–10 µm.", color: "#f08a4b" },
  { id: "ribosome", uz: "Ribosomalar", en: "Ribosomes", cells: ["animal", "plant", "bacteria"], structure: "rRNK va oqsillardan iborat ikki subbirlik; membranasi yo‘q. Eukariotlarda 80S, prokariotlarda 70S.", fn: "Oqsil sintezi (translatsiya): mRNK asosida aminokislotalarni zanjirga ulaydi.", fact: "Diametri ≈ 20–30 nm.", color: "#2f3a4a" },
  { id: "rough-er", uz: "Donador endoplazmatik to‘r", en: "Rough endoplasmic reticulum", cells: ["animal", "plant"], structure: "Yadro qobig‘i bilan tutashgan yassi membrana xaltachalari; sirtida ribosomalar bor.", fn: "Membrana va eksport uchun mo‘ljallangan oqsillarni sintezlaydi va o‘zgartiradi.", color: "#58b8a6" },
  { id: "smooth-er", uz: "Silliq endoplazmatik to‘r", en: "Smooth endoplasmic reticulum", cells: ["animal", "plant"], structure: "Ribosomasiz membrana naychalari tarmog‘i.", fn: "Lipidlar sintezi, uglevodlar almashinuvi, zaharli moddalarni zararsizlantirish, Ca²⁺ ni saqlash.", color: "#8fd6b4" },
  { id: "golgi", uz: "Golji apparati", en: "Golgi apparatus", cells: ["animal", "plant"], structure: "Bir-birining ustiga taxlangan yassi membrana sisternalari va pufakchalar.", fn: "Oqsil va lipidlarni o‘zgartiradi, saralaydi va pufakchalarga joylab manziliga jo‘natadi.", color: "#f2c14e" },
  { id: "lysosome", uz: "Lizosomalar", en: "Lysosomes", cells: ["animal"], structure: "Gidrolitik fermentlar to‘la, bir membranali pufakchalar (ichi kislotali, pH ≈ 5).", fn: "Makromolekulalar, eskirgan organoidlar va yutilgan zarrachalarni parchalaydi.", fact: "O‘simliklarda bu vazifani asosan vakuol bajaradi.", color: "#e05a6b" },
  { id: "centrioles", uz: "Sentriolalar (sentrosoma)", en: "Centrioles", cells: ["animal"], structure: "To‘qqizta mikronaycha tripletidan iborat ikki silindr, bir-biriga perpendikulyar.", fn: "Hujayra bo‘linishida mikronaychalar tashkil etilishida (bo‘linish urchug‘i) ishtirok etadi.", color: "#b05cc4" },
  { id: "cytoskeleton", uz: "Sitoskelet", en: "Cytoskeleton", cells: ["animal", "plant"], structure: "Mikrofilamentlar, oraliq filamentlar va mikronaychalar tarmog‘i.", fn: "Hujayra shaklini saqlaydi, organoidlar va pufakchalarni tashiydi, harakatda ishtirok etadi.", color: "#9aa7b8" },
  { id: "chloroplast", uz: "Xloroplastlar", en: "Chloroplasts", cells: ["plant"], structure: "Ikki membranali; ichida tilakoidlar taxlami (granalar) va stroma; xlorofill bor; o‘z DNKsi bor.", fn: "Fotosintez: yorug‘lik energiyasidan foydalanib CO₂ va suvdan glyukoza hosil qiladi, O₂ ajraladi.", fact: "Uzunligi ≈ 5–10 µm.", color: "#3fa34d" },
  { id: "vacuole", uz: "Markaziy vakuol", en: "Central vacuole", cells: ["plant"], structure: "Tonoplast membranasi bilan o‘ralgan, hujayra sap bilan to‘lgan yirik pufak; hujayra hajmining katta qismini egallashi mumkin.", fn: "Suv, ionlar va zaxira moddalarni saqlaydi; turgor bosimini hosil qiladi.", color: "#a9d8f5" },
  { id: "cell-wall", uz: "Hujayra devori (sellyuloza)", en: "Cell wall", cells: ["plant"], structure: "Asosan sellyuloza tolalaridan iborat qattiq qobiq, membranadan tashqarida.", fn: "Hujayraga shakl va mustahkamlik beradi, ortiqcha suv kirib yorilishidan saqlaydi.", color: "#7a9a3a" },
  { id: "bact-wall", uz: "Hujayra devori (peptidoglikan)", en: "Bacterial cell wall", cells: ["bacteria"], structure: "Peptidoglikan (mureyn) qatlami; Gram-musbatlarda qalin, Gram-manfiylarda yupqa va tashqi membrana bor.", fn: "Shaklni saqlaydi va osmotik yorilishdan himoya qiladi. Ko‘plab antibiotiklar aynan shu qatlamga ta’sir qiladi.", color: "#c9a34a" },
  { id: "capsule", uz: "Kapsula", en: "Capsule", cells: ["bacteria"], structure: "Devor tashqarisidagi polisaxarid shilliq qavat (hamma bakteriyalarda bo‘lmaydi).", fn: "Qurib qolishdan va immun hujayralardan himoya qiladi, sirtlarga yopishishga yordam beradi.", color: "#e8dcb0" },
  { id: "nucleoid", uz: "Nukleoid", en: "Nucleoid", cells: ["bacteria"], structure: "Membrana bilan o‘ralmagan soha; odatda bitta halqasimon DNK molekulasi.", fn: "Bakteriyaning asosiy irsiy axboroti shu yerda joylashgan.", color: "#8b6fd6" },
  { id: "plasmid", uz: "Plazmidalar", en: "Plasmids", cells: ["bacteria"], structure: "Kichik halqasimon DNK molekulalari.", fn: "Qo‘shimcha genlarni (masalan, antibiotiklarga chidamlilik) tashiydi; boshqa bakteriyalarga o‘tishi mumkin.", color: "#d65fa0" },
  { id: "flagellum", uz: "Xivchin", en: "Flagellum", cells: ["bacteria"], structure: "Flagellin oqsilidan iborat uzun spiral ip va membranadagi «motor».", fn: "Aylanma harakat orqali bakteriyani suyuqlikda harakatlantiradi.", color: "#6b7280" },
  { id: "pili", uz: "Pililar (fimbriyalar)", en: "Pili", cells: ["bacteria"], structure: "Sirtdagi qisqa, ingichka oqsil iplar.", fn: "Sirtlarga yopishish va ayrim turlarida DNK almashinuvi (konyugatsiya).", color: "#9ca3af" },
];

export const ORGANELLE_BY_ID = Object.fromEntries(ORGANELLES.map((o) => [o.id, o]));

export function organellesOf(type: CellType) {
  return ORGANELLES.filter((o) => o.cells.includes(type));
}

/** Rows for the animal vs plant comparison table. */
export function compareCells(a: CellType, b: CellType) {
  return ORGANELLES.filter((o) => o.cells.includes(a) || o.cells.includes(b)).map((o) => ({ id: o.id, uz: o.uz, a: o.cells.includes(a), b: o.cells.includes(b) }));
}
