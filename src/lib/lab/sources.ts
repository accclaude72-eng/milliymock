/* Reference sources cited by reaction profiles and data tables (also listed in SOURCES.md). */

export const SOURCES: Record<string, { title: string; url: string }> = {
  "openstax-4": { title: "OpenStax Chemistry 2e, 4-bob: Kimyoviy reaksiyalar stexiometriyasi va turlari", url: "https://openstax.org/books/chemistry-2e/pages/4-introduction" },
  "openstax-5": { title: "OpenStax Chemistry 2e, 5-bob: Termokimyo", url: "https://openstax.org/books/chemistry-2e/pages/5-introduction" },
  "openstax-12": { title: "OpenStax Chemistry 2e, 12-bob: Kinetika va kataliz", url: "https://openstax.org/books/chemistry-2e/pages/12-introduction" },
  "openstax-13": { title: "OpenStax Chemistry 2e, 13-bob: Kimyoviy muvozanat", url: "https://openstax.org/books/chemistry-2e/pages/13-introduction" },
  "openstax-14": { title: "OpenStax Chemistry 2e, 14-bob: Kislota va asoslar", url: "https://openstax.org/books/chemistry-2e/pages/14-introduction" },
  "openstax-16": { title: "OpenStax Chemistry 2e, 16-bob: Termodinamika", url: "https://openstax.org/books/chemistry-2e/pages/16-introduction" },
  "openstax-17": { title: "OpenStax Chemistry 2e, 17-bob: Elektrokimyo", url: "https://openstax.org/books/chemistry-2e/pages/17-introduction" },
  "openstax-18": { title: "OpenStax Chemistry 2e, 18-bob: Asosiy guruh elementlari", url: "https://openstax.org/books/chemistry-2e/pages/18-introduction" },
  "openstax-bio-4": { title: "OpenStax Biology 2e, 4-bob: Hujayra tuzilishi", url: "https://openstax.org/books/biology-2e/pages/4-introduction" },
  "openstax-bio-5": { title: "OpenStax Biology 2e, 5-bob: Membranalar tuzilishi va funksiyasi", url: "https://openstax.org/books/biology-2e/pages/5-introduction" },
  "openstax-bio-6": { title: "OpenStax Biology 2e, 6-bob: Metabolizm va fermentlar", url: "https://openstax.org/books/biology-2e/pages/6-introduction" },
  "openstax-bio-7": { title: "OpenStax Biology 2e, 7-bob: Hujayraviy nafas olish", url: "https://openstax.org/books/biology-2e/pages/7-introduction" },
  "openstax-bio-8": { title: "OpenStax Biology 2e, 8-bob: Fotosintez", url: "https://openstax.org/books/biology-2e/pages/8-introduction" },
  "openstax-bio-10": { title: "OpenStax Biology 2e, 10-bob: Hujayra ko‘payishi", url: "https://openstax.org/books/biology-2e/pages/10-introduction" },
  "openstax-bio-11": { title: "OpenStax Biology 2e, 11-bob: Meyoz va jinsiy ko‘payish", url: "https://openstax.org/books/biology-2e/pages/11-introduction" },
  "openstax-bio-14": { title: "OpenStax Biology 2e, 14-bob: DNK tuzilishi va funksiyasi", url: "https://openstax.org/books/biology-2e/pages/14-introduction" },
  "openstax-bio-19": { title: "OpenStax Biology 2e, 19-bob: Populyatsiyalar evolyutsiyasi", url: "https://openstax.org/books/biology-2e/pages/19-introduction" },
  "openstax-ap-19": { title: "OpenStax Anatomy and Physiology 2e, 19-bob: Yurak", url: "https://openstax.org/books/anatomy-and-physiology-2e/pages/19-introduction" },
  "openstax-ap": { title: "OpenStax Anatomy and Physiology 2e", url: "https://openstax.org/details/books/anatomy-and-physiology-2e" },
  "openstax-up1-9": { title: "OpenStax University Physics 1, 9.4: To‘qnashuv turlari", url: "https://openstax.org/books/university-physics-volume-1/pages/9-4-types-of-collisions" },
  "openstax-up1-11": { title: "OpenStax University Physics 1, 11.1: Dumalash harakati", url: "https://openstax.org/books/university-physics-volume-1/pages/11-1-rolling-motion" },
  rapier: { title: "Rapier — Dimforge qattiq jismlar fizika dvigateli (3D simulyatsiya)", url: "https://rapier.rs/" },
  nbs: { title: "Wagman va boshq., The NBS Tables of Chemical Thermodynamic Properties (J. Phys. Chem. Ref. Data 11, Suppl. 2, 1982)", url: "https://srd.nist.gov/JPCRD/jpcrdS2Vol11.pdf" },
  iupac: { title: "IUPAC CIAAW — Standart atom massalari", url: "https://www.ciaaw.org/atomic-weights.htm" },
  pubchem: { title: "PubChem (NIH) — moddalar ma’lumotlar bazasi", url: "https://pubchem.ncbi.nlm.nih.gov/" },
};

export function pubchemUrl(englishName: string) {
  return `https://pubchem.ncbi.nlm.nih.gov/compound/${encodeURIComponent(englishName.split(/[/(]/)[0].trim())}`;
}
