import type { Metadata } from "next";
import Link from "next/link";
import { APPARATUS } from "@/components/lab/catalog";
import { BIO_APPARATUS } from "@/components/lab/bio/bio-bench-data";
import { LabCodeForm } from "@/components/lab/lab-code-form";
import { LabCards } from "@/components/landing/science";
import { ALL_PROFILES } from "@/lib/lab/analyze";
import { SUBSTANCES } from "@/lib/lab/compounds";
import { NA_TYPES } from "@/lib/lab/bio/nucleic";
import { TRAITS } from "@/lib/lab/bio/genetics";
import { PHYS_EQUIPMENT } from "@/lib/lab/phys/equipment";
import { ANALYTES, INDICATORS } from "@/lib/lab/titration";

export const metadata: Metadata = {
  title: "Virtual laboratoriya",
  description: "ATLAS LAB: kimyo, biologiya va fizika 3D laboratoriyalari, Molecular Studio (PubChem / RCSB PDB qidiruvi), titrlash, DNK/RNK va genetika.",
};

/* Every number on this page is counted from the app's own data modules. */
const TOOLS: { href: string; tag: string; title: string; text: string }[] = [
  {
    href: "/lab/molekula",
    tag: "Qidiruv + konstruktor",
    title: "Molecular Studio",
    text: "Istalgan moddani nomi, formulasi, SMILES, CAS yoki PDB ID bo‘yicha toping — tuzilma PubChem yoki RCSB PDB’dan olinadi va tekshiriladi. Molekulani atomdan qurish ham mumkin.",
  },
  {
    href: "/lab/titrlash",
    tag: `${ANALYTES.length} eritma · ${INDICATORS.length} indikator`,
    title: "Titrlash",
    text: "Byuretka va pH-metr bilan kislota-asos titrlash. pH zaryad balansi tenglamasidan aniq hisoblanadi; egri chiziq va CSV.",
  },
  {
    href: "/lab/biologiya#nucleic",
    tag: `${NA_TYPES.length} ta tur va jarayon`,
    title: "DNK va RNK",
    text: "A-, B-, Z-DNK va RNK shakllari, replikatsiya, transkripsiya, translyatsiya, genetik kod.",
  },
  {
    href: "/lab/biologiya#genetics",
    tag: `${TRAITS.length} ta belgi`,
    title: "Genetika",
    text: "Punnet katakchasi: mono- va digibrid, chala dominantlik, AB0 qon guruhi, X ga bog‘langan irsiyat; avlodlar namunasi χ² testi bilan.",
  },
];

const LEVELS: [string, string, string][] = [
  ["3", "Ma’lumotga asoslangan", "Natija bazadagi tekshirilgan ma’lumotdan (masalan PubChem tuzilmasi, ΔH° jadvali) yoki aniq tenglamadan hisoblangan."],
  ["2", "Qoidaga asoslangan", "Sifat jihatdan to‘g‘ri model (VSEPR geometriyasi, reaksiya kinetikasi profili). Ko‘rinish to‘g‘ri, sonlar taxminiy."],
  ["1", "Vizual tasvir", "Tushunish uchun sxematik ko‘rinish — o‘lchov sifatida ishlatilmaydi."],
];

export default function LabHome() {
  return (
    <div>
      <section className="border-b border-hair">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <div>
            <p className="eyebrow">ATLAS LAB</p>
            <h1 className="display mt-2 text-5xl sm:text-6xl">Virtual laboratoriya</h1>
            <p className="mt-4 max-w-2xl text-lg text-ink-2">
              Uchta to‘liq jihozlangan 3D xona: kimyo, biologiya va fizika. Har birida haqiqiy o‘lchamdagi jihozlar, kashfiyot rejimi (jihozni bosing — kamera yaqinlashib, u haqida ma’lumot beradi) va
              hisoblangan tajribalar. Asosiy hisob-kitoblar sun’iy intellektsiz, sizning brauzeringizda ishlaydi.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-3 text-center">
            {(
              [
                [String(APPARATUS.length), "kimyo jihozi"],
                [String(BIO_APPARATUS.length), "biologiya jihozi"],
                [String(PHYS_EQUIPMENT.length), "fizika xonasi asbobi"],
                [String(ALL_PROFILES.length), "reaksiya profili"],
                [String(SUBSTANCES.length), "modda ma’lumoti"],
                ["3D", "har bir xonada"],
              ] as [string, string][]
            ).map(([v, l]) => (
              <div key={l} className="flex flex-col-reverse rounded-xl border border-hair bg-card px-2 py-3">
                <dt className="text-xs text-muted">{l}</dt>
                <dd className="num text-2xl font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h2 className="text-xl font-semibold">Laboratoriyalar</h2>
        <LabCards className="mt-5" />
        <LabCodeForm />
      </section>

      <section className="border-y border-hair bg-paper-2/60">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <h2 className="text-xl font-semibold">Alohida vositalar</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {TOOLS.map((t) => (
              <Link key={t.href} href={t.href} className="lift group flex flex-col rounded-2xl border border-hair bg-card p-5">
                <span className="font-mono text-[11px] uppercase tracking-wider text-accent">{t.tag}</span>
                <span className="mt-1 text-lg font-semibold group-hover:text-accent">{t.title} →</span>
                <span className="mt-1 text-sm text-ink-2">{t.text}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="text-xl font-semibold">Natijalarga qanchalik ishonish mumkin?</h2>
          <p className="mt-2 text-sm text-ink-2">
            Har bir natija yonida uning ishonchlilik darajasi yoziladi. Biror narsa taxminiy bo‘lsa, laboratoriya buni ochiq aytadi; topilmagan modda yoki tuzilma hech qachon «taxmin qilib» chizilmaydi.
          </p>
          <p className="mt-4 rounded-xl border border-hair bg-card p-4 text-sm">
            🔒 Laboratoriyalarga kirish uchun administrator ruxsat berishi kerak. Ruxsatingiz bo‘lmasa, o‘qituvchingiz yoki administrator bilan bog‘laning.
          </p>
        </div>
        <ol className="space-y-3">
          {LEVELS.map(([n, t, d]) => (
            <li key={n} className="flex gap-4 rounded-xl border border-hair bg-card p-4">
              <span className="num grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-lg font-semibold text-accent-ink">{n}</span>
              <span>
                <span className="block font-semibold">{t}</span>
                <span className="mt-0.5 block text-sm text-ink-2">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <p className="mx-auto max-w-7xl px-4 pb-12 text-xs text-muted sm:px-6">
        Bu virtual o‘quv simulyatsiyasi. Ekrandagi rang, gaz, cho‘kma va harorat ko‘rsatkichlari — model natijasi, laboratoriya o‘lchovi emas. Xavfli reaksiyalar uchun amaliy ko‘rsatma berilmaydi; anatomik modellar tibbiy tashxis
        vositasi emas.
      </p>
    </div>
  );
}
