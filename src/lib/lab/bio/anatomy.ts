/*
 * Human anatomy reference data for the educational 3D explorer. Facts are typical adult values
 * from OpenStax Anatomy & Physiology 2e (see SOURCES.md). Educational visualisation only — not
 * a medical or diagnostic tool.
 */

export type BodySystem = "skeletal" | "muscular" | "nervous" | "cardiovascular" | "respiratory" | "digestive" | "urinary" | "reproductive";

export const SYSTEMS: { id: BodySystem; uz: string; en: string; color: string; summary: string }[] = [
  { id: "skeletal", uz: "Skelet tizimi", en: "Skeletal system", color: "#e9e2cf", summary: "Tayanch, himoya, harakat uchun richag, qon hujayralari hosil bo‘lishi (ko‘mik) va minerallar zaxirasi. Kattalarda odatda 206 ta suyak." },
  { id: "muscular", uz: "Muskul tizimi", en: "Muscular system", color: "#c8504a", summary: "Skelet muskullari qisqarib harakatni ta’minlaydi, tana holatini ushlaydi va issiqlik hosil qiladi." },
  { id: "nervous", uz: "Nerv tizimi", en: "Nervous system", color: "#f2c94c", summary: "Markaziy (bosh va orqa miya) va periferik nervlardan iborat; signallarni qabul qiladi, qayta ishlaydi va javob qaytaradi." },
  { id: "cardiovascular", uz: "Yurak-qon tomir tizimi", en: "Cardiovascular system", color: "#d62839", summary: "Yurak qonni arteriyalar, kapillyarlar va venalar orqali aylantirib, kislorod va oziq moddalarni yetkazadi." },
  { id: "respiratory", uz: "Nafas olish tizimi", en: "Respiratory system", color: "#f4a6b4", summary: "Havo yo‘llari va o‘pkalar: alveolalarda qon va havo o‘rtasida O₂ va CO₂ almashinadi." },
  { id: "digestive", uz: "Hazm qilish tizimi", en: "Digestive system", color: "#e3925a", summary: "Ovqatni mexanik va kimyoviy parchalaydi, oziq moddalarni so‘radi, qoldiqlarni chiqaradi." },
  { id: "urinary", uz: "Siydik ayirish tizimi", en: "Urinary system", color: "#b5651d", summary: "Buyraklar qonni filtrlaydi, suv-tuz muvozanatini boshqaradi va siydik hosil qiladi." },
  { id: "reproductive", uz: "Ko‘payish tizimi", en: "Reproductive system", color: "#c77dff", summary: "Jinsiy hujayralar va gormonlar hosil qiladi; nasl qoldirishni ta’minlaydi." },
];

export interface Organ {
  id: string;
  system: BodySystem;
  uz: string;
  en: string;
  latin?: string;
  fn: string;
  facts: string[];
  variant?: "female" | "male";
}

export const ORGANS: Organ[] = [
  { id: "skull", system: "skeletal", uz: "Bosh suyagi", en: "Skull", latin: "Cranium", fn: "Bosh miyani himoya qiladi, yuz skeletini tashkil etadi.", facts: ["Miya va yuz qismlaridan iborat; pastki jag‘ yagona harakatchan suyak."] },
  { id: "spine", system: "skeletal", uz: "Umurtqa pog‘onasi", en: "Vertebral column", latin: "Columna vertebralis", fn: "Tanani tik ushlaydi, orqa miyani himoya qiladi, harakatlanishga imkon beradi.", facts: ["Bo‘yin (7), ko‘krak (12), bel (5) umurtqalari, dumg‘aza va dum suyagi.", "To‘rtta fiziologik egrilik zarbani yumshatadi."] },
  { id: "ribs", system: "skeletal", uz: "Qovurg‘alar va to‘sh suyagi", en: "Rib cage", latin: "Costae, sternum", fn: "Yurak va o‘pkalarni himoya qiladi, nafas olishda ishtirok etadi.", facts: ["12 juft qovurg‘a."] },
  { id: "clavicle", system: "skeletal", uz: "O‘mrov suyaklari", en: "Clavicles", latin: "Clavicula", fn: "Qo‘lni tana skeletiga bog‘laydi.", facts: ["Eng ko‘p sinadigan suyaklardan biri."] },
  { id: "pelvis", system: "skeletal", uz: "Chanoq suyaklari", en: "Pelvis", latin: "Pelvis", fn: "Tana og‘irligini oyoqlarga uzatadi, chanoq a’zolarini himoya qiladi.", facts: ["Ayollarda chanoq odatda kengroq."] },
  { id: "humerus", system: "skeletal", uz: "Yelka suyagi", en: "Humerus", latin: "Humerus", fn: "Yelka va tirsak bo‘g‘imlarini hosil qiladi.", facts: [] },
  { id: "forearm", system: "skeletal", uz: "Bilak suyaklari", en: "Radius and ulna", latin: "Radius, ulna", fn: "Bilakni aylantirish (pronatsiya/supinatsiya) imkonini beradi.", facts: [] },
  { id: "femur", system: "skeletal", uz: "Son suyagi", en: "Femur", latin: "Femur", fn: "Tana og‘irligini ko‘taradi, son va tizza bo‘g‘imlarini hosil qiladi.", facts: ["Inson tanasidagi eng uzun va eng mustahkam suyak."] },
  { id: "leg", system: "skeletal", uz: "Boldir suyaklari", en: "Tibia and fibula", latin: "Tibia, fibula", fn: "Tana og‘irligini oyoq panjasiga uzatadi.", facts: [] },
  { id: "deltoid", system: "muscular", uz: "Deltasimon muskul", en: "Deltoid", latin: "M. deltoideus", fn: "Qo‘lni yon tomonga ko‘taradi.", facts: [] },
  { id: "pectoralis", system: "muscular", uz: "Katta ko‘krak muskuli", en: "Pectoralis major", latin: "M. pectoralis major", fn: "Qo‘lni tanaga yaqinlashtiradi va ichkariga buradi.", facts: [] },
  { id: "biceps", system: "muscular", uz: "Ikki boshli muskul", en: "Biceps brachii", latin: "M. biceps brachii", fn: "Tirsakni bukadi va bilakni tashqariga buradi.", facts: ["Antagonisti — uch boshli muskul (triceps)."] },
  { id: "abdominals", system: "muscular", uz: "Qorinning to‘g‘ri muskuli", en: "Rectus abdominis", latin: "M. rectus abdominis", fn: "Tanani oldinga bukadi, qorin a’zolarini ushlab turadi.", facts: [] },
  { id: "diaphragm", system: "muscular", uz: "Diafragma", en: "Diaphragm", latin: "Diaphragma", fn: "Asosiy nafas muskuli: qisqarganda pastga tushib, o‘pkaga havo kiradi.", facts: ["Ko‘krak va qorin bo‘shlig‘ini ajratib turadi."] },
  { id: "quadriceps", system: "muscular", uz: "To‘rt boshli son muskuli", en: "Quadriceps femoris", latin: "M. quadriceps femoris", fn: "Tizzani yozadi.", facts: [] },
  { id: "gastrocnemius", system: "muscular", uz: "Boldir muskuli", en: "Gastrocnemius", latin: "M. gastrocnemius", fn: "Oyoq panjasini bukadi (barmoq uchida turish), yurishda ishtirok etadi.", facts: ["Axill payi orqali tovon suyagiga birikadi."] },
  { id: "brain", system: "nervous", uz: "Bosh miya", en: "Brain", latin: "Encephalon", fn: "Sezgi, harakat, xotira, fikrlash va tana funksiyalarini boshqaradi.", facts: ["Kattalarda massasi ≈ 1,3–1,4 kg.", "Batafsil tuzilishi «Miya» bo‘limida."] },
  { id: "spinal-cord", system: "nervous", uz: "Orqa miya", en: "Spinal cord", latin: "Medulla spinalis", fn: "Miya va tana o‘rtasida signallarni o‘tkazadi, reflekslarni boshqaradi.", facts: ["Uzunligi ≈ 45 cm; 31 juft orqa miya nervlari chiqadi."] },
  { id: "nerves", system: "nervous", uz: "Periferik nervlar", en: "Peripheral nerves", fn: "Sezgi signallarini markazga, harakat buyruqlarini muskullarga yetkazadi.", facts: ["Quymich nervi — tanadagi eng yo‘g‘on va uzun nerv."] },
  { id: "heart", system: "cardiovascular", uz: "Yurak", en: "Heart", latin: "Cor", fn: "To‘rt kamerali muskulli nasos: o‘ng qismi qonni o‘pkaga, chap qismi butun tanaga haydaydi.", facts: ["Massasi ≈ 250–350 g.", "Tinch holatda daqiqasiga ≈ 60–100 marta qisqaradi."] },
  { id: "aorta", system: "cardiovascular", uz: "Aorta", en: "Aorta", latin: "Aorta", fn: "Chap qorinchadan chiqadigan eng yirik arteriya; kislorodga boy qonni tanaga tarqatadi.", facts: ["Diametri ≈ 2,5 cm."] },
  { id: "vena-cava", system: "cardiovascular", uz: "Kovak venalar", en: "Venae cavae", latin: "Vena cava superior et inferior", fn: "Tanadan kislorodi kam qonni o‘ng bo‘lmachaga qaytaradi.", facts: [] },
  { id: "arteries", system: "cardiovascular", uz: "Yirik arteriyalar", en: "Major arteries", fn: "Qonni yurakdan a’zolarga olib boradi.", facts: [] },
  { id: "veins", system: "cardiovascular", uz: "Yirik venalar", en: "Major veins", fn: "Qonni a’zolardan yurakka qaytaradi; klapanlari qonning orqaga oqishiga yo‘l qo‘ymaydi.", facts: [] },
  { id: "trachea", system: "respiratory", uz: "Kekirdak (traxeya)", en: "Trachea", latin: "Trachea", fn: "Havoni hiqildoqdan bronxlarga o‘tkazadi.", facts: ["Uzunligi ≈ 10–12 cm; tog‘ay halqalari yopilib qolishdan saqlaydi."] },
  { id: "bronchi", system: "respiratory", uz: "Bronxlar", en: "Bronchi", latin: "Bronchi", fn: "Havoni o‘ng va chap o‘pkaga taqsimlaydi.", facts: [] },
  { id: "lungs", system: "respiratory", uz: "O‘pkalar", en: "Lungs", latin: "Pulmones", fn: "Alveolalarda gaz almashinuvi: qonga O₂ o‘tadi, CO₂ chiqariladi.", facts: ["O‘ng o‘pka 3 bo‘lakli, chap o‘pka 2 bo‘lakli.", "Yuzlab million alveolalar bor."] },
  { id: "esophagus", system: "digestive", uz: "Qizilo‘ngach", en: "Esophagus", latin: "Oesophagus", fn: "Luqmani peristaltika orqali oshqozonga o‘tkazadi.", facts: ["Uzunligi ≈ 25 cm."] },
  { id: "stomach", system: "digestive", uz: "Oshqozon", en: "Stomach", latin: "Gaster", fn: "Ovqatni aralashtiradi; xlorid kislota va pepsin oqsillarni parchalay boshlaydi.", facts: ["Oshqozon shirasi kuchli kislotali (pH ≈ 1,5–3,5)."] },
  { id: "liver", system: "digestive", uz: "Jigar", en: "Liver", latin: "Hepar", fn: "O‘t ishlab chiqaradi, moddalar almashinuvini boshqaradi, zaharli moddalarni zararsizlantiradi, glikogen saqlaydi.", facts: ["Eng yirik ichki bez: massasi ≈ 1,4–1,6 kg."] },
  { id: "gallbladder", system: "digestive", uz: "O‘t pufagi", en: "Gallbladder", latin: "Vesica biliaris", fn: "Jigar ishlab chiqargan o‘tni to‘playdi va quyuqlashtiradi.", facts: [] },
  { id: "pancreas", system: "digestive", uz: "Oshqozon osti bezi", en: "Pancreas", latin: "Pancreas", fn: "Hazm fermentlarini va insulin, glyukagon gormonlarini ishlab chiqaradi.", facts: [] },
  { id: "small-intestine", system: "digestive", uz: "Ingichka ichak", en: "Small intestine", latin: "Intestinum tenue", fn: "Hazmning asosiy qismi va oziq moddalarning so‘rilishi; vorsinkalar so‘rish yuzasini oshiradi.", facts: ["Uzunligi bir necha metr (darsliklarda ≈ 6 m)."] },
  { id: "large-intestine", system: "digestive", uz: "Yo‘g‘on ichak", en: "Large intestine", latin: "Intestinum crassum", fn: "Suv va tuzlarni so‘radi, najas hosil bo‘ladi; foydali mikroflora yashaydi.", facts: ["Uzunligi ≈ 1,5 m."] },
  { id: "kidneys", system: "urinary", uz: "Buyraklar", en: "Kidneys", latin: "Renes", fn: "Qonni filtrlaydi, suv-tuz va kislota-ishqor muvozanatini boshqaradi, siydik hosil qiladi.", facts: ["Har birida ≈ 1 million nefron bor.", "Sutkada ≈ 180 L birlamchi siydik filtrlanadi, ≈ 1–2 L siydik chiqadi."] },
  { id: "ureters", system: "urinary", uz: "Siydik yo‘llari", en: "Ureters", latin: "Ureter", fn: "Siydikni buyraklardan qovuqqa o‘tkazadi.", facts: [] },
  { id: "bladder", system: "urinary", uz: "Qovuq", en: "Urinary bladder", latin: "Vesica urinaria", fn: "Siydikni vaqtincha to‘playdi.", facts: ["Odatda ≈ 400–600 mL sig‘adi."] },
  { id: "uterus", system: "reproductive", uz: "Bachadon", en: "Uterus", latin: "Uterus", fn: "Homila rivojlanadigan muskulli a’zo.", facts: [], variant: "female" },
  { id: "ovaries", system: "reproductive", uz: "Tuxumdonlar", en: "Ovaries", latin: "Ovaria", fn: "Tuxum hujayralar va estrogen, progesteron gormonlarini hosil qiladi.", facts: [], variant: "female" },
  { id: "testes", system: "reproductive", uz: "Urug‘donlar", en: "Testes", latin: "Testes", fn: "Spermatozoidlar va testosteron gormonini hosil qiladi.", facts: [], variant: "male" },
  { id: "prostate", system: "reproductive", uz: "Prostata bezi", en: "Prostate", latin: "Prostata", fn: "Urug‘ suyuqligining bir qismini ishlab chiqaradi.", facts: [], variant: "male" },
];

export const ORGAN_BY_ID = Object.fromEntries(ORGANS.map((o) => [o.id, o]));

export interface BrainPart {
  id: string;
  uz: string;
  en: string;
  fn: string;
  color: string;
}

export const BRAIN_PARTS: BrainPart[] = [
  { id: "frontal", uz: "Peshona bo‘lagi", en: "Frontal lobe", fn: "Rejalashtirish, qaror qabul qilish, ixtiyoriy harakatlar (birlamchi harakat po‘stlog‘i) va nutq hosil qilish (Broka sohasi).", color: "#7fb3ff" },
  { id: "parietal", uz: "Tepa bo‘lagi", en: "Parietal lobe", fn: "Teri sezgilari (birlamchi sezgi po‘stlog‘i), fazoviy mo‘ljal olish.", color: "#ffd166" },
  { id: "temporal", uz: "Chakka bo‘lagi", en: "Temporal lobe", fn: "Eshitish, nutqni tushunish (Vernike sohasi), xotira.", color: "#80d39b" },
  { id: "occipital", uz: "Ensa bo‘lagi", en: "Occipital lobe", fn: "Ko‘rish axborotini qayta ishlash (birlamchi ko‘rish po‘stlog‘i).", color: "#f28482" },
  { id: "cerebellum", uz: "Miyacha", en: "Cerebellum", fn: "Harakatlarni muvofiqlashtirish, muvozanat, motor o‘rganish.", color: "#c3a6ff" },
  { id: "brainstem", uz: "Miya ustuni (o‘rta miya, Varoliy ko‘prigi, uzunchoq miya)", en: "Brainstem", fn: "Nafas, yurak urishi kabi hayotiy funksiyalar, uyg‘oqlik; miya va orqa miya o‘rtasidagi yo‘llar.", color: "#f4a261" },
  { id: "corpus-callosum", uz: "Qadoqsimon tana", en: "Corpus callosum", fn: "Ikki yarim sharni bog‘laydigan eng katta nerv tolalari to‘plami.", color: "#e9ecef" },
  { id: "thalamus", uz: "Talamus", en: "Thalamus", fn: "Sezgi signallarini (hiddan tashqari) po‘stloqqa yo‘naltiruvchi «ulagich».", color: "#2ec4b6" },
  { id: "hypothalamus", uz: "Gipotalamus", en: "Hypothalamus", fn: "Tana harorati, chanqoq, ochlik, uyqu va gormonlar (gipofiz orqali) boshqaruvi.", color: "#ff7aa2" },
  { id: "pituitary", uz: "Gipofiz", en: "Pituitary gland", fn: "Boshqa endokrin bezlarni boshqaruvchi gormonlar ishlab chiqaradi.", color: "#ffb4a2" },
  { id: "hippocampus", uz: "Gippokamp", en: "Hippocampus", fn: "Yangi xotiralarni shakllantirish va fazoviy xotira.", color: "#90be6d" },
];

export const BRAIN_BY_ID = Object.fromEntries(BRAIN_PARTS.map((b) => [b.id, b]));
