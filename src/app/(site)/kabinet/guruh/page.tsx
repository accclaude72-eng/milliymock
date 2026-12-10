"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { CabinetNav } from "@/components/cabinet-nav";
import { RequireCandidate } from "@/components/guards";
import { APlusRoad, ResultList, ResultStats, WeeklyChart } from "@/components/school/results";
import { InboxList, MotivationCard, TestCountdown } from "@/components/school/live";
import { ReviewCard } from "@/components/school/review-view";
import { fmtSize, openLesson, useStudentHome, type Lesson } from "@/components/school/student-data";
import { Alert, EmptyState, PageLoader } from "@/components/ui";
import { cx } from "@/lib/format-utils";

export default function Page() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RequireCandidate>{() => <Group />}</RequireCandidate>
    </Suspense>
  );
}

const KIND: Record<Lesson["kind"], [string, string]> = { test: ["🧾", "Test va yechim"], video: ["🎬", "Video"], file: ["📄", "Fayl"], link: ["🔗", "Havola"], text: ["📝", "Matn"] };

function Group() {
  const { data, err } = useStudentHome();
  const [tab, setTab] = useState<"results" | "lessons" | "reviews">("results");
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <CabinetNav />
      <p className="eyebrow">Guruhim</p>
      <h1 className="display mt-1 text-4xl">Haftalik natijalar va darslar</h1>
      {err && <Alert tone="error">{err}</Alert>}
      {!data && !err && <PageLoader />}
      {data && (
        <div className="mt-6 space-y-6">
          {data.groups.length === 0 ? (
            <EmptyState title="Siz hali guruhga biriktirilmagansiz">O‘qituvchingiz yoki administrator sizni guruhga qo‘shgach, haftalik natijalar va qo‘shimcha darslar shu yerda chiqadi. ID raqamingiz: {data.me.candidateId}</EmptyState>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.groups.map((g) => (
                <span key={g.id} className="chip chip-info">
                  {g.name}
                  {g.teacher ? ` · ${g.teacher}` : ""}
                </span>
              ))}
            </div>
          )}

          <TestCountdown tests={data.tests ?? []} />
          <MotivationCard />
          <InboxList items={data.inbox ?? []} />

          <Link href="/kabinet/a-plus" className="block transition hover:-translate-y-0.5">
            <APlusRoad path={data.aPlus} compact />
          </Link>

          <div role="tablist" aria-label="Bo‘lim" className="grid grid-cols-3 gap-1 rounded-2xl bg-paper-2 p-1 sm:inline-grid sm:w-auto">
            {(
              [
                ["results", `Natijalar (${data.results.length})`],
                ["lessons", `Darslar (${data.lessons.length})`],
                ["reviews", `Xatolarim (${data.reviews.length})`],
              ] as const
            ).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx("rounded-xl px-4 py-2 text-sm font-medium", tab === id ? "bg-card shadow-sm" : "text-ink-2")}>
                {label}
              </button>
            ))}
          </div>

          {tab === "results" ? (
            <div className="space-y-4">
              <ResultStats results={data.results} />
              <WeeklyChart results={data.results} />
              <ResultList results={data.results} />
            </div>
          ) : tab === "lessons" ? (
            <Lessons lessons={data.lessons} />
          ) : data.reviews.length ? (
            <div className="space-y-2">
              {data.reviews.map((r) => (
                <ReviewCard key={r.id} r={r} />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-hair p-6 text-center text-sm text-muted">O‘qituvchi javob varag‘ingizni tekshirgach, qaysi savolda xato qilganingiz va to‘g‘ri yechim shu yerda chiqadi.</p>
          )}
        </div>
      )}
    </div>
  );
}

function Lessons({ lessons }: { lessons: Lesson[] }) {
  if (!lessons.length) return <p className="rounded-2xl border border-dashed border-hair p-6 text-center text-sm text-muted">O‘qituvchingiz hali qo‘shimcha dars yuklamagan.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {lessons.map((l) => (
        <li key={l.id} className="flex flex-col rounded-2xl border border-hair bg-card p-4">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-paper-2 text-xl" aria-hidden>
              {KIND[l.kind][0]}
            </span>
            <div className="min-w-0">
              <p className="font-medium">{l.title}</p>
              <p className="text-xs text-muted">
                {KIND[l.kind][1]} · {l.groupName} · {new Date(l.createdAt).toLocaleDateString("uz-UZ")}
                {l.size ? ` · ${fmtSize(l.size)}` : ""}
              </p>
            </div>
          </div>
          {l.body && <p className="mt-3 whitespace-pre-line text-sm text-ink-2">{l.body}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {(l.hasFile || l.url) && (
              <button className="btn btn-sm" onClick={() => openLesson(l)}>
                {l.kind === "test" ? "Testni ochish" : l.kind === "video" ? "Videoni ochish" : l.hasFile ? "Faylni ochish" : "Havolani ochish"}
              </button>
            )}
            {l.hasSolution && (
              <button className="btn-ghost btn-sm" onClick={() => openLesson(l, "solution")}>
                To‘liq yechimlar
              </button>
            )}
          </div>
          {l.solutionText && (
            <details className="mt-3 rounded-xl bg-paper-2 p-3 text-sm">
              <summary className="cursor-pointer font-medium">Yechimlarni ko‘rish</summary>
              <p className="mt-2 whitespace-pre-line text-ink-2">{l.solutionText}</p>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
