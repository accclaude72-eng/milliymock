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
  nbs: { title: "Wagman va boshq., The NBS Tables of Chemical Thermodynamic Properties (J. Phys. Chem. Ref. Data 11, Suppl. 2, 1982)", url: "https://srd.nist.gov/JPCRD/jpcrdS2Vol11.pdf" },
  iupac: { title: "IUPAC CIAAW — Standart atom massalari", url: "https://www.ciaaw.org/atomic-weights.htm" },
  pubchem: { title: "PubChem (NIH) — moddalar ma’lumotlar bazasi", url: "https://pubchem.ncbi.nlm.nih.gov/" },
};

export function pubchemUrl(englishName: string) {
  return `https://pubchem.ncbi.nlm.nih.gov/compound/${encodeURIComponent(englishName.split(/[/(]/)[0].trim())}`;
}
