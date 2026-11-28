/*
 * Reaction knowledge: verified educational reaction profiles, deterministic classification rules,
 * oxidation-state assignment and rule-based product prediction. Nothing here invents a product for
 * a reaction that no rule covers.
 */

import { BY_SYMBOL, isMetal } from "./elements";
import { findSubstance, type Substance } from "./compounds";
import { hillKey, parseFormula, type Formula } from "./formula";
import type { ParsedEquation, Term } from "./equation";

export type ReactionType =
  | "synthesis"
  | "decomposition"
  | "single-displacement"
  | "double-displacement"
  | "neutralization"
  | "precipitation"
  | "combustion"
  | "redox"
  | "gas-evolution"
  | "reversible"
  | "catalytic";

export const TYPE_UZ: Record<ReactionType, string> = {
  synthesis: "Birikish",
  decomposition: "Parchalanish",
  "single-displacement": "O‘rin olish",
  "double-displacement": "Almashinish",
  neutralization: "Neytrallanish (kislota + asos)",
  precipitation: "Cho‘kma hosil bo‘lishi",
  combustion: "Yonish",
  redox: "Oksidlanish-qaytarilish",
  "gas-evolution": "Gaz ajralishi",
  reversible: "Qaytar reaksiya",
  catalytic: "Katalitik reaksiya",
};

export type SafetyLevel = "low" | "caution" | "danger" | "restricted";

export interface ReactionProfile {
  id: string;
  equation: string;
  title: string;
  types: ReactionType[];
  safety: SafetyLevel;
  safetyNote?: string;
  observations: string[];
  what: string;
  why: string;
  molecular: string;
  principle: string;
  flame?: string;
  /** 0..1 how vigorous gas evolution / mixing looks */
  vigor?: number;
  refs: string[];
  /** shown as a one-click example in the sidebar */
  example?: boolean;
}

export const PROFILES: ReactionProfile[] = [
  {
    id: "h2-o2",
    equation: "2H2(g) + O2(g) -> 2H2O(l)",
    title: "Vodorodning yonishi",
    types: ["synthesis", "combustion", "redox"],
    safety: "danger",
    safetyNote: "Vodorod va kislorodning 2:1 aralashmasi — portlovchi «qaldiroq gaz». Bu faqat virtual namoyish; real laboratoriyada takrorlamang.",
    observations: ["Vodorod deyarli rangsiz, och-havorang alanga bilan yonadi", "Sovuq idish devorida suv tomchilari paydo bo‘ladi", "Ko‘p issiqlik ajraladi"],
    what: "Vodorod molekulalari kislorod bilan birikib suv hosil qiladi.",
    why: "H–O bog‘lari H–H va O=O bog‘lariga qaraganda mustahkamroq, shuning uchun mahsulot energiyasi past va ortiqcha energiya issiqlik sifatida ajraladi.",
    molecular: "Ikkita H–H bog‘i va bitta O=O bog‘i uziladi; to‘rtta yangi O–H bog‘i hosil bo‘lib, ikkita burchakli H₂O molekulasi yuzaga keladi.",
    principle: "Massaning saqlanish qonuni va oksidlanish-qaytarilish: H⁰ → H⁺¹ (oksidlanadi), O⁰ → O⁻² (qaytariladi).",
    flame: "#9fc8ff",
    refs: ["openstax-4", "openstax-5", "nbs"],
    example: true,
  },
  {
    id: "hcl-naoh",
    equation: "HCl(aq) + NaOH(aq) -> NaCl(aq) + H2O(l)",
    title: "Xlorid kislotaning ishqor bilan neytrallanishi",
    types: ["neutralization", "double-displacement"],
    safety: "caution",
    safetyNote: "Ikkala eritma ham o‘yuvchi. Real tajribada ko‘zoynak va qo‘lqop talab qilinadi.",
    observations: ["Ko‘zga ko‘rinadigan cho‘kma yoki gaz yo‘q — eritma rangsizligicha qoladi", "Eritma biroz isiydi (ekzotermik)", "Hosil bo‘lgan eritma neytral (pH ≈ 7), unda osh tuzi erigan"],
    what: "Kislota (H⁺ manbai) va asos (OH⁻ manbai) o‘zaro ta’sirlashib tuz va suv hosil qiladi.",
    why: "H⁺ va OH⁻ ionlari birikib juda barqaror H₂O molekulasini hosil qiladi; Na⁺ va Cl⁻ ionlari eritmada o‘zgarmay qoladi (kuzatuvchi ionlar).",
    molecular: "Qisqa ionli tenglama: H⁺ + OH⁻ → H₂O. Na⁺ va Cl⁻ ionlari reaksiyada qatnashmaydi.",
    principle: "Arrenius bo‘yicha kislota-asos neytrallanishi; neytrallanish issiqligi kuchli kislota va kuchli asos uchun ≈ −56 kJ/mol.",
    vigor: 0.2,
    refs: ["openstax-4", "openstax-14", "nbs"],
    example: true,
  },
  {
    id: "agno3-nacl",
    equation: "AgNO3(aq) + NaCl(aq) -> AgCl(s) + NaNO3(aq)",
    title: "Kumush xlorid cho‘kmasining hosil bo‘lishi",
    types: ["double-displacement", "precipitation"],
    safety: "caution",
    safetyNote: "Kumush nitrat teri va matoni qoraytiradi, oksidlovchi. Real tajribada qo‘lqop kerak.",
    observations: ["Darhol oq, «pishloqsimon» cho‘kma tushadi", "Yorug‘likda cho‘kma asta-sekin qorayadi"],
    what: "Ikki eritma aralashtirilganda ionlar almashinadi va suvda erimaydigan AgCl hosil bo‘ladi.",
    why: "Ag⁺ va Cl⁻ ionlari suvda juda kam eriydigan birikma hosil qiladi, shuning uchun ular eritmadan qattiq holda ajraladi.",
    molecular: "Qisqa ionli tenglama: Ag⁺ + Cl⁻ → AgCl↓. Na⁺ va NO₃⁻ eritmada qoladi.",
    principle: "Eruvchanlik qoidalari: xloridlar eriydi, Ag⁺, Pb²⁺, Hg₂²⁺ xloridlari bundan mustasno.",
    refs: ["openstax-4"],
    example: true,
  },
  {
    id: "caco3-decomp",
    equation: "CaCO3(s) ->[t] CaO(s) + CO2(g)",
    title: "Ohaktoshning termik parchalanishi",
    types: ["decomposition"],
    safety: "caution",
    safetyNote: "Yuqori harorat (≈ 850 °C dan yuqori) talab qilinadi; CaO o‘yuvchi.",
    observations: ["Kuchli qizdirilganda oq qattiq modda o‘z ko‘rinishini deyarli saqlaydi", "Karbonat angidrid gazi ajraladi (ohakli suvni loyqalatadi)", "Reaksiya issiqlik yutadi (endotermik) — doimiy qizdirish kerak"],
    what: "Kalsiy karbonat qizdirilganda kalsiy oksid va karbonat angidridga parchalanadi.",
    why: "Yuqori haroratda CO₂ gazining ajralishi entropiyani oshiradi va reaksiyani foydali qiladi, garchi u issiqlik yutsa ham.",
    molecular: "CO₃²⁻ ionidagi bitta C–O bog‘i uziladi: O²⁻ ioni Ca²⁺ yonida qoladi, CO₂ molekulasi gaz bo‘lib chiqadi.",
    principle: "Termik parchalanish; endotermik jarayon (ΔH > 0) yuqori haroratda o‘z-o‘zidan boradi (ΔG = ΔH − TΔS).",
    refs: ["openstax-4", "openstax-16", "nbs"],
    example: true,
  },
  {
    id: "fe-cuso4",
    equation: "Fe(s) + CuSO4(aq) -> FeSO4(aq) + Cu(s)",
    title: "Temirning misni siqib chiqarishi",
    types: ["single-displacement", "redox"],
    safety: "low",
    observations: ["Temir sirti qizg‘ish-jigarrang mis qatlami bilan qoplanadi", "Ko‘k eritma asta-sekin och-yashil rangga o‘tadi"],
    what: "Faolroq metall (temir) kamroq faol metallni (mis) uning tuzidan siqib chiqaradi.",
    why: "Metallarning faollik qatorida temir misdan oldin turadi: temir elektron berishga moyilroq.",
    molecular: "Fe⁰ atomlari 2 tadan elektron berib Fe²⁺ ga aylanadi; Cu²⁺ ionlari shu elektronlarni olib Cu⁰ atomlariga aylanadi va sirtga o‘tiradi. SO₄²⁻ o‘zgarmaydi.",
    principle: "Oksidlanish-qaytarilish: Fe → Fe²⁺ + 2e⁻ (oksidlanish), Cu²⁺ + 2e⁻ → Cu (qaytarilish). Metallarning elektrokimyoviy kuchlanish qatori.",
    vigor: 0.1,
    refs: ["openstax-4", "openstax-17"],
    example: true,
  },
  {
    id: "zn-hcl",
    equation: "Zn(s) + 2HCl(aq) -> ZnCl2(aq) + H2(g)",
    title: "Ruxning xlorid kislotada erishi",
    types: ["single-displacement", "redox", "gas-evolution"],
    safety: "caution",
    safetyNote: "Ajralayotgan vodorod yonuvchan; xlorid kislota o‘yuvchi.",
    observations: ["Rux sirtidan rangsiz gaz pufakchalari ajraladi", "Rux bo‘lagi asta-sekin eriydi", "Eritma rangsizligicha qoladi va biroz isiydi"],
    what: "Rux kislotadagi vodorodni siqib chiqaradi va rux xlorid hosil bo‘ladi.",
    why: "Rux faollik qatorida vodoroddan oldin turadi, shuning uchun H⁺ ionlarini qaytara oladi.",
    molecular: "Zn → Zn²⁺ + 2e⁻; 2H⁺ + 2e⁻ → H₂. Ikki vodorod atomi birlashib H–H bog‘i hosil qiladi.",
    principle: "Metall + kislota → tuz + vodorod (faollik qatorida H dan oldingi metallar uchun).",
    vigor: 0.6,
    refs: ["openstax-4"],
    example: true,
  },
  {
    id: "caco3-hcl",
    equation: "CaCO3(s) + 2HCl(aq) -> CaCl2(aq) + H2O(l) + CO2(g)",
    title: "Marmarga kislota ta’siri",
    types: ["double-displacement", "gas-evolution"],
    safety: "caution",
    observations: ["Qattiq bo‘lak sirtida jadal ko‘pirish — CO₂ pufakchalari", "Qattiq modda asta-sekin eriydi", "Eritma rangsiz qoladi"],
    what: "Kislota karbonatni parchalaydi: tuz, suv va karbonat angidrid hosil bo‘ladi.",
    why: "Avval beqaror karbonat kislota (H₂CO₃) hosil bo‘ladi, u darhol H₂O va CO₂ ga parchalanadi; gaz chiqib ketgani uchun reaksiya oxirigacha boradi.",
    molecular: "CO₃²⁻ + 2H⁺ → H₂CO₃ → H₂O + CO₂↑. Ca²⁺ va Cl⁻ eritmada qoladi.",
    principle: "Ionlar almashinuvi reaksiyasi gaz chiqishi hisobiga oxirigacha boradi (Bertolle qoidasi).",
    vigor: 0.8,
    refs: ["openstax-4"],
    example: true,
  },
  {
    id: "ch4-o2",
    equation: "CH4(g) + 2O2(g) -> CO2(g) + 2H2O(l)",
    title: "Metanning to‘liq yonishi",
    types: ["combustion", "redox"],
    safety: "caution",
    safetyNote: "Metan-havo aralashmasi portlovchi. Faqat virtual namoyish.",
    observations: ["Ko‘kimtir, tutunsiz alanga", "Sovuq sirtda suv bug‘i kondensatlanadi", "Ko‘p issiqlik ajraladi"],
    what: "Metan kislorodda to‘liq yonib karbonat angidrid va suv hosil qiladi.",
    why: "C=O va O–H bog‘lari C–H va O=O bog‘lariga nisbatan ancha barqaror — farq issiqlik sifatida ajraladi.",
    molecular: "To‘rtta C–H va ikkita O=O bog‘i uziladi; ikkita C=O va to‘rtta O–H bog‘i hosil bo‘ladi.",
    principle: "Uglevodorodlarning to‘liq yonishi: C⁻⁴ → C⁺⁴ (oksidlanish), O⁰ → O⁻² (qaytarilish).",
    flame: "#4f8fff",
    refs: ["openstax-4", "openstax-5", "nbs"],
    example: true,
  },
  {
    id: "bacl2-na2so4",
    equation: "BaCl2(aq) + Na2SO4(aq) -> BaSO4(s) + 2NaCl(aq)",
    title: "Sulfat ioniga sifat reaksiyasi",
    types: ["double-displacement", "precipitation"],
    safety: "caution",
    safetyNote: "Eruvchan bariy tuzlari zaharli.",
    observations: ["Oq, mayda kristall cho‘kma tushadi", "Cho‘kma kislotalarda erimaydi"],
    what: "Ba²⁺ va SO₄²⁻ ionlari erimaydigan bariy sulfat hosil qiladi.",
    why: "BaSO₄ ning eruvchanligi juda kichik, shuning uchun ionlar eritmada birga qola olmaydi.",
    molecular: "Ba²⁺ + SO₄²⁻ → BaSO₄↓.",
    principle: "Sulfat ioniga sifat reaksiyasi; eruvchanlik qoidalari.",
    refs: ["openstax-4"],
    example: true,
  },
  {
    id: "pbno3-ki",
    equation: "Pb(NO3)2(aq) + 2KI(aq) -> PbI2(s) + 2KNO3(aq)",
    title: "«Oltin yomg‘ir» — qo‘rg‘oshin yodid",
    types: ["double-displacement", "precipitation"],
    safety: "danger",
    safetyNote: "Qo‘rg‘oshin birikmalari zaharli va atrof-muhitga xavfli. Faqat virtual tajriba.",
    observations: ["Yorqin sariq cho‘kma hosil bo‘ladi"],
    what: "Ionlar almashinuvi natijasida sariq rangli, kam eriydigan PbI₂ hosil bo‘ladi.",
    why: "Pb²⁺ va I⁻ ionlari xona haroratida yomon eriydigan birikma hosil qiladi.",
    molecular: "Pb²⁺ + 2I⁻ → PbI₂↓.",
    principle: "Eruvchanlik qoidalari: yodidlar eriydi, Ag⁺, Pb²⁺, Hg₂²⁺ yodidlari bundan mustasno.",
    refs: ["openstax-4"],
  },
  {
    id: "cuso4-naoh",
    equation: "CuSO4(aq) + 2NaOH(aq) -> Cu(OH)2(s) + Na2SO4(aq)",
    title: "Mis(II) gidroksidning cho‘kishi",
    types: ["double-displacement", "precipitation"],
    safety: "caution",
    observations: ["Havorang, iviqsimon cho‘kma hosil bo‘ladi", "Eritmaning ko‘k rangi so‘nadi"],
    what: "Mis tuziga ishqor qo‘shilganda erimaydigan mis(II) gidroksid hosil bo‘ladi.",
    why: "Cu²⁺ va OH⁻ ionlari juda kam eriydigan birikma hosil qiladi.",
    molecular: "Cu²⁺ + 2OH⁻ → Cu(OH)₂↓.",
    principle: "Ionlar almashinuvi; o‘tish metallari gidroksidlari erimaydi.",
    refs: ["openstax-4"],
    example: true,
  },
  {
    id: "h2o2-decomp",
    equation: "2H2O2(aq) ->[MnO2] 2H2O(l) + O2(g)",
    title: "Vodorod peroksidning katalitik parchalanishi",
    types: ["decomposition", "catalytic", "redox"],
    safety: "caution",
    observations: ["MnO₂ qo‘shilishi bilan jadal gaz pufakchalari ajraladi", "Ajralgan gaz cho‘g‘langan cho‘pni yondiradi (kislorod)", "Katalizator (qora kukun) reaksiyadan keyin o‘zgarmay qoladi"],
    what: "Vodorod peroksid suv va kislorodga parchalanadi; MnO₂ jarayonni tezlashtiradi.",
    why: "Katalizator aktivlanish energiyasi pastroq bo‘lgan boshqa reaksiya yo‘lini taklif qiladi, lekin o‘zi sarflanmaydi.",
    molecular: "O–O bog‘lari uziladi; kislorod atomlarining bir qismi O=O bog‘ini hosil qiladi. Kislorod −1 dan −2 ga (qaytariladi) va 0 ga (oksidlanadi) o‘tadi — disproporsiyalanish.",
    principle: "Kataliz va disproporsiyalanish.",
    vigor: 0.9,
    refs: ["openstax-12", "nbs"],
    example: true,
  },
  {
    id: "mg-o2",
    equation: "2Mg(s) + O2(g) -> 2MgO(s)",
    title: "Magniyning yonishi",
    types: ["synthesis", "combustion", "redox"],
    safety: "caution",
    safetyNote: "Yonayotgan magniy alangasiga to‘g‘ridan-to‘g‘ri qaramang (ultrabinafsha nur).",
    observations: ["Ko‘zni qamashtiruvchi oq alanga", "Oq kukun (magniy oksid) va oq tutun hosil bo‘ladi"],
    what: "Magniy kislorod bilan birikib magniy oksid hosil qiladi.",
    why: "Mg²⁺ va O²⁻ ionlaridan iborat kristall panjara juda barqaror — ko‘p energiya ajraladi.",
    molecular: "Mg atomlari 2 tadan elektron beradi (Mg²⁺), O₂ molekulasining har bir atomi 2 tadan elektron oladi (O²⁻).",
    principle: "Metallarning kislorod bilan oksidlanishi; ion bog‘ hosil bo‘lishi.",
    flame: "#ffffff",
    refs: ["openstax-4", "nbs"],
    example: true,
  },
  {
    id: "nahco3-ch3cooh",
    equation: "NaHCO3(s) + CH3COOH(aq) -> CH3COONa(aq) + H2O(l) + CO2(g)",
    title: "Ichimlik sodasi + sirka",
    types: ["double-displacement", "gas-evolution", "neutralization"],
    safety: "low",
    observations: ["Jadal ko‘pirish — CO₂ pufakchalari", "Aralashma sezilarli sovuydi (endotermik)"],
    what: "Kuchsiz kislota gidrokarbonatni parchalaydi: tuz, suv va karbonat angidrid hosil bo‘ladi.",
    why: "HCO₃⁻ ioni H⁺ bilan beqaror H₂CO₃ hosil qiladi, u esa H₂O va CO₂ ga parchalanadi.",
    molecular: "HCO₃⁻ + CH₃COOH → CH₃COO⁻ + H₂O + CO₂↑.",
    principle: "Kislota-asos reaksiyasi; gaz chiqishi reaksiyani oxirigacha olib boradi.",
    vigor: 1,
    refs: ["openstax-4", "nbs"],
    example: true,
  },
  {
    id: "h2so4-naoh",
    equation: "H2SO4(aq) + 2NaOH(aq) -> Na2SO4(aq) + 2H2O(l)",
    title: "Sulfat kislotaning neytrallanishi",
    types: ["neutralization", "double-displacement"],
    safety: "caution",
    safetyNote: "Konsentrlangan sulfat kislota juda o‘yuvchi.",
    observations: ["Ko‘rinadigan o‘zgarish yo‘q, eritma rangsiz", "Eritma isiydi"],
    what: "Ikki asosli kislota ikki mol ishqor bilan to‘liq neytrallanadi.",
    why: "Har bir H⁺ ioni bitta OH⁻ bilan birikib suv hosil qiladi.",
    molecular: "2H⁺ + 2OH⁻ → 2H₂O; Na⁺ va SO₄²⁻ kuzatuvchi ionlar.",
    principle: "Neytrallanish; ekvivalentlar qonuni.",
    vigor: 0.2,
    refs: ["openstax-4", "nbs"],
  },
  {
    id: "haber",
    equation: "N2(g) + 3H2(g) <=>[Fe, t, p] 2NH3(g)",
    title: "Ammiak sintezi (Haber–Bosh jarayoni)",
    types: ["synthesis", "reversible", "catalytic", "redox"],
    safety: "danger",
    safetyNote: "Sanoat jarayoni: yuqori bosim (≈ 200 atm) va harorat (≈ 450 °C). Faqat konseptual model.",
    observations: ["Gazlar aralashmasida ammiak ulushi asta-sekin oshadi va muvozanatga yetadi", "Reaksiya issiqlik chiqaradi"],
    what: "Azot va vodorod temir katalizatorida ammiak hosil qiladi; teskari reaksiya ham boradi.",
    why: "Bosim oshirilsa muvozanat gaz molekulalari kamroq bo‘lgan tomonga (ammiakka) siljiydi.",
    molecular: "Juda mustahkam N≡N uch bog‘i katalizator sirtida bo‘shashadi; har bir N atomi uchta H bilan bog‘lanib piramida shaklidagi NH₃ hosil bo‘ladi.",
    principle: "Kimyoviy muvozanat va Le-Shatelye prinsipi; geterogen kataliz.",
    refs: ["openstax-13", "nbs"],
    example: true,
  },
  {
    id: "so2-o2",
    equation: "2SO2(g) + O2(g) <=>[V2O5, t] 2SO3(g)",
    title: "Oltingugurt(IV) oksidning oksidlanishi (kontakt usul)",
    types: ["synthesis", "reversible", "catalytic", "redox"],
    safety: "danger",
    safetyNote: "SO₂ va SO₃ zaharli, nafas yo‘llarini kuydiradi. Faqat konseptual model.",
    observations: ["Muvozanat aralashmasi hosil bo‘ladi", "Reaksiya issiqlik chiqaradi"],
    what: "Sulfat kislota ishlab chiqarishning asosiy bosqichi.",
    why: "V₂O₅ katalizatori muvozanatga tezroq erishishga yordam beradi.",
    molecular: "S atomi uchinchi kislorod atomini biriktiradi; burchakli SO₂ yassi uchburchak SO₃ ga aylanadi.",
    principle: "Kimyoviy muvozanat, kataliz.",
    refs: ["openstax-13", "nbs"],
  },
  {
    id: "c3h8-o2",
    equation: "C3H8(g) + 5O2(g) -> 3CO2(g) + 4H2O(l)",
    title: "Propanning yonishi",
    types: ["combustion", "redox"],
    safety: "caution",
    safetyNote: "Propan-havo aralashmasi portlovchi.",
    observations: ["Ko‘k alanga", "Suv bug‘i va karbonat angidrid hosil bo‘ladi"],
    what: "Maishiy gaz (propan) to‘liq yonadi.",
    why: "Mahsulotlardagi bog‘lar energiyasi yig‘indisi kattaroq — issiqlik ajraladi.",
    molecular: "Uglerod skeletidagi C–C va C–H bog‘lari uziladi, har bir C atomi CO₂ ga, har bir H juftligi H₂O ga o‘tadi.",
    principle: "Uglevodorodlarning yonishi.",
    flame: "#4f8fff",
    refs: ["openstax-5", "nbs"],
  },
  {
    id: "fecl3-naoh",
    equation: "FeCl3(aq) + 3NaOH(aq) -> Fe(OH)3(s) + 3NaCl(aq)",
    title: "Temir(III) gidroksidning cho‘kishi",
    types: ["double-displacement", "precipitation"],
    safety: "caution",
    observations: ["Qo‘ng‘ir-qizg‘ish iviqsimon cho‘kma tushadi", "Sariq eritma rangsizlanadi"],
    what: "Fe³⁺ ionlari OH⁻ ionlari bilan erimaydigan temir(III) gidroksid hosil qiladi.",
    why: "Fe(OH)₃ suvda deyarli erimaydi.",
    molecular: "Fe³⁺ + 3OH⁻ → Fe(OH)₃↓.",
    principle: "Fe³⁺ ioniga sifat reaksiyasi.",
    refs: ["openstax-4"],
  },
  {
    id: "cu-agno3",
    equation: "Cu(s) + 2AgNO3(aq) -> Cu(NO3)2(aq) + 2Ag(s)",
    title: "«Kumush daraxti»",
    types: ["single-displacement", "redox"],
    safety: "caution",
    observations: ["Mis sim sirtida kulrang-kumushrang kristallar o‘sadi", "Rangsiz eritma asta-sekin ko‘k tus oladi"],
    what: "Mis kumushni uning tuzidan siqib chiqaradi.",
    why: "Mis faollik qatorida kumushdan oldin turadi.",
    molecular: "Cu → Cu²⁺ + 2e⁻; 2Ag⁺ + 2e⁻ → 2Ag.",
    principle: "Metallarning elektrokimyoviy kuchlanish qatori.",
    vigor: 0.1,
    refs: ["openstax-17"],
  },
  {
    id: "na-h2o",
    equation: "2Na(s) + 2H2O(l) -> 2NaOH(aq) + H2(g)",
    title: "Natriyning suv bilan reaksiyasi",
    types: ["single-displacement", "redox", "gas-evolution"],
    safety: "restricted",
    safetyNote: "Juda shiddatli reaksiya: vodorod alangalanishi va ishqor sachrashi mumkin. Bu yerda faqat xavfsiz konseptual tasvir ko‘rsatiladi; real tajriba bo‘yicha ko‘rsatma berilmaydi.",
    observations: ["Metall suv yuzasida tez harakatlanadi va eriydi", "Gaz ajraladi, eritma ishqoriy bo‘lib qoladi"],
    what: "Ishqoriy metall suvdan vodorodni siqib chiqaradi va ishqor hosil qiladi.",
    why: "Natriy tashqi elektronini juda oson beradi.",
    molecular: "Na → Na⁺ + e⁻; 2H₂O + 2e⁻ → H₂ + 2OH⁻.",
    principle: "Ishqoriy metallarning faolligi.",
    vigor: 1,
    refs: ["openstax-18"],
  },
  {
    id: "co2-limewater",
    equation: "CO2(g) + Ca(OH)2(aq) -> CaCO3(s) + H2O(l)",
    title: "Ohakli suvning loyqalanishi",
    types: ["precipitation", "neutralization"],
    safety: "low",
    observations: ["Tiniq ohakli suv oq loyqaga aylanadi"],
    what: "Karbonat angidrid ohakli suvdan o‘tkazilganda kalsiy karbonat cho‘kadi.",
    why: "Kislotali oksid (CO₂) asos bilan tuz va suv hosil qiladi; CaCO₃ erimaydi.",
    molecular: "CO₂ + 2OH⁻ → CO₃²⁻ + H₂O; Ca²⁺ + CO₃²⁻ → CaCO₃↓.",
    principle: "Karbonat angidridga sifat reaksiyasi.",
    refs: ["openstax-4"],
    example: true,
  },
  {
    id: "kmno4-decomp",
    equation: "2KMnO4(s) ->[t] K2MnO4(s) + MnO2(s) + O2(g)",
    title: "Kaliy permanganatning parchalanishi",
    types: ["decomposition", "redox"],
    safety: "caution",
    observations: ["Qora-binafsha kristallar qizdirilganda qorayadi", "Kislorod ajraladi (cho‘g‘langan cho‘pni yondiradi)"],
    what: "Laboratoriyada kislorod olish usullaridan biri.",
    why: "Qizdirilganda permanganat beqaror bo‘lib, kislorod ajratadi.",
    molecular: "Mn⁺⁷ → Mn⁺⁶ va Mn⁺⁴ (qaytariladi), O⁻² → O⁰ (oksidlanadi).",
    principle: "Ichki molekulyar oksidlanish-qaytarilish.",
    refs: ["openstax-4"],
  },
  {
    id: "c2h5oh-o2",
    equation: "C2H5OH(l) + 3O2(g) -> 2CO2(g) + 3H2O(l)",
    title: "Etanolning yonishi",
    types: ["combustion", "redox"],
    safety: "caution",
    observations: ["Ko‘kimtir, deyarli ko‘rinmas alanga", "Suv bug‘i va karbonat angidrid hosil bo‘ladi"],
    what: "Spirt kislorodda to‘liq yonadi.",
    why: "Mahsulot bog‘lari barqarorroq — issiqlik ajraladi.",
    molecular: "C–C, C–H, C–O va O–H bog‘lari uziladi; C=O va O–H bog‘lari hosil bo‘ladi.",
    principle: "Organik moddalarning yonishi.",
    flame: "#6fa8ff",
    refs: ["openstax-5", "nbs"],
  },
  {
    id: "na2co3-hcl",
    equation: "Na2CO3(aq) + 2HCl(aq) -> 2NaCl(aq) + H2O(l) + CO2(g)",
    title: "Sodaga kislota ta’siri",
    types: ["double-displacement", "gas-evolution"],
    safety: "caution",
    observations: ["Jadal gaz pufakchalari (CO₂)", "Eritma rangsiz qoladi"],
    what: "Karbonat kislota ta’sirida parchalanadi.",
    why: "Beqaror H₂CO₃ CO₂ va H₂O ga parchalanadi.",
    molecular: "CO₃²⁻ + 2H⁺ → H₂O + CO₂↑.",
    principle: "Karbonat ioniga sifat reaksiyasi.",
    vigor: 0.8,
    refs: ["openstax-4"],
  },
  {
    id: "thermite",
    equation: "2Al(s) + Fe2O3(s) -> Al2O3(s) + 2Fe(s)",
    title: "Alyuminotermiya (termit reaksiyasi)",
    types: ["single-displacement", "redox"],
    safety: "restricted",
    safetyNote: "Juda yuqori harorat (2000 °C dan ortiq) va suyuq temir hosil bo‘ladi. Faqat molekulyar darajadagi konseptual model ko‘rsatiladi; amaliy ko‘rsatma berilmaydi.",
    observations: ["Juda yorqin yorug‘lik va kuchli issiqlik", "Temir suyuq holda hosil bo‘ladi"],
    what: "Alyuminiy temirni uning oksididan qaytaradi.",
    why: "Al₂O₃ hosil bo‘lishida Fe₂O₃ ga qaraganda ancha ko‘p energiya ajraladi.",
    molecular: "Al⁰ → Al⁺³, Fe⁺³ → Fe⁰; kislorod ionlari alyuminiyga o‘tadi.",
    principle: "Metallotermiya; oksidlarning hosil bo‘lish entalpiyalari taqqoslanadi.",
    refs: ["openstax-4", "nbs"],
  },
];

/* ---------------- oxidation states ---------------- */

const FIXED: Record<string, number> = { F: -1, Li: 1, Na: 1, K: 1, Rb: 1, Cs: 1, Be: 2, Mg: 2, Ca: 2, Sr: 2, Ba: 2, Al: 3, Zn: 2, Ag: 1 };

/** Average oxidation state of each element; elements that cannot be determined are omitted. */
export function oxidationStates(f: Pick<Formula, "counts" | "charge">, sub?: Substance): Record<string, number> {
  const els = Object.keys(f.counts);
  if (els.length === 1) return { [els[0]]: f.charge / f.counts[els[0]] };
  const out: Record<string, number> = {};
  if (sub?.ions && BY_SYMBOL[sub.ions.cat[0]]) out[sub.ions.cat[0]] = sub.ions.cat[1];
  for (const el of els) if (out[el] === undefined && FIXED[el] !== undefined) out[el] = FIXED[el];
  const metalPresent = els.some((e) => isMetal(e) && e !== "H");
  if (out.H === undefined && els.includes("H")) out.H = metalPresent && els.length === 2 ? -1 : 1;
  if (out.O === undefined && els.includes("O") && !els.includes("F")) out.O = sub?.cls === "peroxide" ? -1 : -2;
  for (const hal of ["Cl", "Br", "I"]) if (out[hal] === undefined && els.includes(hal) && !els.includes("O") && !els.includes("F")) out[hal] = -1;
  if (out.S === undefined && els.includes("S") && els.length === 2 && !els.includes("O") && !els.some((e) => ["F", "Cl", "Br", "I"].includes(e))) out.S = -2;
  const unknown = els.filter((e) => out[e] === undefined);
  if (unknown.length === 1) {
    const known = els.filter((e) => out[e] !== undefined).reduce((s, e) => s + out[e] * f.counts[e], 0);
    out[unknown[0]] = (f.charge - known) / f.counts[unknown[0]];
  }
  return out;
}

/** Warning when every element got a rule-based state but the total does not match the charge. */
export function formulaPlausibility(f: Formula, sub?: Substance): string | null {
  if (sub) return null;
  const els = Object.keys(f.counts);
  if (els.length < 2) return null;
  const st = oxidationStates(f, sub);
  if (Object.keys(st).length !== els.length) return null;
  const total = els.reduce((s, e) => s + st[e] * f.counts[e], 0);
  if (Math.abs(total - f.charge) > 1e-9) return `${f.text}: odatiy oksidlanish darajalariga mos kelmaydi — formula to‘g‘ri yozilganini tekshiring`;
  return null;
}

/* ---------------- classification ---------------- */

export interface Classified {
  type: ReactionType;
  reason: string;
}

export interface SpeciesFacts {
  term: Term;
  side: "reactant" | "product";
  sub?: Substance;
  state: Formula["state"];
}

const isElementSub = (f: Formula) => Object.keys(f.counts).length === 1 && f.charge === 0;

export function classify(eq: ParsedEquation, facts: SpeciesFacts[]): Classified[] {
  const out: Classified[] = [];
  const R = facts.filter((f) => f.side === "reactant");
  const P = facts.filter((f) => f.side === "product");
  const push = (type: ReactionType, reason: string) => {
    if (!out.some((o) => o.type === type)) out.push({ type, reason });
  };
  if (eq.arrow === "reversible") push("reversible", "Tenglamada ⇌ (qaytar) strelka ishlatilgan");
  if (eq.conditions.some((c) => c.kind === "catalyst")) push("catalytic", "Strelka ustida katalizator ko‘rsatilgan");
  if (R.length >= 2 && P.length === 1) push("synthesis", "Bir nechta moddadan bitta murakkab modda hosil bo‘ladi");
  if (R.length === 1 && P.length >= 2) push("decomposition", "Bitta modda bir nechta moddaga parchalanadi");
  const rEl = R.filter((f) => isElementSub(f.term.formula));
  const pEl = P.filter((f) => isElementSub(f.term.formula));
  if (R.length === 2 && P.length === 2 && rEl.length === 1 && pEl.length === 1 && rEl[0].term.formula.text !== pEl[0].term.formula.text)
    push("single-displacement", `Oddiy modda ${rEl[0].term.formula.text} murakkab moddadan ${pEl[0].term.formula.text} ni siqib chiqaradi`);
  const acid = R.find((f) => f.sub?.cls === "acid");
  const base = R.find((f) => f.sub?.cls === "base" || (f.sub?.cls === "salt" && /HCO3|CO3/.test(f.sub.ions?.an[0] ?? "")));
  const water = P.find((f) => hillKey(f.term.formula.counts) === "H2O");
  if (acid && R.find((f) => f.sub?.cls === "base") && water) push("neutralization", `Kislota (${acid.term.formula.text}) va asos o‘zaro ta’sirlashib suv hosil qiladi`);
  else if (R.find((f) => f.sub?.cls === "base") && R.find((f) => f.sub?.cls === "oxide" && ["CO2", "SO2", "SO3"].includes(f.sub.formula)) && water)
    push("neutralization", "Kislotali oksid asos bilan tuz va suv hosil qiladi");
  const ionicR = R.filter((f) => f.sub?.ions);
  const ionicP = P.filter((f) => f.sub?.ions);
  if (ionicR.length >= 2 && ionicP.length >= 1 && rEl.length === 0) {
    const pairs = (l: SpeciesFacts[]) => l.map((f) => `${f.sub!.ions!.cat[0]}|${f.sub!.ions!.an[0]}`);
    const rp = pairs(ionicR);
    const swapped = ionicP.some((f) => !rp.includes(`${f.sub!.ions!.cat[0]}|${f.sub!.ions!.an[0]}`));
    if (swapped) push("double-displacement", "Ikki murakkab modda o‘z tarkibiy qismlari (ionlari) bilan almashadi");
  } else if (base && acid && P.length >= 2 && rEl.length === 0) push("double-displacement", "Kislota va tuz/asos ionlari almashinadi");
  const aqueous = facts.some((f) => f.state === "aq");
  const ppt = P.find((f) => (f.state === "s" || f.term.formula.mark === "precipitate") && !isElementSub(f.term.formula) && aqueous && (f.sub ? f.sub.sol === "i" || f.sub.sol === "sl" : f.term.formula.mark === "precipitate"));
  if (ppt) push("precipitation", `${ppt.term.formula.text} suvda erimaydi va cho‘kmaga tushadi`);
  const gas = P.find((f) => f.state === "g" || f.term.formula.mark === "gas");
  if (gas && (aqueous || R.some((f) => f.state === "s" || f.state === "l")) && !R.some((f) => f.term.formula.text === "O2"))
    push("gas-evolution", `${gas.term.formula.text} gaz holida ajralib chiqadi`);
  const o2 = R.find((f) => f.term.formula.text === "O2");
  if (o2 && R.length === 2) {
    const fuel = R.find((f) => f !== o2)!;
    const fuelEls = Object.keys(fuel.term.formula.counts);
    const allOxides = P.every((f) => {
      const els = Object.keys(f.term.formula.counts);
      return els.includes("O") && els.length <= 2;
    });
    if (allOxides && (fuelEls.includes("C") || fuel.sub?.haz.includes("flammable") || fuel.sub?.cls === "element-metal" || fuelEls.join() === "H"))
      push("combustion", `${fuel.term.formula.text} kislorodda yonadi va oksid(lar) hosil bo‘ladi`);
  }
  // redox: any element changes its (average) oxidation state
  const states = (side: SpeciesFacts[]) => {
    const m: Record<string, Set<string>> = {};
    for (const f of side) {
      const st = oxidationStates(f.term.formula, f.sub);
      for (const [el, v] of Object.entries(st)) (m[el] ??= new Set()).add(v.toFixed(3));
    }
    return m;
  };
  const sr = states(R);
  const sp = states(P);
  const changed = Object.keys(sr).filter((el) => sp[el] && [...sr[el]].sort().join() !== [...sp[el]].sort().join());
  if (changed.length) push("redox", `Oksidlanish darajasi o‘zgaradi: ${changed.map((e) => `${e} (${[...sr[e]].map(fmtOx).join(", ")} → ${[...sp[e]].map(fmtOx).join(", ")})`).join("; ")}`);
  return out;
}

export function fmtOx(v: string | number) {
  const n = Number(v);
  const r = Number.isInteger(n) ? String(Math.abs(n)) : Math.abs(n).toFixed(2).replace(/0+$/, "");
  return n > 0 ? `+${r}` : n < 0 ? `−${r}` : "0";
}

/* ---------------- product prediction ---------------- */

const ACTIVITY = ["K", "Na", "Li", "Ca", "Mg", "Al", "Zn", "Fe", "Ni", "Sn", "Pb", "H", "Cu", "Ag", "Hg", "Au"];
const METAL_ION: Record<string, number> = { K: 1, Na: 1, Li: 1, Ca: 2, Mg: 2, Al: 3, Zn: 2, Fe: 2, Ni: 2, Sn: 2, Pb: 2, Cu: 2, Ag: 1 };
const OXIDE_CHARGE: Record<string, number> = { ...METAL_ION, Fe: 3, Cu: 2 };

function wrap(ion: string, n: number) {
  const poly = (ion.match(/[A-Z]/g) ?? []).length > 1 || /\d/.test(ion);
  return n === 1 ? ion : poly ? `(${ion})${n}` : `${ion}${n}`;
}

/** Neutral formula from a cation and an anion, e.g. Al3+ + SO4 2- → Al2(SO4)3. */
export function composeSalt(cat: string, catCharge: number, an: string, anCharge: number): string {
  const a = Math.abs(anCharge);
  const g = gcdInt(catCharge, a);
  const nCat = a / g;
  const nAn = catCharge / g;
  let text = an === "CH3COO" ? `${an}${wrap(cat, nCat)}` : `${wrap(cat, nCat)}${wrap(an, nAn)}`;
  if (an === "CH3COO" && nAn > 1) text = `(CH3COO)${nAn}${cat}`;
  const f = parseFormula(text);
  return findSubstance(f.counts)?.formula ?? text;
}
const gcdInt = (a: number, b: number): number => (b ? gcdInt(b, a % b) : a);

/** Solubility of an ionic product by the standard school solubility rules. */
export function ionSolubility(cat: string, an: string): "s" | "sl" | "i" {
  if (["Na", "K", "Li", "NH4"].includes(cat)) return "s";
  if (["NO3", "CH3COO", "ClO3"].includes(an)) return "s";
  if (["Cl", "Br", "I"].includes(an)) return cat === "Ag" || (cat === "Pb" && an === "I") ? "i" : cat === "Pb" ? "sl" : "s";
  if (an === "SO4") return ["Ba", "Pb", "Sr"].includes(cat) ? "i" : cat === "Ca" || cat === "Ag" ? "sl" : "s";
  if (an === "OH") return cat === "Ba" ? "s" : cat === "Ca" ? "sl" : "i";
  return "i";
}

export interface Prediction {
  products: string[];
  rule: string;
}

export function predictProducts(reactants: Formula[]): Prediction | null {
  const subs = reactants.map((f) => findSubstance(f.counts, f.charge));
  if (reactants.length === 1) return null;
  if (reactants.length !== 2 || subs.some((s) => !s)) return null;
  const [a, b] = subs as Substance[];
  const pick = (pred: (s: Substance) => boolean): [Substance, Substance] | null => (pred(a) ? [a, b] : pred(b) ? [b, a] : null);

  // acid + base → salt + water
  let p = pick((s) => s.cls === "acid");
  if (p && p[1].cls === "base" && p[1].ions && p[0].ions) {
    return { products: [composeSalt(p[1].ions.cat[0], p[1].ions.cat[1], p[0].ions.an[0], p[0].ions.an[1]), "H2O"], rule: "Kislota + asos → tuz + suv (neytrallanish)" };
  }
  // acid + carbonate / hydrogencarbonate → salt + water + CO2
  if (p && p[1].cls === "salt" && p[1].ions && ["CO3", "HCO3"].includes(p[1].ions.an[0]) && p[0].ions) {
    return { products: [composeSalt(p[1].ions.cat[0], p[1].ions.cat[1], p[0].ions.an[0], p[0].ions.an[1]), "H2O", "CO2"], rule: "Kislota + karbonat → tuz + suv + karbonat angidrid" };
  }
  // acid + basic oxide → salt + water
  if (p && p[1].cls === "oxide" && p[1].ions && p[0].ions) {
    return { products: [composeSalt(p[1].ions.cat[0], p[1].ions.cat[1], p[0].ions.an[0], p[0].ions.an[1]), "H2O"], rule: "Asosli oksid + kislota → tuz + suv" };
  }
  // metal + non-oxidising acid → salt + H2
  if (p && p[1].cls === "element-metal" && p[0].ions && p[0].formula !== "HNO3") {
    const m = p[1].formula;
    if (ACTIVITY.indexOf(m) >= 0 && ACTIVITY.indexOf(m) < ACTIVITY.indexOf("H") && METAL_ION[m]) {
      return { products: [composeSalt(m, METAL_ION[m], p[0].ions.an[0], p[0].ions.an[1]), "H2"], rule: "Faollik qatorida vodoroddan oldingi metall + kislota → tuz + vodorod" };
    }
    return null;
  }
  // alkali / alkaline-earth metal + water → hydroxide + H2
  p = pick((s) => s.cls === "water");
  if (p && p[1].cls === "element-metal" && ["Na", "K", "Li", "Ca"].includes(p[1].formula)) {
    const m = p[1].formula;
    return { products: [composeSalt(m, METAL_ION[m], "OH", -1), "H2"], rule: "Faol metall + suv → ishqor + vodorod" };
  }
  // basic oxide + water → hydroxide (only for soluble alkali / alkaline-earth oxides)
  if (p && p[1].cls === "oxide" && p[1].ions && ["Na", "K", "Li", "Ca", "Ba"].includes(p[1].ions.cat[0])) {
    return { products: [composeSalt(p[1].ions.cat[0], p[1].ions.cat[1], "OH", -1)], rule: "Asosli oksid + suv → ishqor" };
  }
  // acidic oxide + base → salt + water
  p = pick((s) => s.cls === "oxide" && ["CO2", "SO3"].includes(s.formula));
  if (p && p[1].cls === "base" && p[1].ions) {
    const an = p[0].formula === "CO2" ? "CO3" : "SO4";
    return { products: [composeSalt(p[1].ions.cat[0], p[1].ions.cat[1], an, -2), "H2O"], rule: "Kislotali oksid + asos → tuz + suv" };
  }
  // combustion
  p = pick((s) => s.formula === "O2");
  if (p) {
    const fuel = reactants[subs.indexOf(p[1])];
    const els = Object.keys(fuel.counts);
    if (els.every((e) => ["C", "H", "O"].includes(e)) && els.includes("C")) {
      return { products: els.includes("H") ? ["CO2", "H2O"] : ["CO2"], rule: "Organik modda yoki uglerodning to‘liq yonishi → CO₂ (+ H₂O)" };
    }
    if (p[1].formula === "H2") return { products: ["H2O"], rule: "Vodorodning yonishi → suv" };
    if (p[1].formula === "S") return { products: ["SO2"], rule: "Oltingugurtning yonishi → SO₂" };
    if (p[1].cls === "element-metal" && OXIDE_CHARGE[p[1].formula]) {
      const m = p[1].formula;
      return { products: [composeSalt(m, OXIDE_CHARGE[m], "O", -2)], rule: "Metall + kislorod → metall oksidi (eng barqaror oksidlanish darajasi)" };
    }
    return null;
  }
  // metal + salt solution → displacement
  p = pick((s) => s.cls === "element-metal");
  if (p && p[1].cls === "salt" && p[1].ions && BY_SYMBOL[p[1].ions.cat[0]]) {
    const m = p[0].formula;
    const other = p[1].ions.cat[0];
    if (["K", "Na", "Li", "Ca"].includes(m)) return null; // reacts with the water instead
    if (ACTIVITY.indexOf(m) >= 0 && ACTIVITY.indexOf(other) >= 0 && ACTIVITY.indexOf(m) < ACTIVITY.indexOf(other) && METAL_ION[m]) {
      return { products: [composeSalt(m, METAL_ION[m], p[1].ions.an[0], p[1].ions.an[1]), other], rule: "Faolroq metall kamroq faol metallni tuz eritmasidan siqib chiqaradi" };
    }
    return { products: [], rule: `Faollik qatorida ${m} ${other} dan keyin turadi — reaksiya bormaydi` };
  }
  // ion exchange between two dissolved ionic compounds
  if (a.ions && b.ions && a.cls !== "oxide" && b.cls !== "oxide") {
    const p1 = [a.ions.cat, b.ions.an] as const;
    const p2 = [b.ions.cat, a.ions.an] as const;
    const prodA = p1[0][0] === "H" ? null : composeSalt(p1[0][0], p1[0][1], p1[1][0], p1[1][1]);
    const prodB = p2[0][0] === "H" ? null : composeSalt(p2[0][0], p2[0][1], p2[1][0], p2[1][1]);
    const insolubleA = prodA && ionSolubility(p1[0][0], p1[1][0]) === "i";
    const insolubleB = prodB && ionSolubility(p2[0][0], p2[1][0]) === "i";
    const nh3 = (a.ions.cat[0] === "NH4" && b.ions.an[0] === "OH") || (b.ions.cat[0] === "NH4" && a.ions.an[0] === "OH");
    if (nh3) {
      const salt = a.ions.cat[0] === "NH4" ? composeSalt(b.ions.cat[0], b.ions.cat[1], a.ions.an[0], a.ions.an[1]) : composeSalt(a.ions.cat[0], a.ions.cat[1], b.ions.an[0], b.ions.an[1]);
      return { products: [salt, "NH3", "H2O"], rule: "Ammoniy tuzi + ishqor → tuz + ammiak + suv" };
    }
    if ((insolubleA || insolubleB) && prodA && prodB) {
      return { products: [prodA, prodB], rule: "Ionlar almashinuvi: erimaydigan modda (cho‘kma) hosil bo‘ladi" };
    }
    return { products: [], rule: "Ionlar almashinganda cho‘kma, gaz yoki suv hosil bo‘lmaydi — barcha ionlar eritmada qoladi, reaksiya bormaydi" };
  }
  return null;
}
