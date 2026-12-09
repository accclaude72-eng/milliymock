"use client";

import { useState } from "react";
import { cx } from "@/lib/format-utils";

export interface ReviewOut {
  id: string;
  groupName: string;
  studentId: string;
  title: string;
  sheets: string[];
  items: { q: string; ok: boolean; correct: string | null; note: string | null; image: string | null }[];
  correct: number;
  wrong: number;
  createdAt: string;
}

/** A checked answer sheet: photos, then each question marked right/wrong with the correct answer and solution photo. */
export function ReviewCard({ r, subtitle, onDelete }: { r: ReviewOut; subtitle?: string; onDelete?: () => void }) {
  const [open, setOpen] = useState(false);
  const total = r.items.length;
  return (
    <article className="rounded-2xl border border-hair bg-card">
      <button className="flex w-full items-center justify-between gap-3 p-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="min-w-0">
          <b className="block">{r.title}</b>
          <span className="text-xs text-muted">
            {subtitle ?? r.groupName} · {new Date(r.createdAt).toLocaleDateString("uz-UZ")}
          </span>
        </span>
        <span className="flex shrink-0 gap-1">
          <span className="chip chip-ok">✓ {r.correct}</span>
          {r.wrong > 0 && <span className="chip chip-warn">✗ {r.wrong}</span>}
          <span className="chip">{total ? Math.round((r.correct / total) * 100) : 0}%</span>
        </span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-hair p-4">
          {r.sheets.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {r.sheets.map((u, i) => (
                <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed private storage URL */}
                  <img src={u} alt={`Javob varag‘i ${i + 1}`} className="h-48 rounded-xl border border-hair object-cover" />
                </a>
              ))}
            </div>
          )}
          <ol className="grid gap-2 sm:grid-cols-2">
            {r.items.map((it) => (
              <li key={it.q} className={cx("rounded-xl border p-3 text-sm", it.ok ? "border-ok/40 bg-ok-soft/40" : "border-accent/40 bg-accent-soft/40")}>
                <p className="font-semibold">
                  {it.ok ? "✓" : "✗"} {it.q}-savol {it.ok ? "— to‘g‘ri" : "— xato"}
                </p>
                {!it.ok && it.correct && <p className="mt-1">To‘g‘ri javob: <b>{it.correct}</b></p>}
                {it.note && <p className="mt-1 text-ink-2">{it.note}</p>}
                {it.image && (
                  <a href={it.image} target="_blank" rel="noopener noreferrer" className="mt-2 block">
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed private storage URL */}
                    <img src={it.image} alt={`${it.q}-savol yechimi`} className="max-h-64 rounded-lg border border-hair" />
                  </a>
                )}
              </li>
            ))}
          </ol>
          {onDelete && (
            <button className="btn-ghost btn-sm" onClick={onDelete}>
              O‘chirish
            </button>
          )}
        </div>
      )}
    </article>
  );
}
