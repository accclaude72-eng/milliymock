import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Android ilovalar",
  description: "Best ilovalari: o‘quvchi, ota-ona, o‘qituvchi va assistent uchun alohida Android ilovalar.",
};

const APPS = [
  {
    file: "/ilovalar/best-academy-oquvchi.apk",
    name: "BA Student",
    who: "O‘quvchilar uchun",
    emoji: "🎓",
    grad: "from-[#2E1065] via-[#7C3AED] to-[#F472B6]",
    login: "Saytdagi ID raqam (yoki email) va parol",
    points: ["Haftalik test natijalari va o‘sish grafigi", "O‘qituvchi yuklagan video va fayllar", "Kimyo, biologiya, fizika 3D laboratoriyalari", "A+ sertifikat yo‘l xaritasi", "Haftalik test taymeri va kunlik motivatsiya bildirishnomalari"],
  },
  {
    file: "/ilovalar/best-academy-ota-ona.apk",
    name: "BA Ota-Ona",
    who: "Ota-onalar uchun",
    emoji: "👨‍👩‍👧",
    grad: "from-[#7C2D12] via-[#EA580C] to-[#FBBF24]",
    login: "Farzandingizning logini va paroli",
    points: ["Farzandning haftalik natijalari", "O‘qituvchi izohlari", "Mock imtihon ballari", "Natija keskin o‘zgarsa — AI xabari va test taymeri", "Faqat ko‘rish — hisobni o‘zgartirib bo‘lmaydi"],
  },
  {
    file: "/ilovalar/best-academy-oqituvchi.apk",
    name: "BA Teacher",
    who: "O‘qituvchilar uchun",
    emoji: "📘",
    grad: "from-[#0C2A6B] via-[#0EA5E9] to-[#34D399]",
    login: "Administrator bergan login va parol",
    points: ["Yo‘qlama — “Kelmadi” bosilsa ota-onaga push va SMS", "AI tekshiradigan testlar: varaqni rasmga oling, AI variantni o‘zi aniqlaydi", "Rejadagi mavzular va guruhning o‘zlashtirish foizi", "Ota-onalarga SMS (smartfonsiz ham)", "O‘z assistentlarini qo‘shish va ruxsat berish", "Video, fayl, natijalar tarixi va AI agentlar"],
  },
  {
    file: "/ilovalar/best-academy-assistent.apk",
    name: "BA Assistant",
    who: "O‘qituvchi assistentlari uchun",
    emoji: "🧑‍💼",
    grad: "from-[#431407] via-[#EA580C] to-[#FDBA74]",
    login: "Ustoz bergan “a.” bilan boshlanadigan login va parol",
    points: ["Faqat ustoz ruxsat bergan bo‘limlar", "Yo‘qlama qilish", "Test mavzusi, variantlar soni va javoblar kalitini kiritish", "O‘quvchi varaqlarini rasmga olish — AI tekshiradi", "Ota-onalarga SMS", "Har bir amal ustoz va CEO’ga ko‘rinadi"],
  },
];

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <p className="eyebrow">Android</p>
      <h1 className="display mt-2 text-5xl leading-tight">To‘rtta ilova — har kim uchun o‘zi</h1>
      <p className="mt-3 max-w-2xl text-ink-2">Ilovalar internet orqali saytning o‘zi bilan ishlaydi: o‘qituvchi kiritgan natija bir zumda o‘quvchi va ota-onaga ko‘rinadi.</p>

      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {APPS.map((a) => (
          <article key={a.file} className="flex flex-col overflow-hidden rounded-3xl border border-hair bg-card">
            <div className={`bg-gradient-to-br ${a.grad} p-6 text-white`}>
              <span className="grid size-14 place-items-center rounded-2xl bg-white/20 text-3xl" aria-hidden>
                {a.emoji}
              </span>
              <p className="mt-4 text-sm font-semibold uppercase tracking-wider text-white/80">{a.who}</p>
              <h2 className="text-2xl font-bold">{a.name}</h2>
            </div>
            <div className="flex flex-1 flex-col p-5">
              <ul className="space-y-1.5 text-sm text-ink-2">
                {a.points.map((p) => (
                  <li key={p}>✓ {p}</li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-muted">Kirish: {a.login}</p>
              <a href={a.file} download className="btn mt-5 justify-center">
                APK yuklab olish
              </a>
            </div>
          </article>
        ))}
      </div>

      <section className="mt-10 rounded-3xl border border-hair bg-card p-6">
        <h2 className="text-xl font-semibold">📱 iPhone (iOS) uchun</h2>
        <p className="mt-2 text-sm text-ink-2">iPhone’da ilova sifatida o‘rnatish uchun Safari’da kerakli sahifani oching, pastdagi “Ulashish” (□↑) tugmasini bosing va “Bosh ekranga qo‘shish” (Add to Home Screen) ni tanlang. Ikonka bosh ekranda paydo bo‘ladi va ilova kabi to‘liq ekranda ochiladi.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <Link href="/kabinet/guruh" className="btn-ghost justify-center">🎓 O‘quvchi sahifasi</Link>
          <Link href="/ota-ona" className="btn-ghost justify-center">👨‍👩‍👧 Ota-ona sahifasi</Link>
          <Link href="/oqituvchi" className="btn-ghost justify-center">📘 O‘qituvchi sahifasi</Link>
        </div>
      </section>

      <section className="mt-12 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold">Qanday o‘rnatiladi</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink-2">
            <li>Kerakli ilovaning “APK yuklab olish” tugmasini telefonda bosing.</li>
            <li>Yuklangan faylni oching. Telefon so‘rasa, brauzerga “Noma’lum manbalardan o‘rnatish”ga ruxsat bering.</li>
            <li>“O‘rnatish”ni bosing va ilovani oching.</li>
            <li>Android 8.0 va undan yangi telefonlarda ishlaydi.</li>
          </ol>
        </div>
        <div className="rounded-2xl border border-hair bg-paper-2/60 p-5 text-sm text-ink-2">
          <h2 className="font-semibold text-ink">Brauzerda ham ishlaydi</h2>
          <p className="mt-2">Ilova o‘rnatmasdan ham foydalanish mumkin:</p>
          <ul className="mt-2 space-y-1">
            <li>
              O‘quvchi: <Link className="underline" href="/kabinet/guruh">Guruhim</Link> va <Link className="underline" href="/kabinet/a-plus">A+ yo‘li</Link>
            </li>
            <li>
              Ota-ona: <Link className="underline" href="/ota-ona">Ota-onalar paneli</Link>
            </li>
            <li>
              O‘qituvchi: <Link className="underline" href="/oqituvchi">O‘qituvchi paneli</Link>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
