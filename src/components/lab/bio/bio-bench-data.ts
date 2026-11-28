/* Biology bench apparatus catalogue (no three.js, safe for the main bundle). */

export const BIO_APPARATUS: { id: string; uz: string; use: string; opens?: string }[] = [
  { id: "microscope", uz: "Yorug‘lik mikroskopi", use: "Obyektivlar 4×, 10×, 40×, 100× (immersion), okular 10×. Bosing — virtual mikroskop ochiladi.", opens: "microscope" },
  { id: "slides", uz: "Buyum oynalari (preparatlar)", use: "Namuna yupqa qatlam qilib buyum oynasiga joylanadi va qoplag‘ich oyna bilan yopiladi.", opens: "microscope" },
  { id: "petri", uz: "Petri likopchalari", use: "Ozuqa muhitida (agar) mikroorganizmlar koloniyalarini o‘stirish uchun." },
  { id: "jars", uz: "Biologik namunalar idishlari", use: "Fiksatsiyalangan namunalarni saqlash." },
  { id: "rack", uz: "Probirkalar shtativi", use: "Probirkalarni tik holda saqlash." },
  { id: "pipette", uz: "Pipetka", use: "Aniq hajmdagi suyuqlikni o‘tkazish." },
  { id: "dropper", uz: "Tomizgich", use: "Bo‘yoq yoki suvni tomchilab qo‘shish." },
  { id: "scale", uz: "Raqamli o‘lchov asbobi", use: "Massa va boshqa kattaliklarni o‘lchash." },
  { id: "cellmodel", uz: "Hujayra modeli", use: "Bosing — 3D hujayra ko‘rinishi ochiladi.", opens: "cell" },
  { id: "torso", uz: "Anatomik tana modeli", use: "Bosing — 3D anatomiya ko‘rinishi ochiladi.", opens: "anatomy" },
  { id: "screen", uz: "Interaktiv ilmiy ekran", use: "Biologik tajribalar to‘plami. Bosing — tajribalar ochiladi.", opens: "experiments" },
];
export const BIO_APPARATUS_BY_ID = Object.fromEntries(BIO_APPARATUS.map((a) => [a.id, a]));
