"use client";

import type { Chart } from "@/lib/lab/bio/experiments";

const W = 360;
const H = 210;
const PAD = { l: 44, r: 10, t: 10, b: 34 };

function niceTicks(min: number, max: number, n = 5) {
  const span = max - min || 1;
  const step0 = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => span / s <= n) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}
const label = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 1 ? 2 : 1)).replace(".", ",");

/** Small SVG line chart with axes, legend, optional marker and playhead. */
export function LineChart({ chart, playhead }: { chart: Chart; playhead?: number }) {
  const pts = chart.series.flatMap((s) => s.points);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMin = Math.min(0, ...ys);
  const yMax = chart.yMax ?? Math.max(1e-9, ...ys, chart.marker?.[1] ?? 0) * 1.08;
  const sx = (x: number) => PAD.l + ((x - xMin) / (xMax - xMin || 1)) * (W - PAD.l - PAD.r);
  const sy = (y: number) => H - PAD.b - ((y - yMin) / (yMax - yMin || 1)) * (H - PAD.t - PAD.b);
  const xt = niceTicks(xMin, xMax);
  const yt = niceTicks(yMin, yMax);
  return (
    <figure className="rounded-lg border border-hair bg-card p-2">
      <figcaption className="mb-1 text-xs font-semibold">{chart.title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={chart.title}>
        {yt.map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} stroke="var(--color-hair)" strokeWidth={1} />
            <text x={PAD.l - 4} y={sy(v) + 3} fontSize={9} textAnchor="end" fill="var(--color-muted)">
              {label(v)}
            </text>
          </g>
        ))}
        {xt.map((v) => (
          <text key={`x${v}`} x={sx(v)} y={H - PAD.b + 12} fontSize={9} textAnchor="middle" fill="var(--color-muted)">
            {label(v)}
          </text>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="var(--color-muted)" />
        <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-muted)" />
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 4} fontSize={9.5} textAnchor="middle" fill="var(--color-ink-2)">
          {chart.x}
        </text>
        <text x={10} y={(PAD.t + H - PAD.b) / 2} fontSize={9.5} textAnchor="middle" fill="var(--color-ink-2)" transform={`rotate(-90 10 ${(PAD.t + H - PAD.b) / 2})`}>
          {chart.y}
        </text>
        {chart.series.map((s) => (
          <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} points={s.points.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} />
        ))}
        {playhead !== undefined && chart.time && <line x1={sx(xMin + (xMax - xMin) * playhead)} x2={sx(xMin + (xMax - xMin) * playhead)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-accent)" strokeWidth={1.5} />}
        {chart.marker && <circle cx={sx(chart.marker[0])} cy={sy(chart.marker[1])} r={4.5} fill="var(--color-accent)" stroke="white" strokeWidth={1.5} />}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-ink-2">
        {chart.series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-3" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
        {chart.marker && <span className="inline-flex items-center gap-1">● hozirgi parametrlar</span>}
      </div>
    </figure>
  );
}
