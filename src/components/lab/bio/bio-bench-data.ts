/* ATLAS BIO equipment catalogue (no three.js, safe for the main bundle). */

export type BioCategory = "microscopy" | "samples" | "molecular" | "culture" | "models" | "safety";

export const BIO_CATEGORY_UZ: Record<BioCategory, string> = {
  microscopy: "Mikroskopiya",
  samples: "Namunalar bilan ishlash",
  molecular: "Molekulyar biologiya",
  culture: "Hujayra va mikroorganizmlar o‘stirish",
  models: "Anatomik va biologik modellar",
  safety: "Biologik xavfsizlik",
};

export interface BioApparatus {
  id: string;
  uz: string;
  en?: string;
  category: BioCategory;
  use: string;
  how?: string;
  units?: string;
  experiments?: string[];
  safety?: string;
  /** opens a dedicated module of the biology lab */
  opens?: string;
  /** discovery-mode framing radius, m */
  focus?: number;
  /** installed in the room (cannot be moved) */
  fixed?: boolean;
}

export const BIO_APPARATUS: BioApparatus[] = [
  /* microscopy */
  { id: "microscope", uz: "Yorug‘lik mikroskopi", en: "Compound microscope", category: "microscopy", use: "Hujayra va to‘qimalarni kattalashtirib ko‘rish.", how: "Umumiy kattalashtirish = obyektiv × okular (masalan 40× · 10× = 400×). Avval kichik obyektivda fokus topiladi, so‘ng kattasiga o‘tiladi; 100× obyektiv immersion moyi bilan ishlaydi.", units: "Kattalashtirish 40×–1000×, ajrata olish ≈ 0,2 µm", experiments: ["Piyoz po‘sti hujayralari", "Qon surtmasi", "Mitoz bosqichlari"], opens: "microscope", focus: 0.2 },
  { id: "digiscope", uz: "Raqamli mikroskop va monitor", en: "Digital microscope", category: "microscopy", use: "Mikroskop tasvirini kamera orqali ekranga chiqarish — butun sinf birga ko‘radi, rasm va o‘lchov olinadi.", how: "Okular o‘rniga CMOS kamera; dastur kalibrlangan shkala bilan uzunlik o‘lchaydi.", units: "Tasvir 1920×1080, o‘lchov µm da", opens: "microscope", focus: 0.3, fixed: true },
  { id: "slides", uz: "Buyum va qoplag‘ich oynalar", en: "Slides and cover slips", category: "microscopy", use: "Namuna yupqa qatlam qilib buyum oynasiga joylanadi va qoplag‘ich oyna bilan yopiladi.", how: "Qoplag‘ich oyna 45° burchak ostida tushiriladi — havo pufakchasi qolmaydi.", units: "76 × 26 mm, qoplag‘ich 22 × 22 mm", opens: "microscope" },

  /* samples */
  { id: "pipette", uz: "Pipetka", category: "samples", use: "Aniq hajmdagi suyuqlikni o‘tkazish." },
  { id: "dropper", uz: "Tomizgich", category: "samples", use: "Bo‘yoq yoki suvni tomchilab qo‘shish." },
  { id: "micropipette", uz: "Mikropipetkalar (P20, P200, P1000)", en: "Micropipettes", category: "samples", use: "Mikrolitr hajmdagi suyuqlikni aniq o‘lchab o‘tkazish — PCR, elektroforez, ELISA uchun asosiy asbob.", how: "Hajm g‘ildirak bilan o‘rnatiladi; uchlik kiyiladi; tugma birinchi to‘xtashgacha bosilib suyuqlik olinadi, ikkinchi to‘xtashgacha bosilib to‘liq chiqariladi. Uchlik har namunada almashtiriladi.", units: "P20: 2–20 µL, P200: 20–200 µL, P1000: 100–1000 µL", experiments: ["PCR aralashmasi", "Gelga namuna yuklash"], focus: 0.18 },
  { id: "rack", uz: "Probirkalar shtativi", category: "samples", use: "Probirkalarni tik holda saqlash." },
  { id: "petri", uz: "Petri likopchalari", category: "samples", use: "Ozuqa muhitida (agar) mikroorganizmlar koloniyalarini o‘stirish.", how: "Likopcha teskari (qopqog‘i pastda) inkubatsiya qilinadi — kondensat agarga tomchilamaydi.", experiments: ["Bakteriyalar koloniyalari", "Antibiotik sezgirligi"] },
  { id: "jars", uz: "Biologik namunalar idishlari", category: "samples", use: "Fiksatsiyalangan namunalarni saqlash." },
  { id: "scale", uz: "Raqamli tarozi", category: "samples", use: "Massani o‘lchash.", units: "g, 0,01 g" },
  { id: "microfuge", uz: "Mikrosentrifuga", en: "Microcentrifuge", category: "samples", use: "1,5–2 mL probirkalardagi namunani tez cho‘ktirish (hujayralar, DNK).", how: "Probirkalar rotorga muvozanat bilan qo‘yiladi; 13 000 min⁻¹ da ≈ 16 000 × g.", units: "min⁻¹ yoki × g", focus: 0.16 },
  { id: "vortex", uz: "Vorteks aralashtirgich", en: "Vortex mixer", category: "samples", use: "Probirkadagi suyuqlikni bir necha soniyada aralashtirish.", focus: 0.12 },
  { id: "waterbath", uz: "Suv hammomi", en: "Water bath", category: "samples", use: "Namunalarni doimiy haroratda (masalan 37 °C) ushlab turish — fermentlar, transformatsiya.", units: "°C, ±0,1 °C", experiments: ["Fermentlar faolligi va harorat"], focus: 0.22 },

  /* molecular biology */
  { id: "pcr", uz: "PCR termotsikler", en: "Thermal cycler", category: "molecular", use: "DNK bo‘lagini polimeraza zanjir reaksiyasi bilan millionlab marta ko‘paytirish.", how: "Har tsiklda: denaturatsiya 95 °C (zanjirlar ajraladi) → yopishish 55–65 °C (praymerlar) → uzayish 72 °C (Taq polimeraza). 30 tsiklda nazariy ko‘payish 2³⁰ ≈ 10⁹.", units: "°C, tsikllar soni", experiments: ["DNK amplifikatsiyasi"], opens: "nucleic", focus: 0.2 },
  { id: "gel", uz: "Gel-elektroforez kamerasi va tok manbai", en: "Gel electrophoresis", category: "molecular", use: "DNK bo‘laklarini uzunligi bo‘yicha ajratish.", how: "DNK manfiy zaryadli (fosfatlar), shuning uchun anod (+) tomon harakatlanadi; agaroza gel to‘ri kalta bo‘laklarni tezroq o‘tkazadi. Uzunlik marker (ladder) bilan solishtirib aniqlanadi.", units: "Kuchlanish 80–150 V, uzunlik bp (asos juftlari)", experiments: ["PCR mahsulotini tekshirish", "DNK barmoq izi"], safety: "Yuqori kuchlanish: qopqoq yopiq holda ishlatiladi. DNK bo‘yoqlari uchun qo‘lqop.", focus: 0.25 },
  { id: "dnamodel", uz: "DNK qo‘sh spirali modeli", en: "DNA double-helix model", category: "models", use: "B-DNK tuzilishini ko‘rsatish: 10,5 asos jufti bir aylanishda, qadami 3,4 nm, diametri 2 nm; katta va kichik ariqchalar.", how: "Model nisbatlari haqiqiy B-DNK parametrlariga mos (masshtab ≈ 5·10⁸ : 1).", opens: "nucleic", focus: 0.75, fixed: true },

  /* culture */
  { id: "biosafety", uz: "Biologik xavfsizlik shkafi (II sinf)", en: "Class II biosafety cabinet", category: "culture", use: "Hujayra kulturalari va mikroorganizmlar bilan steril ishlash: namunani ham, ishlovchini ham himoya qiladi.", how: "HEPA filtrdan o‘tgan havo yuqoridan pastga oqadi (≈ 0,3–0,5 m/s), old panjaradan so‘rib olinadi — havo pardasi hosil bo‘ladi. Ish oldidan va keyin 70 % etanol bilan artiladi; UV lampa faqat shkaf bo‘sh bo‘lganda yoqiladi.", units: "Havo oqimi, m/s", experiments: ["Bakteriyalarni ekish", "Hujayra kulturasi"], safety: "Bu tortish shkafi emas: zaharli kimyoviy bug‘lar uchun ishlatilmaydi.", focus: 0.75, fixed: true },
  { id: "incubator", uz: "CO₂ inkubatori", en: "CO₂ incubator", category: "culture", use: "Hujayra va bakteriyalarni optimal sharoitda o‘stirish.", how: "Sutemizuvchilar hujayralari uchun 37 °C, 5 % CO₂ (bikarbonat bufer pH ≈ 7,4) va ≈ 95 % namlik ushlanadi; ichki shisha eshik ochilganda harorat kam yo‘qoladi.", units: "°C, % CO₂, % nisbiy namlik", experiments: ["Bakteriyalar o‘sish egri chizig‘i"], focus: 0.55, fixed: true },
  { id: "freezer", uz: "−80 °C muzlatgich", en: "Ultra-low freezer", category: "culture", use: "DNK, fermentlar, hujayra va bakteriya zaxiralarini uzoq saqlash.", how: "Kaskadli sovitish; eshik qisqa ochiladi, namunalar qutilar va shtativlarda yozuvli saqlanadi.", units: "°C (−86 … −50)", safety: "Quruq muz va −80 °C yuzalar sovuq kuyish beradi — krio qo‘lqop.", focus: 0.6, fixed: true },
  { id: "autoclave", uz: "Avtoklav", en: "Autoclave", category: "culture", use: "Ozuqa muhitlari, asboblar va biologik chiqindilarni sterillash.", how: "To‘yingan bug‘ 121 °C va ≈ 1 bar ortiqcha bosimda kamida 15 daqiqa — bakteriya sporalari ham nobud bo‘ladi. Indikator lenta qorayishi sterillash bo‘lganini ko‘rsatadi.", units: "°C, bar, daqiqa", safety: "Bosim tushmaguncha qopqoq ochilmaydi.", focus: 0.45, fixed: true },
  { id: "growshelf", uz: "O‘simlik o‘stirish javoni", en: "Plant growth shelf", category: "culture", use: "Fotosintez, tropizmlar va o‘sish tajribalari uchun boshqariladigan yorug‘lik.", how: "Qizil (≈ 660 nm) va ko‘k (≈ 450 nm) LEDlar — xlorofill eng ko‘p yutadigan to‘lqinlar; yorug‘lik davri taymer bilan.", units: "Yorug‘lik µmol·m⁻²·s⁻¹, soat/kun", experiments: ["Fotosintez va yorug‘lik", "Fototropizm"], focus: 0.6, fixed: true },

  /* models */
  { id: "cellmodel", uz: "Hujayra modeli", category: "models", use: "Bosing — 3D hujayra ko‘rinishi ochiladi.", opens: "cell" },
  { id: "torso", uz: "Anatomik tana modeli", category: "models", use: "Bosing — 3D anatomiya ko‘rinishi ochiladi.", opens: "anatomy" },
  { id: "skeleton", uz: "Odam skeleti modeli", en: "Human skeleton", category: "models", use: "Katta yoshli odam skeleti: 206 ta suyak; o‘q skeleti (bosh suyagi, umurtqa, qovurg‘alar) va qo‘l-oyoq skeleti.", how: "Model sxematik — suyaklar soddalashtirilgan, lekin nisbatlar 170 cm bo‘yli odamga mos.", opens: "anatomy", focus: 0.9, fixed: true },
  { id: "brainmodel", uz: "Miya modeli", category: "models", use: "Katta yarim sharlar, miyacha va miya ustuni.", opens: "brain", focus: 0.25 },
  { id: "screen", uz: "Interaktiv ilmiy ekran", category: "models", use: "Biologik tajribalar to‘plami. Bosing — tajribalar ochiladi.", opens: "experiments" },

  /* safety */
  { id: "biohazard", uz: "Biologik chiqindilar qutisi", en: "Biohazard waste bin", category: "safety", use: "Ifloslangan uchliklar, qo‘lqoplar va kulturalar alohida yig‘ilib, avtoklavda sterillanadi.", how: "Qizil/sariq qop biohazard belgisi bilan; o‘tkir buyumlar — alohida qattiq konteynerda.", focus: 0.3 },
  { id: "eyewash", uz: "Rakovina va ko‘z yuvish moslamasi", category: "safety", use: "Qo‘l yuvish va ko‘zga tushgan moddani darhol yuvish.", how: "Ko‘z kamida 15 daqiqa yuviladi.", focus: 0.55, fixed: true },
  { id: "coats", uz: "Xalatlar va qo‘lqoplar", en: "Lab coats and glove dispensers", category: "safety", use: "Laboratoriyada xalat, qo‘lqop va ko‘zoynak majburiy; xalat laboratoriyadan tashqariga olib chiqilmaydi.", focus: 0.5, fixed: true },
];

export const BIO_APPARATUS_BY_ID = Object.fromEntries(BIO_APPARATUS.map((a) => [a.id, a])) as Record<string, BioApparatus>;

/** Camera presets for the biology room (target inside the room, metres). */
export type BioView = "room" | "bench" | "culture" | "molecular" | "anatomy" | "safety" | "plants";
export const BIO_VIEWS: Record<BioView, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  room: { label: "Butun xona", pos: [0.45, 1.4, 4.7], target: [0.1, 0.15, 0.9] },
  bench: { label: "Ish stoli", pos: [0, 0.42, 0.75], target: [0, 0.1, 0] },
  culture: { label: "Steril ish va kultura", pos: [-0.45, 0.7, 1.6], target: [-1.9, 0.25, 0.6] },
  molecular: { label: "Molekulyar biologiya", pos: [1.75, 0.55, 1.0], target: [1.8, 0.08, -0.15] },
  anatomy: { label: "Anatomiya va DNK modeli", pos: [0.0, 0.75, 4.3], target: [-0.2, 0.0, 2.4] },
  safety: { label: "Xavfsizlik", pos: [0.5, 0.6, 1.4], target: [2.4, 0.1, 1.0] },
  plants: { label: "O‘simliklar javoni", pos: [1.1, 0.5, 2.9], target: [2.45, 0.1, 2.95] },
};
