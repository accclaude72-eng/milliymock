/*
 * ATLAS CHEM equipment catalogue: shown in the sidebar, the inspector and discovery mode.
 * Pure data (no three.js). Sizes are the real dimensions the 3D models are built to.
 */

export type ApparatusCategory = "glass" | "measure" | "heat" | "support" | "safety" | "room";

export const CATEGORY_UZ: Record<ApparatusCategory, string> = {
  glass: "Shisha idishlar",
  measure: "O‘lchov asboblari",
  heat: "Qizdirish va reaksiya jihozlari",
  support: "Yordamchi jihozlar",
  safety: "Xavfsizlik",
  room: "Laboratoriya jihozlari",
};

export interface ApparatusInfo {
  id: string;
  uz: string;
  en: string;
  category: ApparatusCategory;
  /** what it is for */
  use: string;
  /** how it works / how it is used correctly */
  how?: string;
  material: string;
  /** typical experiments that use it */
  experiments?: string[];
  /** measured quantity, units and resolution */
  units?: string;
  /** real size the model is built to */
  size?: string;
  safety?: string;
}

export const APPARATUS: ApparatusInfo[] = [
  /* ---------- glassware ---------- */
  {
    id: "beaker",
    uz: "Kimyoviy stakan",
    en: "Beaker (Griffin)",
    category: "glass",
    use: "Eritmalarni aralashtirish, qizdirish va taxminiy hajm o‘lchash.",
    how: "Shkalasi taxminiy (±5 %). Aniq hajm kerak bo‘lsa — o‘lchov silindri, pipetka yoki byuretka ishlatiladi. Tumshug‘i suyuqlikni quyish uchun.",
    material: "Borosilikat shisha 3.3 (issiqlikka chidamli)",
    experiments: ["Neytrallanish", "Cho‘kma hosil bo‘lishi", "Eritma tayyorlash"],
    units: "mL, shkala qadami 25–50 mL",
    size: "250 mL: Ø 70 × 95 mm, devor ≈ 1,5 mm",
  },
  {
    id: "flask",
    uz: "Konussimon kolba (Erlenmeyer)",
    en: "Erlenmeyer flask",
    category: "glass",
    use: "Aralashtirishda sachramaydi; titrlash va gaz ajralishi tajribalari.",
    how: "Tor bo‘yni bug‘lanishni kamaytiradi, keng tubi aylantirib aralashtirishga qulay. Titrlashda byuretka ostiga qo‘yiladi.",
    material: "Borosilikat shisha",
    experiments: ["Titrlash", "Metall + kislota (gaz ajralishi)", "Marmar + kislota"],
    units: "mL (taxminiy shkala)",
    size: "250 mL: tubi Ø 85 mm, bo‘yni Ø 34 mm, balandligi 135 mm",
  },
  {
    id: "tube",
    uz: "Probirka",
    en: "Test tube",
    category: "glass",
    use: "Kichik miqdordagi moddalar bilan tajriba va qizdirish.",
    how: "Qizdirishda og‘zi o‘zingizga va boshqalarga qaratilmaydi, qisqich bilan 45° burchakda ushlanadi.",
    material: "Shisha",
    experiments: ["Sifat reaksiyalari", "Termik parchalanish"],
    size: "16 × 150 mm, devor 0,9 mm",
  },
  {
    id: "rbflask",
    uz: "Tubi yumaloq kolba",
    en: "Round-bottom flask",
    category: "glass",
    use: "Bir tekis qizdirish talab qilinadigan sintez, qaytarma sovutish (reflyuks) va haydash.",
    how: "Shar shakli issiqlikni bir tekis taqsimlaydi va vakuumga chidaydi. Isitish qobig‘i yoki suv hammomida qizdiriladi, o‘zi tik turmaydi — halqa yoki qisqich kerak.",
    material: "Borosilikat shisha, NS 29/32 shlifli bo‘yin",
    experiments: ["Reflyuks", "Haydash (distillyatsiya)", "Efir sintezi"],
    units: "mL (nominal hajm)",
    size: "250 mL: shar Ø 85 mm",
  },
  {
    id: "condenser",
    uz: "Libix sovutgichi",
    en: "Liebig condenser",
    category: "glass",
    use: "Bug‘ni sovitib suyuqlikka aylantiradi: haydash va reflyuksda.",
    how: "Ichki naycha atrofidagi g‘ilofdan sovuq suv pastki shtutserdan kirib yuqoridan chiqadi (qarama-qarshi oqim). Shunday qilinsa g‘ilof to‘liq to‘ladi va sovitish samarali bo‘ladi.",
    material: "Borosilikat shisha, rezina shlanglar",
    experiments: ["Haydash", "Reflyuks"],
    size: "Ishchi uzunligi 300 mm",
  },
  {
    id: "sepfunnel",
    uz: "Ajratgich voronka",
    en: "Separatory funnel",
    category: "glass",
    use: "Bir-birida aralashmaydigan suyuqliklarni (masalan, suv va organik erituvchi) ajratish, ekstraksiya.",
    how: "Chayqatilgandan keyin bosim kranni ochib chiqariladi. Qatlamlar ajralgach, pastki qatlam kran orqali chiqariladi, yuqorisi — og‘zidan.",
    material: "Borosilikat shisha, PTFE kran",
    experiments: ["Ekstraksiya", "Qatlamlarni ajratish"],
    size: "250 mL, nok shaklida",
  },
  {
    id: "cylinder",
    uz: "O‘lchov silindri",
    en: "Graduated cylinder",
    category: "glass",
    use: "Suyuqlik hajmini o‘lchash (stakandan aniqroq).",
    how: "Hajm menisk pastki chetidan, ko‘z menisk sathida turgan holda o‘qiladi.",
    material: "Shisha / polipropilen",
    experiments: ["Eritma tayyorlash", "Zichlikni aniqlash"],
    units: "mL, 100 mL silindrda bo‘linma 1 mL, aniqlik ±0,5 mL",
  },
  {
    id: "volumetric",
    uz: "O‘lchov kolbasi",
    en: "Volumetric flask",
    category: "glass",
    use: "Aniq konsentratsiyali eritma tayyorlash (belgigacha to‘ldiriladi).",
    how: "Modda oz suvda eritiladi, so‘ng menisk bo‘yindagi halqa belgiga tekkuncha suv qo‘shiladi va tiqin bilan yopib aralashtiriladi. Qizdirilmaydi.",
    material: "Shisha, A sinf",
    experiments: ["Standart eritma tayyorlash", "Suyultirish"],
    units: "100 mL ± 0,10 mL (A sinf, 20 °C)",
  },
  { id: "pipette", uz: "Pipetka", en: "Volumetric pipette", category: "glass", use: "Aniq hajmdagi suyuqlikni olish va o‘tkazish.", how: "Faqat noksimon rezina yoki pipetka nasosi bilan to‘ldiriladi — og‘iz bilan emas.", material: "Shisha", experiments: ["Titrlash (alikvota olish)"], units: "10 mL ± 0,02 mL" },
  { id: "dropper", uz: "Tomizgich", en: "Dropper", category: "glass", use: "Suyuqlikni tomchilab qo‘shish (indikator).", material: "Shisha + rezina", experiments: ["Indikator qo‘shish"], units: "1 tomchi ≈ 0,05 mL" },
  { id: "rod", uz: "Shisha tayoqcha", en: "Glass rod", category: "glass", use: "Eritmalarni aralashtirish va suyuqlikni yo‘naltirib quyish.", material: "Shisha" },
  { id: "watchglass", uz: "Soat oynasi", en: "Watch glass", category: "glass", use: "Qattiq moddani tortish, stakanni yopish, kichik miqdorni bug‘latish.", material: "Shisha", size: "Ø 80 mm" },
  { id: "petri", uz: "Petri likopchasi", en: "Petri dish", category: "glass", use: "Kristallanishni kuzatish, kichik namunalar bilan ishlash.", material: "Shisha yoki polistirol", size: "Ø 90 × 15 mm" },
  { id: "funnel", uz: "Voronka", en: "Filter funnel", category: "glass", use: "Suyuqlikni quyish va filtr qog‘ozi bilan cho‘kmani ajratish (filtrlash).", how: "Filtr qog‘ozi to‘rtga buklab konus qilinadi; voronka uchi qabul qiluvchi idish devoriga tegib turadi.", material: "Shisha", experiments: ["Cho‘kmani filtrlash"], size: "Ø 75 mm, 60°" },
  { id: "bottle", uz: "Reaktiv shishasi", en: "Reagent bottle", category: "glass", use: "Reaktivlarni saqlash; yorlig‘ida formula va xavf belgilari bo‘ladi.", how: "Yorug‘likda parchalanadigan moddalar (AgNO₃, H₂O₂) jigarrang shishada saqlanadi.", material: "Shisha, qopqoqli" },
  { id: "gasjar", uz: "Gaz yig‘ish idishi", en: "Gas jar", category: "glass", use: "Ajralgan gazni yig‘ish va yonish tajribalari.", material: "Shisha" },

  /* ---------- measurement ---------- */
  { id: "scale", uz: "Raqamli tarozi", en: "Top-pan balance", category: "measure", use: "Moddalar massasini o‘lchash.", how: "Idish qo‘yilib «Tara» bosiladi — so‘ng faqat modda massasi ko‘rsatiladi.", material: "Elektron qurilma", experiments: ["Massani tortish"], units: "g, aniqlik 0,01 g" },
  {
    id: "balance",
    uz: "Analitik tarozi",
    en: "Analytical balance",
    category: "measure",
    use: "Juda aniq massa o‘lchash: standart eritma uchun modda tortish.",
    how: "Shamol va harorat o‘lchovga ta’sir qiladi, shuning uchun pallasi oynali shkaf (shamoldan himoya) ichida. Avval suv pufakchasi bo‘yicha gorizontal o‘rnatiladi, issiq idish tortilmaydi.",
    material: "Elektromagnit kuch kompensatsiyali datchik, shisha shkaf",
    experiments: ["Standart eritma tayyorlash", "Gravimetrik tahlil"],
    units: "g, aniqlik 0,0001 g (0,1 mg)",
    size: "Palla Ø 90 mm",
  },
  {
    id: "spectro",
    uz: "Spektrofotometr",
    en: "UV-Vis spectrophotometer",
    category: "measure",
    use: "Eritmaning yorug‘lik yutilishini o‘lchab konsentratsiyani aniqlash.",
    how: "Bera–Lambert qonuni: A = ε·l·c. Avval toza erituvchi bilan nol (blank) qilinadi, so‘ng kyuvetadagi namunaning yutilishi tanlangan to‘lqin uzunligida o‘lchanadi.",
    material: "Optik qurilma, 1 cm kvars/plastik kyuvetalar",
    experiments: ["Kalibrlash egri chizig‘i", "Mis(II) ionlari konsentratsiyasi"],
    units: "Yutilish A (o‘lchamsiz), λ 190–1100 nm",
  },
  {
    id: "phmeter",
    uz: "pH-metr",
    en: "pH meter",
    category: "measure",
    use: "Eritmaning pH qiymatini elektrod yordamida o‘lchash.",
    how: "Shisha elektrod H⁺ faolligiga bog‘liq potensial hosil qiladi (25 °C da ≈ 59,2 mV/pH). Har kuni pH 4, 7, 10 bufer eritmalarida kalibrlanadi, o‘lchovlar orasida distillangan suv bilan yuviladi.",
    material: "Elektron qurilma, shisha kombinatsiyalangan elektrod",
    experiments: ["Titrlash egri chizig‘i", "Bufer eritmalar"],
    units: "pH 0–14, aniqlik ±0,01",
  },
  { id: "conductivity", uz: "Konduktometr", en: "Conductivity meter", category: "measure", use: "Eritmaning elektr o‘tkazuvchanligini o‘lchash — ionlar konsentratsiyasini baholash.", how: "Ikki elektrod orasidagi qarshilik o‘zgaruvchan tok bilan o‘lchanadi; natija 25 °C ga keltiriladi.", material: "Elektron qurilma, platina elektrodlar", experiments: ["Kuchli va kuchsiz elektrolitlar", "Konduktometrik titrlash"], units: "µS/cm, mS/cm" },
  { id: "thermometer", uz: "Termometr", en: "Thermometer", category: "measure", use: "Harorat o‘zgarishini kuzatish. Simulyatsiyadagi ko‘rsatkich kalorimetrik hisobdan olinadi.", material: "Shisha, rangli spirt", units: "°C, bo‘linma 1 °C" },

  /* ---------- heating & reaction ---------- */
  { id: "stirrer", uz: "Magnitli aralashtirgich (isitgichli)", en: "Hot plate stirrer", category: "heat", use: "Eritmani bir tekis aralashtirish va isitish.", how: "Ichidagi aylanuvchi magnit idishdagi PTFE qoplamali magnit tayoqchani aylantiradi. Plita 340 °C gacha qiziydi — sovuguncha ogohlantiruvchi chiroq yonib turadi.", material: "Keramik plita, elektron boshqaruv", experiments: ["Titrlash", "Eritish"], units: "aylanish 100–1500 min⁻¹, harorat °C" },
  { id: "mantle", uz: "Isitish qobig‘i", en: "Heating mantle", category: "heat", use: "Tubi yumaloq kolbani ochiq alangasiz, bir tekis qizdirish.", how: "Shisha tolali mato ichidagi qizdirgich sim kolbani o‘rab oladi; quvvat regulyator bilan boshqariladi. Yonuvchi erituvchilar uchun alangadan xavfsizroq.", material: "Shisha tola, nixrom sim", experiments: ["Reflyuks", "Haydash"], size: "250 mL kolba uchun" },
  {
    id: "centrifuge",
    uz: "Sentrifuga",
    en: "Benchtop centrifuge",
    category: "heat",
    use: "Cho‘kmani eritmadan tez ajratish: probirkalar katta tezlikda aylantiriladi.",
    how: "Probirkalar rotorga qarama-qarshi juft qilib, teng massada joylashtiriladi (muvozanat). Qopqoq yopilmaguncha ishga tushmaydi, to‘liq to‘xtamaguncha ochilmaydi. Nisbiy markazdan qochma kuch RCF = 1,118·10⁻⁵ · r(cm) · n².",
    material: "Po‘lat korpus, alyuminiy rotor",
    experiments: ["Cho‘kmani ajratish", "AgCl, BaSO₄ cho‘kmalari"],
    units: "min⁻¹ (rpm) yoki RCF (× g)",
  },
  { id: "lamp", uz: "Spirt lampasi", en: "Spirit lamp", category: "heat", use: "Moddalarni qizdirish.", material: "Shisha + pilik", safety: "Yonib turgan lampadan boshqasini yoqmang; qalpoqcha bilan o‘chiriladi." },
  { id: "burner", uz: "Gaz gorelkasi (Bunzen)", en: "Bunsen burner", category: "heat", use: "Yuqori haroratli alanga; yonish tajribalari.", how: "Havo teshigi ochilsa ko‘k (to‘liq yonish, ≈ 1500 °C), yopilsa sariq «xavfsiz» alanga bo‘ladi.", material: "Metall", safety: "Simulyatsiyada faqat ta’limiy tasvir." },
  { id: "dish", uz: "Chinni kosacha", en: "Evaporating dish", category: "heat", use: "Qattiq moddalarni qizdirish va bug‘latish.", material: "Chinni" },
  { id: "chamber", uz: "Virtual reaktor", en: "Virtual reaction chamber", category: "heat", use: "Xavfli yoki sanoat sharoitidagi reaksiyalarni faqat molekulyar darajada xavfsiz ko‘rsatish uchun.", material: "Virtual" },

  /* ---------- support ---------- */
  { id: "stand", uz: "Laboratoriya shtativi va qisqich", en: "Retort stand and clamp", category: "support", use: "Probirka, kolba, byuretka va sovutgichlarni mahkamlash.", material: "Po‘lat, quyma asos" },
  { id: "rack", uz: "Probirkalar shtativi", en: "Test tube rack", category: "support", use: "Probirkalarni tik holda saqlash.", material: "Polipropilen" },
  { id: "tongs", uz: "Tigel qisqichi", en: "Crucible tongs", category: "support", use: "Metall bo‘laklarini va issiq idishlarni ushlash.", material: "Zanglamas po‘lat" },
  { id: "spatula", uz: "Shpatel", en: "Spatula", category: "support", use: "Kukun va kristall moddalarni olish va tortishga solish.", material: "Zanglamas po‘lat" },
  { id: "washbottle", uz: "Yuvish shishasi", en: "Wash bottle", category: "support", use: "Distillangan suv bilan idish va elektrodlarni chayish, eritmani belgigacha to‘ldirish.", how: "Siqilganda bukilgan naychadan ingichka oqim chiqadi.", material: "Polietilen (LDPE)" },
  { id: "tray", uz: "Laboratoriya patnisi", en: "Lab tray", category: "support", use: "Reaktivlar va idishlarni tashish, to‘kilgan suyuqlikni ushlab qolish.", material: "Polipropilen" },
  { id: "turret", uz: "Xizmat kranlari", en: "Service turret", category: "room", use: "Stolga gaz, sovuq suv, vakuum va elektr ta’minoti.", how: "Kranlar rangli: sariq — gaz, ko‘k — suv, kulrang — vakuum.", material: "Xromlangan latun" },

  /* ---------- safety ---------- */
  { id: "goggles", uz: "Himoya ko‘zoynagi", en: "Safety goggles", category: "safety", use: "Ko‘zni sachrashlardan himoya qiladi — har qanday tajribada majburiy.", material: "Polikarbonat (EN 166)" },
  { id: "gloves", uz: "Himoya qo‘lqoplari", en: "Nitrile gloves", category: "safety", use: "Terini o‘yuvchi va zaharli moddalardan himoya qiladi.", material: "Nitril" },
  { id: "waste", uz: "Kimyoviy chiqindilar idishi", en: "Chemical waste container", category: "safety", use: "Ishlatilgan reaktivlar alohida yig‘iladi; rakovinaga to‘kilmaydi.", how: "Kislotalar, asoslar, og‘ir metallar va organik erituvchilar alohida idishlarga, yorliq bilan.", material: "Polietilen" },
  {
    id: "hood",
    uz: "Tortish shkafi",
    en: "Fume hood",
    category: "safety",
    use: "Zaharli, yonuvchi yoki yoqimsiz hidli bug‘lar bilan ishlash: bug‘lar so‘rib olinib tashqariga chiqariladi.",
    how: "Old oynasi (sash) imkon qadar pastda — 40 cm dan oshmasligi kerak. Havo oqimi oyna ochig‘ida ≈ 0,4–0,6 m/s; monitor ko‘rsatkichi past bo‘lsa ishlash to‘xtatiladi. Jihozlar old chetdan kamida 15 cm ichkarida qo‘yiladi.",
    material: "Kimyoviy chidamli laminat, xavfsizlik shishasi",
    experiments: ["Reflyuks", "Konsentrlangan kislotalar bilan ishlash", "Gaz ajraluvchi reaksiyalar"],
    units: "Havo oqimi tezligi, m/s",
    size: "1200 × 800 mm ish yuzasi",
  },
  { id: "eyewash", uz: "Ko‘z yuvish moslamasi va rakovina", en: "Sink with eyewash station", category: "safety", use: "Ko‘zga kimyoviy modda tushganda darhol yuvish.", how: "Ko‘z kamida 15 daqiqa davomida, qovoqlarni ochib turib yuviladi. Moslamaga 10 soniyada yetib borish mumkin bo‘lishi kerak (ANSI Z358.1).", material: "Zanglamas po‘lat, ABS" },
  { id: "shower", uz: "Xavfsizlik dushi", en: "Safety shower", category: "safety", use: "Kiyim yoki teriga ko‘p miqdorda kimyoviy modda to‘kilganda butun tanani yuvish.", how: "Uchburchak dastani tortish suvni darhol ochadi; kamida 15 daqiqa yuviladi, ifloslangan kiyim yechiladi.", material: "Galvanizlangan po‘lat" },
  { id: "extinguisher", uz: "O‘t o‘chirgich", en: "Fire extinguisher (CO₂)", category: "safety", use: "Yonuvchi suyuqlik va elektr jihozlari yong‘inini o‘chirish.", how: "PASS: chekani tortib oling, shlangni olov asosiga qarating, dastani bosing, yonma-yon harakatlantiring. Ishqoriy metallar yong‘inida CO₂ va suv ishlatilmaydi (D sinf kukuni kerak).", material: "Po‘lat ballon" },
  { id: "firstaid", uz: "Birinchi yordam qutisi", en: "First aid kit", category: "safety", use: "Kuyish, kesilish va kimyoviy jarohatlarda birinchi yordam.", material: "Plastik quti" },

  /* ---------- room ---------- */
  { id: "shelf", uz: "Reaktivlar javoni", en: "Reagent shelf", category: "room", use: "Reaktivlar sinflar bo‘yicha (kislotalar, asoslar, tuzlar) alohida saqlanadi.", material: "Metall" },
  { id: "wallcab", uz: "Osma shkaf", en: "Wall cabinet", category: "room", use: "Shisha idishlar va xavfsiz reaktivlarni oynali eshik ortida saqlash.", how: "Kislotalar va yonuvchi moddalar alohida, shamollatiladigan shkaflarda saqlanadi.", material: "Laminat, shisha eshiklar" },
];

export const APPARATUS_BY_ID = Object.fromEntries(APPARATUS.map((a) => [a.id, a])) as Record<string, ApparatusInfo>;

/** Real-size focus radius (m) used by discovery mode to frame an object. */
export const FOCUS_RADIUS: Record<string, number> = {
  hood: 0.75,
  eyewash: 0.55,
  shower: 0.8,
  extinguisher: 0.35,
  firstaid: 0.25,
  wallcab: 0.6,
  shelf: 0.45,
  balance: 0.2,
  spectro: 0.25,
  centrifuge: 0.22,
  phmeter: 0.2,
  conductivity: 0.15,
  turret: 0.15,
};

/** Room fixtures and instruments placed in the room: inspectable, not draggable across the bench. */
const ROOM_IDS = new Set(["wallcab", "turret", "hood", "rbflask", "sepfunnel", "funnel", "washbottle", "eyewash", "shower", "extinguisher", "firstaid", "conductivity", "balance", "spectro", "centrifuge", "phmeter", "tray", "waste:acid", "waste:org"]);
export const isFixed = (id: string) => ROOM_IDS.has(id) || (ROOM_IDS.has(id.split(":")[0]) && id.split(":")[0] !== "waste");
