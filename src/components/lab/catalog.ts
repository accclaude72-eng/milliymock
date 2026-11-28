/* Apparatus catalogue shown in the sidebar and the inspector. Pure data (no three.js). */

export interface ApparatusInfo {
  id: string;
  uz: string;
  en: string;
  use: string;
  material: string;
}

export const APPARATUS: ApparatusInfo[] = [
  { id: "beaker", uz: "Kimyoviy stakan", en: "Beaker", use: "Eritmalarni aralashtirish, qizdirish va taxminiy hajm o‘lchash.", material: "Issiqqa chidamli borosilikat shisha" },
  { id: "flask", uz: "Konussimon kolba (Erlenmeyer)", en: "Erlenmeyer flask", use: "Aralashtirishda sachramaydi; titrlash va gaz ajralishi tajribalari.", material: "Borosilikat shisha" },
  { id: "tube", uz: "Probirka", en: "Test tube", use: "Kichik miqdordagi moddalar bilan tajriba va qizdirish.", material: "Shisha" },
  { id: "rack", uz: "Probirkalar shtativi", en: "Test tube rack", use: "Probirkalarni tik holda saqlash.", material: "Plastik / yog‘och" },
  { id: "bottle", uz: "Reaktiv shishasi", en: "Reagent bottle", use: "Reaktivlarni saqlash; yorlig‘ida formula va xavf belgilari bo‘ladi.", material: "Shisha, qopqoqli" },
  { id: "cylinder", uz: "O‘lchov silindri", en: "Graduated cylinder", use: "Suyuqlik hajmini aniq o‘lchash.", material: "Shisha / polipropilen" },
  { id: "volumetric", uz: "O‘lchov kolbasi", en: "Volumetric flask", use: "Aniq konsentratsiyali eritma tayyorlash (belgigacha to‘ldiriladi).", material: "Shisha" },
  { id: "pipette", uz: "Pipetka", en: "Pipette", use: "Aniq hajmdagi suyuqlikni olish va o‘tkazish.", material: "Shisha" },
  { id: "dropper", uz: "Tomizgich", en: "Dropper", use: "Suyuqlikni tomchilab qo‘shish.", material: "Shisha + rezina" },
  { id: "rod", uz: "Shisha tayoqcha", en: "Glass rod", use: "Eritmalarni aralashtirish va suyuqlikni yo‘naltirib quyish.", material: "Shisha" },
  { id: "stand", uz: "Laboratoriya shtativi va qisqich", en: "Retort stand and clamp", use: "Probirka va kolbalarni mahkamlash.", material: "Po‘lat" },
  { id: "thermometer", uz: "Termometr", en: "Thermometer", use: "Harorat o‘zgarishini kuzatish. Simulyatsiyada ko‘rsatkich faqat vizual (o‘lchov emas).", material: "Shisha, rangli spirt" },
  { id: "scale", uz: "Raqamli tarozi", en: "Digital balance", use: "Moddalar massasini o‘lchash (0,01 g aniqlik).", material: "Elektron qurilma" },
  { id: "stirrer", uz: "Magnitli aralashtirgich", en: "Magnetic stirrer", use: "Eritmani bir tekis aralashtirish va isitish.", material: "Elektron qurilma" },
  { id: "lamp", uz: "Spirt lampasi", en: "Spirit lamp", use: "Moddalarni qizdirish.", material: "Shisha + pilik" },
  { id: "burner", uz: "Gaz gorelkasi (Bunzen)", en: "Bunsen burner", use: "Yuqori haroratli alanga; yonish tajribalari.", material: "Metall" },
  { id: "dish", uz: "Chinni kosacha", en: "Evaporating dish", use: "Qattiq moddalarni qizdirish va bug‘latish.", material: "Chinni" },
  { id: "tongs", uz: "Tigel qisqichi", en: "Crucible tongs", use: "Metall bo‘laklarini va issiq idishlarni ushlash.", material: "Po‘lat" },
  { id: "gasjar", uz: "Gaz yig‘ish idishi", en: "Gas jar", use: "Ajralgan gazni yig‘ish va yonish tajribalari.", material: "Shisha" },
  { id: "chamber", uz: "Virtual reaktor", en: "Virtual reaction chamber", use: "Xavfli yoki sanoat sharoitidagi reaksiyalarni faqat molekulyar darajada xavfsiz ko‘rsatish uchun.", material: "Virtual" },
  { id: "goggles", uz: "Himoya ko‘zoynagi", en: "Safety goggles", use: "Ko‘zni sachrashlardan himoya qiladi — har qanday tajribada majburiy.", material: "Polikarbonat" },
  { id: "gloves", uz: "Himoya qo‘lqoplari", en: "Nitrile gloves", use: "Terini o‘yuvchi va zaharli moddalardan himoya qiladi.", material: "Nitril" },
  { id: "waste", uz: "Kimyoviy chiqindilar idishi", en: "Chemical waste container", use: "Ishlatilgan reaktivlar alohida yig‘iladi; rakovinaga to‘kilmaydi.", material: "Polietilen" },
  { id: "shelf", uz: "Reaktivlar javoni", en: "Reagent shelf", use: "Reaktivlar sinflar bo‘yicha (kislotalar, asoslar, tuzlar) alohida saqlanadi.", material: "Metall / yog‘och" },
];

export const APPARATUS_BY_ID = Object.fromEntries(APPARATUS.map((a) => [a.id, a]));
