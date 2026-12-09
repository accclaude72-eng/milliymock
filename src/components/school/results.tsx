"use client";

import { useState } from "react";
import { cx } from "@/lib/format-utils";
import { summarizeResults, weekLabel, weeklySeries, type APlusPath, type WeeklyResult } from "@/lib/school";

const tone = (p: number) => (p >= 85 ? "text-ok" : p >= 60 ? "text-warn" : "text-accent");
const bar = (p: number) => (p >= 85 ? "bg-ok" : p >= 60 ? "bg-warn" : "bg-accent");

/** Four headline tiles: average, last week, change, number of tests. */
export function ResultStats({ results }: { results: WeeklyResult[] }) {
  const s = summarizeResults(results);
  const tiles: [string, string, string?][] = [
    ["O‘rtacha", s.average === null ? "—" : `${s.average}%`],
    ["Oxirgi hafta", s.last === null ? "—" : `${s.last}%`],
    ["O‘zgarish", s.change === null ? "—" : `${s.change > 0 ? "▲ +" : s.change < 0 ? "▼ " : ""}${s.change}%`, s.trend === "up" ? "text-ok" : s.trend === "down" ? "text-accent" : undefined],
    ["Testlar", String(s.tests)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map(([k, v, c]) => (
        <div key={k} className="rounded-2xl border border-hair bg-card p-4">
          <dt className="text-xs text-muted">{k}</dt>
          <dd className={cx("mt-1 font-mono text-2xl font-semibold", c)}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Weekly average line (SVG, no chart library). */
export function WeeklyChart({ results }: { results: WeeklyResult[] }) {
  const s = weeklySeries(results).slice(-12);
  if (s.length < 2) return null;
  const W = 640, H = 200, P = 28;
  const x = (i: number) => P + (i * (W - 2 * P)) / (s.length - 1);
  const y = (p: number) => H - P - (p / 100) * (H - 2 * P);
  const line = s.map((w, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(w.percent).toFixed(1)}`).join(" ");
  return (
    <figure className="rounded-2xl border border-hair bg-card p-4">
      <figcaption className="text-sm font-semibold">Haftalik o‘rtacha natija</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label={`So‘nggi ${s.length} hafta: ${s.map((w) => `${w.label} ${w.percent}%`).join(", ")}`}>
        {[0, 50, 85, 100].map((g) => (
          <g key={g}>
            <line x1={P} x2={W - P} y1={y(g)} y2={y(g)} className={g === 85 ? "stroke-ok" : "stroke-hair"} strokeDasharray={g === 85 ? "4 4" : undefined} />
            <text x={4} y={y(g) + 4} className="fill-muted text-[10px]">
              {g}
            </text>
          </g>
        ))}
        <path d={`${line} L${x(s.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} className="fill-accent/10" />
        <path d={line} fill="none" className="stroke-accent" strokeWidth={2.5} strokeLinejoin="round" />
        {s.map((w, i) => (
          <circle key={w.weekStart} cx={x(i)} cy={y(w.percent)} r={4} className="fill-card stroke-accent" strokeWidth={2} />
        ))}
      </svg>
      <p className="mt-1 text-xs text-muted">Yashil chiziq — A daraja (85%).</p>
    </figure>
  );
}

/** Results grouped by week, newest first. */
export function ResultList({ results, empty }: { results: WeeklyResult[]; empty?: string }) {
  const [all, setAll] = useState(false);
  if (!results.length) return <p className="rounded-2xl border border-dashed border-hair p-6 text-center text-sm text-muted">{empty ?? "Hali haftalik natija yo‘q."}</p>;
  const weeks = [...new Set(results.map((r) => r.weekStart))].sort().reverse();
  const shown = all ? weeks : weeks.slice(0, 6);
  return (
    <div className="space-y-4">
      {shown.map((w) => (
        <section key={w}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{weekLabel(w)}</h3>
          <ul className="mt-2 space-y-2">
            {results
              .filter((r) => r.weekStart === w)
              .map((r) => (
                <li key={r.id} className="rounded-xl border border-hair bg-card p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{r.title}</p>
                      <p className="text-xs text-muted">{r.groupName}</p>
                    </div>
                    <p className={cx("shrink-0 text-right font-mono text-lg font-semibold", tone(r.percent))}>
                      {r.score}/{r.maxScore}
                      <span className="block text-xs font-normal">{r.percent}%</span>
                    </p>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-2">
                    <div className={cx("h-full rounded-full", bar(r.percent))} style={{ width: `${Math.min(100, r.percent)}%` }} />
                  </div>
                  {r.note && <p className="mt-2 text-sm text-ink-2">💬 {r.note}</p>}
                </li>
              ))}
          </ul>
        </section>
      ))}
      {weeks.length > shown.length && (
        <button className="btn-ghost btn-sm" onClick={() => setAll(true)}>
          Barcha haftalar ({weeks.length})
        </button>
      )}
    </div>
  );
}

/** The road to the A+ certificate. */
export function APlusRoad({ path, compact = false }: { path: APlusPath; compact?: boolean }) {
  const pctDone = Math.round(path.progress * 100);
  return (
    <div className={cx("overflow-hidden rounded-3xl border", path.earned ? "border-ok bg-ok-soft" : "border-hair bg-card")}>
      <div className="flex items-center gap-4 p-5">
        <div
          className="grid size-20 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(var(--color-accent) ${pctDone * 3.6}deg, var(--color-paper-2) 0)` }}
          role="img"
          aria-label={`A+ yo‘li: ${pctDone}%`}
        >
          <div className="grid size-16 place-items-center rounded-full bg-card">
            <span className="display text-2xl">{path.earned ? "A+" : `${pctDone}%`}</span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="eyebrow">A+ sertifikat yo‘li</p>
          <p className="mt-1 text-sm text-ink-2">{path.nextHint}</p>
        </div>
      </div>
      {!compact && (
        <ol className="space-y-0 border-t border-hair">
          {path.steps.map((s, i) => (
            <li key={s.id} className="flex gap-3 border-b border-hair p-4 last:border-b-0">
              <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold", s.done ? "bg-ok text-paper" : "bg-paper-2 text-ink-2")}>{s.done ? "✓" : i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.title}</p>
                <p className="text-xs text-muted">{s.detail}</p>
                {!s.done && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(s.progress * 100)}%` }} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
