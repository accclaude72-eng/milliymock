"use client";

import Link from "next/link";
import { Suspense } from "react";
import { CabinetNav } from "@/components/cabinet-nav";
import { RequireCandidate } from "@/components/guards";
import { APlusRoad } from "@/components/school/results";
import { useStudentHome } from "@/components/school/student-data";
import { Alert, PageLoader } from "@/components/ui";
import { A_PLUS } from "@/lib/school";
import { cx } from "@/lib/format-utils";

export default function Page() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RequireCandidate>{() => <Road />}</RequireCandidate>
    </Suspense>
  );
}

const TOOLS: [string, string, string, string][] = [
  ["/kabinet/xatolar", "✎", "Xatolar daftari", "Har bir xatoni qayta ishlang — eng tez ball qo‘shadigan usul."],
  ["/kabinet/mashq", "◎", "Mavzu bo‘yicha mashq", "Zaif mavzularni alohida mashq qiling."],
  ["/kartalar", "❏", "Kartochkalar", "Formulalar va atamalarni har kuni 10 daqiqa takrorlang."],
  ["/kabinet/reja", "▦", "O‘quv reja", "Imtihon sanasigacha haftalik reja."],
  ["/imtihonlar", "▶", "To‘liq mock", "Haqiqiy vaqt bilan to‘liq variant ishlang."],
  ["/lab", "⚗", "Virtual laboratoriya", "Tajribalarni 3D da ko‘rib, mavzuni mustahkamlang."],
];

function Road() {
  const { data, err } = useStudentHome();
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <CabinetNav />
      <p className="eyebrow">A+ sertifikat</p>
      <h1 className="display mt-1 text-4xl">A+ gacha yo‘l xaritangiz</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-2">
        E’lon qilingan to‘liq mock imtihonda {A_PLUS}% va undan yuqori natija “A+ · Namunali” darajali sertifikat beradi. Sertifikat QR-kod bilan tekshiriladi. Quyidagi bosqichlar sizni shu natijaga olib boradi.
      </p>
      {err && <Alert tone="error">{err}</Alert>}
      {!data && !err && <PageLoader />}
      {data && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <APlusRoad path={data.aPlus} />
          <div className="space-y-6">
            <section>
              <h2 className="font-semibold">Fanlar bo‘yicha</h2>
              {data.aPlus.subjects.length === 0 ? (
                <p className="mt-2 rounded-2xl border border-dashed border-hair p-5 text-sm text-muted">Hali e’lon qilingan to‘liq mock natijasi yo‘q.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {data.aPlus.subjects.map((s) => (
                    <li key={s.subjectCode} className="rounded-2xl border border-hair bg-card p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium">{s.best.title}</p>
                          <p className="text-xs text-muted">
                            {s.mocks} ta mock · oxirgisi {s.last.percent}%
                          </p>
                        </div>
                        <span className={cx("chip", s.stage === "A+" ? "chip-ok" : s.stage === "A" ? "chip-info" : "chip-warn")}>{s.stage}</span>
                      </div>
                      <div className="relative mt-3 h-2 rounded-full bg-paper-2">
                        <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${Math.min(100, s.best.percent)}%` }} />
                        <div className="absolute inset-y-[-3px] w-0.5 bg-ok" style={{ left: `${A_PLUS}%` }} title="A+ chegarasi" />
                      </div>
                      <p className="mt-2 text-xs text-ink-2">{s.pointsToAPlus === 0 ? "A+ darajasiga yetdingiz! 🎉" : `Eng yaxshi natija ${s.best.percent}% — A+ uchun yana ${s.pointsToAPlus} ball kerak.`}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h2 className="font-semibold">Ballni oshirish vositalari</h2>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {TOOLS.map(([href, icon, t, d]) => (
                  <li key={href}>
                    <Link href={href} className="flex h-full gap-3 rounded-2xl border border-hair bg-card p-3 transition hover:border-accent">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-paper-2" aria-hidden>
                        {icon}
                      </span>
                      <span>
                        <b className="block text-sm">{t}</b>
                        <span className="text-xs text-muted">{d}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
