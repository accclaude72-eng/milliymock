import type { Metadata } from "next";
import Link from "next/link";
import { ALL_PROFILES } from "@/lib/lab/analyze";
import { SUBSTANCES } from "@/lib/lab/compounds";
import { EXPERIMENTS } from "@/lib/lab/bio/experiments";
import { PHYS_EXPERIMENTS } from "@/lib/lab/phys/models";
import { NA_TYPES } from "@/lib/lab/bio/nucleic";

export const metadata: Metadata = {
  title: "Virtual laboratoriya",
  description: "Milliy Mock virtual ilmiy laboratoriyasi: 3D kimyo va biologiya laboratoriyalari, tenglamalar tahlili, mikroskop, anatomiya va tajribalar.",
};

const FEATURES = [
  ["Tenglama parseri", "Indekslar, qavslar, zaryadlar, holat belgilari (s, l, g, aq), kristallogidratlar, ↑ ↓ belgilari va strelka ustidagi shartlar."],
  ["Aniq tenglashtirish", "Chiziqli algebra (kasrlar bilan aniq hisob) asosida eng kichik butun koeffitsiyentlar. Asl tenglamangiz hech qachon jimgina o‘zgartirilmaydi."],
  ["Reaksiya turlari", "Birikish, parchalanish, o‘rin olish, almashinish, neytrallanish, cho‘kma, gaz ajralishi, yonish, oksidlanish-qaytarilish."],
  ["3D laboratoriya", "Stakan, kolba, probirka, shtativ, spirt lampasi, gorelka va boshqa jihozlar; quyish, aralashtirish, qizdirish animatsiyalari."],
  ["Molekulalar", "Shar-tayoqcha, fazoviy, struktura va zarrachalar ko‘rinishi. Bog‘lar uzilishi va hosil bo‘lishi, atomni bosib ma’lumot olish."],
  ["Halol natijalar", "Har bir natijada ishonchlilik belgisi: tekshirilgan model, taxminiy vizualizatsiya yoki konseptual model."],
];

export default function LabHome() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="eyebrow">Yangi bo‘lim</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Virtual laboratoriya</h1>
      <p className="mt-3 max-w-2xl text-ink-2">
        Kimyoviy tenglamani yozing — laboratoriya uni tushunadi, tekshiradi, kerakli jihozlarni stolga qo‘yadi va reaksiyani molekulalar darajasigacha ko‘rsatadi. Asosiy hisob-kitoblar sun’iy intellektsiz, sizning brauzeringizda ishlaydi.
      </p>

      <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Link href="/lab/kimyo" className="group rounded-2xl border border-hair bg-card p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-4xl" aria-hidden>
              ⚗️
            </span>
            <span className="chip chip-ok">Ishlaydi</span>
          </div>
          <h2 className="display mt-4 text-3xl">Kimyo laboratoriyasi</h2>
          <p className="mt-2 text-sm text-ink-2">
            Tenglama tahlili, tenglashtirish, {ALL_PROFILES.length} ta tekshirilgan reaksiya profili, {SUBSTANCES.length} ta modda ma’lumotlari, 3D stol va molekulyar animatsiya.
          </p>
          <span className="mt-4 inline-block font-semibold text-accent group-hover:underline">Laboratoriyaga kirish →</span>
        </Link>
        <Link href="/lab/biologiya" className="group rounded-2xl border border-hair bg-card p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-4xl" aria-hidden>
              🧬
            </span>
            <span className="chip chip-ok">Ishlaydi</span>
          </div>
          <h2 className="display mt-4 text-3xl">Biologiya laboratoriyasi</h2>
          <p className="mt-2 text-sm text-ink-2">3D hujayralar, {NA_TYPES.length} ta DNK/RNK turi va jarayoni (replikatsiya, transkripsiya, translyatsiya), virtual mikroskop, anatomiya va {EXPERIMENTS.length} ta tajriba.</p>
          <span className="mt-4 inline-block font-semibold text-accent group-hover:underline">Laboratoriyaga kirish →</span>
        </Link>
        <Link href="/lab/fizika" className="group rounded-2xl border border-hair bg-card p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-4xl" aria-hidden>
              🧲
            </span>
            <span className="chip chip-ok">Yangi</span>
          </div>
          <h2 className="display mt-4 text-3xl">Fizika laboratoriyasi</h2>
          <p className="mt-2 text-sm text-ink-2">{PHYS_EXPERIMENTS.length} ta tajriba: mexanika, tebranishlar, elektr, optika va termodinamika. Harakat haqiqiy tenglamalar bo‘yicha real vaqtda hisoblanadi.</p>
          <span className="mt-4 inline-block font-semibold text-accent group-hover:underline">Laboratoriyaga kirish →</span>
        </Link>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {[
          ["/lab/molekula", "⚛️", "Molecular Studio", "Molekulani atomdan quring: valentlik tekshiruvi, VSEPR geometriyasi, SMILES, o‘lchashlar, izomerlarni taqqoslash, eksport/import."],
          ["/lab/titrlash", "🧪", "Titrlash laboratoriyasi", "Byuretka va indikatorlar bilan kislota-asos titrlash; pH zaryad balansi bo‘yicha aniq hisoblanadi, egri chiziq va CSV."],
        ].map(([href, icon, title, text]) => (
          <Link key={href} href={href} className="group flex gap-4 rounded-2xl border border-hair bg-card p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className="text-3xl" aria-hidden>
              {icon}
            </span>
            <span>
              <span className="block text-lg font-semibold">{title}</span>
              <span className="mt-1 block text-sm text-ink-2">{text}</span>
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-4 text-sm text-ink-2">🔒 Laboratoriyalarga kirish uchun administrator ruxsat berishi kerak. Ruxsatingiz bo‘lmasa, o‘qituvchingiz yoki administrator bilan bog‘laning.</p>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(([t, d]) => (
          <div key={t} className="rounded-xl border border-hair p-4">
            <h3 className="font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-ink-2">{d}</p>
          </div>
        ))}
      </div>

      <p className="mt-10 max-w-3xl text-xs text-muted">
        Bu virtual o‘quv simulyatsiyasi. Ekrandagi rang, gaz, cho‘kma va harorat ko‘rsatkichlari — vizual tasvir, o‘lchangan natija emas. Xavfli reaksiyalar uchun amaliy ko‘rsatma berilmaydi.
      </p>
    </div>
  );
}
