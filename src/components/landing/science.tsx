/*
 * Homepage — Virtual Science, Molecular Studio and learning-tools sections.
 * Every number shown here is counted from the application's own data modules at build time
 * (no invented statistics).
 */

import Link from "next/link";
import { APPARATUS } from "@/components/lab/catalog";
import { BIO_APPARATUS } from "@/components/lab/bio/bio-bench-data";
import { EXAMPLES } from "@/lib/lab/analyze";
import { CURATED } from "@/lib/lab/dynamics";
import { EXPERIMENTS } from "@/lib/lab/bio/experiments";
import { PHYS_EXPERIMENTS } from "@/lib/lab/phys/models";
import { PRESETS } from "@/lib/lab/molstudio";
import { ANALYTES } from "@/lib/lab/titration";
import { Reveal } from "@/components/reveal";
import { HeroCanvas } from "./hero-canvas";

/* ---------- hero ---------- */

export function ScienceHero() {
  return (
    <section className="relative overflow-hidden border-b border-hair">
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:pb-20 lg:pt-16">
        <div className="animate-rise">
          <p className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-accent">
              <span className="h-2 w-2 rounded-full bg-accent" /> Imtihon · Laboratoriya · Molekulalar
            </span>
          </p>
          <h1 className="display mt-5 text-[2.6rem] sm:text-6xl xl:text-[4.6rem]">
            Milliy sertifikatga tayyorlaning va fanni <em className="text-accent">3D laboratoriyada</em> ko‘ring
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            Rasmiy formatdagi mock-imtihonlar, kimyo, biologiya va fizika virtual laboratoriyalari hamda istalgan moddaning haqiqiy 3D tuzilmasini ko‘rsatadigan Molecular Studio — bitta platformada.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/imtihonlar" className="btn btn-primary !min-h-12 !px-6 !text-base">
              Mock imtihonni boshlash →
            </Link>
            <Link href="/lab" className="btn !min-h-12 !px-6 !text-base">
              Virtual laboratoriyalar
            </Link>
            <Link href="/lab/molekula" className="btn btn-ghost !min-h-12 !px-4 !text-base">
              ⌬ Molecular Studio
            </Link>
          </div>
          <ul className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-3 border-t border-hair pt-5 text-sm sm:grid-cols-4">
            {(
              [
                ["4 + 1", "fan va Multilevel"],
                [String(EXAMPLES.length), "tayyor reaksiya"],
                [String(EXPERIMENTS.length + PHYS_EXPERIMENTS.length), "interaktiv tajriba"],
                ["PubChem", "+ RCSB PDB qidiruvi"],
              ] as [string, string][]
            ).map(([v, l]) => (
              <li key={l}>
                <span className="num block text-2xl font-semibold">{v}</span>
                <span className="text-xs text-muted">{l}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative h-[340px] animate-rise self-center [animation-delay:120ms] sm:h-[420px] lg:h-[520px]">
          <HeroCanvas />
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap justify-between gap-2 text-[11px] text-muted">
            <span className="rounded-full bg-card/80 px-2 py-0.5 backdrop-blur-sm">Kofein · C₈H₁₀N₄O₂ · PubChem CID 2519</span>
            <span className="rounded-full bg-card/80 px-2 py-0.5 backdrop-blur-sm">B-DNK · 10,5 j.a./aylanish</span>
          </div>
        </div>
      </div>
      {/* product strip */}
      <div className="border-t border-hair bg-card/70">
        <div className="mx-auto grid max-w-7xl grid-cols-2 divide-hair px-4 sm:px-6 md:grid-cols-4 md:divide-x">
          {(
            [
              ["/imtihonlar", "Imtihonlar", "Y1, Y2, O1, O2 · server vaqti", "▤"],
              ["/lab", "Virtual laboratoriyalar", "Kimyo · Biologiya · Fizika", "⚗"],
              ["/lab/molekula", "Molecular Studio", "Qidiruv va konstruktor", "⌬"],
              ["/kartalar", "O‘quv vositalari", "Kartalar, videolar, xonalar", "✎"],
            ] as [string, string, string, string][]
          ).map(([href, t, s, icon]) => (
            <Link key={href} href={href} className="group flex items-center gap-3 py-4 md:px-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-lg text-accent-ink">{icon}</span>
              <span>
                <span className="block font-semibold group-hover:text-accent">{t}</span>
                <span className="block text-xs text-muted">{s}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- virtual laboratories ---------- */

const LABS = [
  {
    href: "/lab/kimyo",
    tag: "ATLAS CHEM",
    title: "Kimyo laboratoriyasi",
    tone: { bg: "#e9f6f8", ink: "#0b6f7f", line: "#bfe3ea" },
    lead: "Tenglamani yozing — tizim uni tekshiradi, tenglashtiradi va 3D stolda bajaradi. Har bir reaksiya o‘z kinetikasi bilan boradi.",
    facts: () => [
      `${EXAMPLES.length} ta tayyor reaksiya`,
      `${Object.keys(CURATED).length} tasiga alohida dinamika profili`,
      `${APPARATUS.length} ta jihoz katalogi`,
      `Titrlash: ${ANALYTES.length} ta tahliliy eritma`,
    ],
    links: [
      ["/lab/kimyo", "Laboratoriya"],
      ["/lab/titrlash", "Titrlash"],
    ],
  },
  {
    href: "/lab/biologiya",
    tag: "ATLAS BIO",
    title: "Biologiya laboratoriyasi",
    tone: { bg: "#eef4ee", ink: "#3f6b4d", line: "#cfe0d2" },
    lead: "Hujayra, DNK va RNK, genetika, anatomiya va virtual mikroskop — steril ish shkafi, PCR va elektroforez stoli bilan.",
    facts: () => [`${EXPERIMENTS.length} ta interaktiv tajriba`, `${BIO_APPARATUS.length} ta jihoz katalogi`, "DNK/RNK shakllari: A, B, Z", "Punnet katakchasi va χ² testi"],
    links: [
      ["/lab/biologiya", "Laboratoriya"],
      ["/lab/biologiya#nucleic", "DNK va RNK"],
    ],
  },
  {
    href: "/lab/fizika",
    tag: "ATLAS PHYS",
    title: "Fizika laboratoriyasi",
    tone: { bg: "#ecf0fb", ink: "#2453c9", line: "#cfd9f3" },
    lead: "Mexanika, elektr, optika, to‘lqinlar va gazlar: natijalar e’lon qilingan matematik modeldan hisoblanadi, grafiklar bilan.",
    facts: () => [`${PHYS_EXPERIMENTS.length} ta tajriba`, "Runge–Kutta (RK4) integratori", "RC zanjir, linzalar, to‘lqinlar", "Parametrlarni o‘zgartirish va grafik"],
    links: [["/lab/fizika", "Laboratoriya"]],
  },
] as const;

export function LabsSection() {
  return (
    <section id="laboratoriya" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6">
      <Reveal>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-end">
          <div>
            <p className="eyebrow mb-3">Virtual fan</p>
            <h2 className="display text-4xl sm:text-5xl">
              Uchta laboratoriya — <em>har biri o‘z muhiti</em> bilan
            </h2>
          </div>
          <p className="max-w-xl text-ink-2 md:justify-self-end">
            Kimyo, biologiya va fizika uchun alohida jihozlangan xonalar. Har bir natijada uning ishonchlilik darajasi yozilgan: ma’lumotga asoslangan, qoidaga asoslangan yoki faqat vizual.
            Laboratoriyalarga kirish administrator ruxsati bilan.
          </p>
        </div>
      </Reveal>
      <LabCards className="mt-10" />
    </section>
  );
}

/** The three lab cards, shared by the homepage and /lab. */
export function LabCards({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <div className="grid gap-5 lg:grid-cols-3">
        {LABS.map((l, i) => (
          <Reveal key={l.href} delay={i * 80}>
            <article className="lift flex h-full flex-col overflow-hidden rounded-2xl border bg-card" style={{ borderColor: l.tone.line }}>
              <div className="relative h-36 overflow-hidden" style={{ background: l.tone.bg }}>
                <LabGlyph kind={l.tag} color={l.tone.ink} />
                <span className="absolute left-4 top-4 rounded-full bg-white/80 px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider" style={{ color: l.tone.ink }}>
                  {l.tag}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h3 className="text-xl font-semibold">{l.title}</h3>
                <p className="mt-2 text-sm text-ink-2">{l.lead}</p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {l.facts().map((f) => (
                    <li key={f} className="flex gap-2">
                      <span style={{ color: l.tone.ink }}>●</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  {l.links.map(([href, t], k) => (
                    <Link key={href} href={href} className={k === 0 ? "btn btn-primary btn-sm" : "btn btn-sm"}>
                      {t} →
                    </Link>
                  ))}
                </div>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </div>
  );
}

/** Simple line drawings that identify each lab (flask, helix, wave). */
function LabGlyph({ kind, color }: { kind: string; color: string }) {
  return (
    <svg viewBox="0 0 320 144" className="absolute inset-0 h-full w-full" aria-hidden>
      <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" opacity="0.85">
        {kind === "ATLAS CHEM" && (
          <>
            <path d="M200 30 h24 M206 30 v28 l-26 52 a8 8 0 0 0 7 12 h50 a8 8 0 0 0 7 -12 l-26 -52 v-28" />
            <path d="M188 96 h48" opacity="0.6" />
            <circle cx="205" cy="104" r="3" />
            <circle cx="218" cy="98" r="2" />
            <circle cx="226" cy="108" r="2.5" />
            <path d="M262 50 l14 -8 l14 8 v16 l-14 8 l-14 -8 z M276 74 v14" opacity="0.6" />
          </>
        )}
        {kind === "ATLAS BIO" && (
          <>
            <path d="M190 30 C215 60, 245 60, 270 30 M190 114 C215 84, 245 84, 270 114 M190 30 C215 60, 245 84, 270 114 M190 114 C215 84, 245 60, 270 30" />
            {[44, 58, 72, 86, 100].map((y) => (
              <path key={y} d={`M${210 + Math.abs(72 - y) * 0.6} ${y} H${250 - Math.abs(72 - y) * 0.6}`} opacity="0.6" />
            ))}
          </>
        )}
        {kind === "ATLAS PHYS" && (
          <>
            <path d="M170 72 C185 32, 200 32, 215 72 S245 112, 260 72 S290 32, 305 72" />
            <path d="M170 72 H305" opacity="0.4" />
            <path d="M232 20 v40" />
            <circle cx="232" cy="66" r="7" />
            <path d="M226 20 h12" />
          </>
        )}
      </g>
    </svg>
  );
}

/* ---------- Molecular Studio ---------- */

const STUDIO_EXAMPLES = ["Kofein", "Aspirin", "Glyukoza", "Xolesterin", "ATP", "Gemoglobin", "DNK"];

export function StudioSection() {
  return (
    <section className="border-y border-hair bg-ink text-paper">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <Reveal>
          <p className="eyebrow mb-3 text-accent">Molecular Studio</p>
          <h2 className="display text-4xl sm:text-5xl">Istalgan moddani toping — haqiqiy 3D tuzilmasini ko‘ring</h2>
          <p className="mt-5 max-w-xl text-paper/80">
            Nom, formula, SMILES, InChI, CAS yoki PubChem CID bo‘yicha qidiring. Tuzilma PubChem yoki RCSB Protein Data Bank’dan olinadi, formula, zaryad, valentlik va bog‘ uzunliklari tekshiriladi,
            manbasi ochiq ko‘rsatiladi. Topilmagan modda hech qachon «taxmin qilib» chizilmaydi.
          </p>
          <ul className="mt-6 grid max-w-lg grid-cols-2 gap-2 text-sm text-paper/85">
            <li>● Shar-tayoqcha, fazoviy, sim ko‘rinishlar</li>
            <li>● Molekulyar sirtlar va oqsil cartoon</li>
            <li>● Atom va bog‘ ma’lumoti</li>
            <li>● {PRESETS.length} ta namunali konstruktor</li>
          </ul>
        </Reveal>
        <Reveal delay={100}>
          <form action="/lab/molekula" method="get" className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-sm" role="search">
            <label htmlFor="home-mol-q" className="text-sm font-semibold text-paper">
              Modda nomi yoki identifikatori
            </label>
            <div className="mt-2 flex gap-2">
              <input id="home-mol-q" name="q" className="field min-w-0 flex-1 !py-2.5 text-ink" placeholder="masalan: kofein, C2H6O, 50-78-2" maxLength={200} autoComplete="off" />
              <button className="btn btn-primary">Qidirish</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {STUDIO_EXAMPLES.map((x) => (
                <Link key={x} href={`/lab/molekula?q=${encodeURIComponent(x)}`} className="rounded-full border border-white/20 px-2.5 py-0.5 text-xs text-paper/90 hover:bg-white/10">
                  {x}
                </Link>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-paper/60">Manbalar: PubChem (NCBI, NIH) va RCSB PDB. Laboratoriyaga kirish uchun hisob va ruxsat kerak.</p>
          </form>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- learning tools ---------- */

const TOOLS: {
  href: string;
  title: string;
  text: string;
  span?: string;
  tone?: string;
}[] = [
  {
    href: "/challenge",
    title: "Kunlik challenge",
    text: "Har kuni yangi savollar to‘plami, streak va XP; har 7-kunda bonus.",
    span: "md:col-span-2",
    tone: "bg-accent-soft",
  },
  {
    href: "/battle",
    title: "Battle",
    text: "Do‘stingizga taklif yuboring va bir xil savollarda bellashing.",
  },
  {
    href: "/reyting",
    title: "Reyting",
    text: "Fanlar bo‘yicha reyting jadvali.",
  },
  {
    href: "/kartalar",
    title: "Kartochkalar",
    text: "Takrorlash oraliqlari SM-2 algoritmi bilan hisoblanadi; oflayn rejim ham bor.",
    span: "md:row-span-2",
  },
  {
    href: "/videolar",
    title: "Video darslar",
    text: "Mavzular bo‘yicha video materiallar.",
  },
  {
    href: "/xonalar",
    title: "O‘quv xonalari",
    text: "Guruh bo‘lib birga tayyorlanish uchun xonalar.",
    span: "md:col-span-2",
  },
  {
    href: "/dostlar",
    title: "Do‘stlar",
    text: "Do‘st qo‘shing, natijalarni solishtiring va battle’ga chaqiring.",
    span: "md:col-span-3",
  },
];

export function ToolsSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <Reveal>
        <p className="eyebrow mb-3">O‘quv vositalari</p>
        <h2 className="display max-w-3xl text-4xl sm:text-5xl">Imtihondan tashqari: takrorlash, bellashuv va birga o‘qish</h2>
      </Reveal>
      <div className="mt-10 grid auto-rows-[minmax(120px,auto)] gap-4 md:grid-cols-4">
        {TOOLS.map((t, i) => (
          <Reveal key={t.href} delay={i * 40} className={t.span}>
            <Link href={t.href} className={`lift group flex h-full flex-col justify-between rounded-2xl border border-hair p-5 ${t.tone ?? "bg-card"}`}>
              <span className="font-mono text-[11px] text-muted">{String(i + 1).padStart(2, "0")}</span>
              <span>
                <span className="block text-lg font-semibold group-hover:text-accent">{t.title} →</span>
                <span className="mt-1 block text-sm text-ink-2">{t.text}</span>
              </span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
