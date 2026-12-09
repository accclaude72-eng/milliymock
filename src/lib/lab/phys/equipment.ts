/* ATLAS PHYS room equipment catalogue (pure data, safe for the main bundle). */

export interface PhysEquipment {
  id: string;
  uz: string;
  en: string;
  use: string;
  how?: string;
  units?: string;
  experiments?: string[];
  safety?: string;
  /** discovery-mode framing radius, m */
  focus: number;
}

export const PHYS_EQUIPMENT: PhysEquipment[] = [
  {
    id: "gridboard",
    uz: "O‘lchov to‘ri (shkala devori)",
    en: "Measurement grid board",
    use: "Tajriba orqasidagi 1 cm va 10 cm katakli shkala: mayatnik amplitudasi, prujina cho‘zilishi va to‘lqin balandligini ko‘z bilan o‘qish uchun.",
    how: "Stol sathidan boshlab santimetrda raqamlangan. Parallaks xatosini kamaytirish uchun ko‘z o‘lchanayotgan nuqta sathida turishi kerak.",
    units: "cm, eng kichik bo‘linma 1 cm",
    experiments: ["Matematik mayatnik", "Prujinali mayatnik", "Turg‘un to‘lqinlar"],
    focus: 1.0,
  },
  {
    id: "oscilloscope",
    uz: "Raqamli ossillograf",
    en: "Digital oscilloscope",
    use: "Kuchlanishning vaqt bo‘yicha o‘zgarishini ekranda ko‘rsatadi: davr, chastota, amplituda va faza farqini o‘lchaydi.",
    how: "Gorizontal o‘q — vaqt (masalan 1 ms/bo‘linma), vertikal — kuchlanish (V/bo‘linma). Trigger signalni ekranda to‘xtatib turadi. Chastota f = 1/T.",
    units: "V/bo‘linma, s/bo‘linma; tarmoqli kenglik 100 MHz",
    experiments: ["RC zanjir: zaryadlanish", "Turg‘un to‘lqinlar"],
    focus: 0.3,
  },
  {
    id: "funcgen",
    uz: "Signal (funksiya) generatori",
    en: "Function generator",
    use: "Sinus, to‘g‘ri burchakli va arrasimon signal hosil qiladi — tebranish va rezonans tajribalarida manba.",
    how: "Chastota, amplituda va doimiy siljish alohida sozlanadi; chiqish qarshiligi odatda 50 Ω.",
    units: "Hz, V (cho‘qqidan cho‘qqigacha)",
    experiments: ["Turg‘un to‘lqinlar", "Rezonans"],
    focus: 0.25,
  },
  {
    id: "psu",
    uz: "Laboratoriya o‘zgarmas tok manbai",
    en: "DC power supply",
    use: "Zanjirlarga barqaror kuchlanish yoki tok beradi.",
    how: "Kuchlanish (CV) yoki tok cheklovi (CC) rejimida ishlaydi; tok cheklovi qisqa tutashuvda zanjirni himoya qiladi.",
    units: "0–30 V, 0–5 A",
    experiments: ["Om qonuni", "RC zanjir"],
    safety: "Ulanishlarni manba o‘chiq holatda bajaring.",
    focus: 0.22,
  },
  {
    id: "multimeter",
    uz: "Raqamli multimetr",
    en: "Digital multimeter",
    use: "Kuchlanish, tok, qarshilik va sig‘imni o‘lchaydi.",
    how: "Voltmetr zanjirga parallel, ampermetr ketma-ket ulanadi. Ampermetr rejimida kuchlanish manbaiga to‘g‘ridan-to‘g‘ri ulash asbobni ishdan chiqaradi.",
    units: "V, A, Ω, F",
    experiments: ["Om qonuni", "Ketma-ket va parallel ulash"],
    focus: 0.18,
  },
  {
    id: "opticalbench",
    uz: "Optik skameyka va lazer",
    en: "Optical bench with laser",
    use: "Linza, ko‘zgu va to‘siqlarni bir o‘qda joylashtirib, tasvir hosil bo‘lishi va difraksiyani o‘rganish.",
    how: "Rels bo‘ylab mm shkala bor; linza formulasi 1/f = 1/d + 1/d′ masofalarni o‘lchab tekshiriladi. Qizil lazer to‘lqin uzunligi ≈ 650 nm.",
    units: "mm, dioptriya",
    experiments: ["Yupqa linza", "Yorug‘lik sinishi"],
    safety: "Lazer nuriga va uning ko‘zgudagi aksiga to‘g‘ridan-to‘g‘ri qaramang (2-sinf lazer).",
    focus: 0.55,
  },
  {
    id: "vandegraaff",
    uz: "Van de Graaf generatori",
    en: "Van de Graaff generator",
    use: "Ishqalanish va lenta yordamida metall sferada katta statik zaryad to‘playdi — elektr maydon va chaqmoqni namoyish qilish uchun.",
    how: "Rezina lenta zaryadni gumbazga tashiydi; sfera radiusi R bo‘lsa, havo teshilishigacha kuchlanish ≈ 3·10⁶ V/m · R (R = 0,2 m da ≈ 600 kV). Tok juda kichik bo‘lgani uchun maktab modellari odatda xavfsiz.",
    units: "kV",
    safety: "Yurak stimulyatori bo‘lganlar va elektronika yaqinlashmasin; uchqun tashlagich bilan zaryadsizlantiriladi.",
    focus: 0.55,
  },
  {
    id: "constants",
    uz: "Fizik doimiylar jadvali",
    en: "Physical constants board",
    use: "Hisoblashlarda ishlatiladigan asosiy doimiylar (CODATA 2018). 2019-yildan c, h, e, k_B va N_A qiymatlari SI ta’rifi bo‘yicha aniq.",
    focus: 0.6,
  },
  {
    id: "siunits",
    uz: "SI asosiy birliklari",
    en: "SI base units",
    use: "Yettita asosiy birlik: metr, kilogramm, sekund, amper, kelvin, mol, kandela — qolgan barcha birliklar ulardan hosil qilinadi.",
    focus: 0.6,
  },
];

export const PHYS_EQUIPMENT_BY_ID = Object.fromEntries(PHYS_EQUIPMENT.map((e) => [e.id, e])) as Record<string, PhysEquipment>;

/** CODATA 2018 values; exact ones are defining constants of the 2019 SI. */
export const CONSTANTS: { sym: string; name: string; value: string; exact: boolean }[] = [
  { sym: "c", name: "Yorug‘lik tezligi", value: "299 792 458 m/s", exact: true },
  { sym: "h", name: "Plank doimiysi", value: "6,626 070 15 × 10⁻³⁴ J·s", exact: true },
  { sym: "e", name: "Elementar zaryad", value: "1,602 176 634 × 10⁻¹⁹ C", exact: true },
  { sym: "k_B", name: "Bolsman doimiysi", value: "1,380 649 × 10⁻²³ J/K", exact: true },
  { sym: "N_A", name: "Avogadro soni", value: "6,022 140 76 × 10²³ mol⁻¹", exact: true },
  { sym: "R", name: "Gaz doimiysi", value: "8,314 462 618… J/(mol·K)", exact: true },
  { sym: "G", name: "Gravitatsiya doimiysi", value: "6,674 30 × 10⁻¹¹ N·m²/kg²", exact: false },
  { sym: "g_n", name: "Erkin tushish tezlanishi (standart)", value: "9,806 65 m/s²", exact: true },
];

export const SI_UNITS: [string, string, string][] = [
  ["Uzunlik", "metr", "m"],
  ["Massa", "kilogramm", "kg"],
  ["Vaqt", "sekund", "s"],
  ["Tok kuchi", "amper", "A"],
  ["Harorat", "kelvin", "K"],
  ["Modda miqdori", "mol", "mol"],
  ["Yorug‘lik kuchi", "kandela", "cd"],
];
