"use client";

/*
 * Virtual microscope eyepiece view (2D canvas). Specimens are deterministic synthetic illustrations
 * at real sizes; blur follows defocus × NA beyond the depth of field and the Abbe resolution limit.
 */

import { useEffect, useRef, useState } from "react";
import { blurRadius, depthOfField, fieldOfView, OBJECTIVES, resolution, SAMPLES, SAMPLE_BY_ID, shapesInView, EYEPIECE, type Sample, type Shape } from "@/lib/lab/bio/microscope";
import { cx as cls } from "@/lib/format-utils";

const fmt = (x: number, d = 1) => x.toFixed(d).replace(".", ",");

export default function MicroscopeView({ dark }: { dark: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [sampleId, setSampleId] = useState("onion");
  const [placing, setPlacing] = useState(false);
  const [objIdx, setObjIdx] = useState(0);
  const [focus, setFocus] = useState(35); // stage height offset, µm (0 = in focus)
  const [light, setLight] = useState(0.7);
  const [oil, setOil] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState(420);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const sample = SAMPLE_BY_ID[sampleId];
  const obj = OBJECTIVES[objIdx];
  const fov = fieldOfView(obj);
  const noOil = obj.immersion && !oil;
  const blurUm = blurRadius(obj, focus) + (noOil ? 2.5 : 0);
  const res = resolution(obj);
  const scale = size / fov;
  const blurPx = Math.min(30, blurUm * scale + Math.max(0, res * scale * 0.5 - 0.5));
  const inFocus = blurRadius(obj, focus) < 0.5 * Math.max(res, fov / 400) && !noOil;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize(Math.max(240, Math.min(560, el.clientWidth - 8))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, size, sample, pos.x, pos.y, fov, blurPx, placing ? 0.05 : light, noOil);
  }, [size, sample, pos, fov, blurPx, light, placing, noOil]);

  const loadSample = (id: string) => {
    setPlacing(true);
    setSampleId(id);
    setPos({ x: 0, y: 0 });
    setFocus(30 + Math.round(Math.random() * 20));
    setTimeout(() => setPlacing(false), 700);
  };

  const move = (dx: number, dy: number) => setPos((p) => ({ x: p.x + dx * fov * 0.25, y: p.y + dy * fov * 0.25 }));

  return (
    <div className={cls("grid gap-4 p-3 lg:grid-cols-[minmax(0,1fr)_300px]", dark && "text-ink")}>
      <div ref={wrap} className="flex flex-col items-center">
        <div className="relative">
          <canvas
            ref={canvas}
            style={{ width: size, height: size, touchAction: "none" }}
            className="cursor-grab rounded-full bg-black shadow-xl active:cursor-grabbing"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY };
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const dx = e.clientX - drag.current.x;
              const dy = e.clientY - drag.current.y;
              drag.current = { x: e.clientX, y: e.clientY };
              setPos((p) => ({ x: p.x - dx / scale, y: p.y - dy / scale }));
            }}
            onPointerUp={() => (drag.current = null)}
            aria-label={`Mikroskop ko‘rinishi: ${sample.uz}, ${obj.mag * EYEPIECE}× kattalashtirish`}
            role="img"
          />
          <ScaleBar fov={fov} size={size} />
          {placing && <div className="absolute inset-0 grid place-items-center rounded-full text-sm text-white/80">Preparat joylanmoqda…</div>}
        </div>
        <p className="mt-2 max-w-md text-center text-[11px] text-muted">O‘quv illyustratsiyasi: namuna haqiqiy o‘lchamlarda sintetik chizilgan, bu mikrofotografiya emas. Sichqoncha bilan surib, preparatni siljiting.</p>
      </div>

      <div className="space-y-4 text-sm">
        <div>
          <p className="label">Preparat</p>
          <select className="field" value={sampleId} onChange={(e) => loadSample(e.target.value)} aria-label="Preparat tanlash">
            {SAMPLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.uz}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-ink-2">{sample.description}</p>
          <p className="mt-1 text-xs text-muted">
            {sample.stain}. {sample.sizes} Tavsiya: {sample.best}× obyektiv.
          </p>
        </div>
        <div>
          <p className="label">Obyektiv (okular {EYEPIECE}×)</p>
          <div className="grid grid-cols-4 gap-1">
            {OBJECTIVES.map((o, i) => (
              <button key={o.mag} className={cls("rounded-md border px-1 py-1.5 text-xs font-semibold", i === objIdx ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setObjIdx(i)} aria-pressed={i === objIdx}>
                {o.mag}×
              </button>
            ))}
          </div>
          {obj.immersion && (
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={oil} onChange={(e) => setOil(e.target.checked)} /> Immersion moyi tomizilgan
            </label>
          )}
          {noOil && <p className="mt-1 text-xs text-accent">100× obyektiv moysiz aniq tasvir bermaydi (NA &gt; 1 uchun moy kerak).</p>}
        </div>
        <div>
          <p className="label">Fokus</p>
          <div className="flex flex-wrap items-center gap-1">
            <button className="btn btn-sm" onClick={() => setFocus((f) => f - 10)} title="Makrovint">
              ⟲ −10
            </button>
            <button className="btn btn-sm" onClick={() => setFocus((f) => f - 1)} title="Mikrovint">
              −1
            </button>
            <button className="btn btn-sm" onClick={() => setFocus((f) => f + 1)} title="Mikrovint">
              +1
            </button>
            <button className="btn btn-sm" onClick={() => setFocus((f) => f + 10)} title="Makrovint">
              +10 ⟳
            </button>
          </div>
          <input type="range" min={-80} max={80} step={0.5} value={focus} onChange={(e) => setFocus(Number(e.target.value))} className="mt-2 w-full" aria-label="Fokus (makro)" />
          <p className={cls("text-xs", inFocus ? "text-ok" : "text-muted")}>{inFocus ? "✓ Tasvir aniq (fokusda)" : `Tasvir xira: fokusdan ${fmt(Math.abs(focus))} µm uzoqda`}</p>
        </div>
        <div>
          <p className="label">Yoritish</p>
          <input type="range" min={0} max={1} step={0.01} value={light} onChange={(e) => setLight(Number(e.target.value))} className="w-full" aria-label="Yoritish" />
        </div>
        <div>
          <p className="label">Preparat stolini surish</p>
          <div className="grid w-32 grid-cols-3 gap-1">
            <span />
            <button className="btn btn-sm" onClick={() => move(0, -1)} aria-label="Yuqoriga">
              ↑
            </button>
            <span />
            <button className="btn btn-sm" onClick={() => move(-1, 0)} aria-label="Chapga">
              ←
            </button>
            <button className="btn btn-sm" onClick={() => setPos({ x: 0, y: 0 })} aria-label="Markazga">
              ●
            </button>
            <button className="btn btn-sm" onClick={() => move(1, 0)} aria-label="O‘ngga">
              →
            </button>
            <span />
            <button className="btn btn-sm" onClick={() => move(0, 1)} aria-label="Pastga">
              ↓
            </button>
            <span />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-2 gap-y-1 rounded-lg bg-paper-2 p-3 text-xs">
          <dt className="text-muted">Umumiy kattalashtirish</dt>
          <dd className="font-semibold">{obj.mag * EYEPIECE}×</dd>
          <dt className="text-muted">Ko‘rish maydoni</dt>
          <dd>{fov >= 1000 ? `${fmt(fov / 1000, 2)} mm` : `${Math.round(fov)} µm`}</dd>
          <dt className="text-muted">Ajrata olish (Abbe)</dt>
          <dd>{fmt(res, 2)} µm</dd>
          <dt className="text-muted">Fokus chuqurligi</dt>
          <dd>≈ {fmt(depthOfField(obj), 1)} µm</dd>
          <dt className="text-muted">Sonli apertura</dt>
          <dd>{obj.na}</dd>
        </dl>
        <p className="text-[11px] text-muted">Ko‘rish maydoni = 18 mm / obyektiv; ajrata olish d = λ/(2·NA), λ = 0,55 µm.</p>
      </div>
    </div>
  );
}

function ScaleBar({ fov, size }: { fov: number; size: number }) {
  const target = fov / 5;
  const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  const px = (nice / fov) * size;
  return (
    <div className="pointer-events-none absolute right-[18%] bottom-[16%] text-center text-[10px] font-semibold text-white drop-shadow">
      <div style={{ width: px }} className="h-1 bg-white" />
      {nice >= 1000 ? `${nice / 1000} mm` : `${nice} µm`}
    </div>
  );
}

function draw(ctx: CanvasRenderingContext2D, size: number, sample: Sample, cxUm: number, cyUm: number, fov: number, blurPx: number, light: number, dim: boolean) {
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  const bright = 0.15 + light * 1.05;
  ctx.filter = `blur(${blurPx.toFixed(2)}px) brightness(${bright.toFixed(2)})${dim ? " contrast(0.6)" : ""}`;
  ctx.fillStyle = sample.background;
  ctx.fillRect(0, 0, size, size);
  const scale = size / fov;
  ctx.translate(size / 2, size / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cxUm, -cyUm);
  const radius = fov / 2 + 40;
  if (sample.haze && sample.tile[0] * scale < 8) {
    // objects are far too small to draw individually at this magnification: show an even tint
    ctx.fillStyle = sample.haze;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(cxUm - radius, cyUm - radius, radius * 2, radius * 2);
    ctx.restore();
    vignette(ctx, size);
    return;
  }
  const shapes = shapesInView(sample, cxUm, cyUm, radius);
  const lw = (px: number) => px / scale;
  const pal = sample.palette;
  for (const s of shapes) {
    if (Math.hypot(s.x - cxUm, s.y - cyUm) > radius + 200) continue;
    drawShape(ctx, s, pal, scale, lw);
  }
  ctx.restore();
  vignette(ctx, size);
}

function vignette(ctx: CanvasRenderingContext2D, size: number) {
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.32, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawShape(ctx: CanvasRenderingContext2D, s: Shape, pal: Record<string, string>, scale: number, lw: (px: number) => number) {
  // objects smaller than ~1.2 px are drawn as a faint haze (they cannot be resolved at this magnification)
  const tiny = (um: number) => um * scale < 1.2;
  ctx.save();
  switch (s.k) {
    case "wallcell": {
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = pal.fill;
      ctx.strokeStyle = pal.wall;
      ctx.lineWidth = Math.max(lw(1), 2);
      ctx.beginPath();
      ctx.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, Math.min(6, s.h / 4));
      ctx.fill();
      ctx.stroke();
      if (s.nucleus) {
        ctx.fillStyle = pal.nucleus;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(s.nucleus[0], s.nucleus[1], s.nucleus[2] * 1.15, s.nucleus[2], 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (s.dots) {
        ctx.fillStyle = pal.chloro;
        for (const [dx, dy] of s.dots) {
          ctx.beginPath();
          ctx.ellipse(dx, dy, 2.6, 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "squame": {
      ctx.translate(s.x, s.y);
      ctx.fillStyle = pal.fill;
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = Math.max(lw(1), 0.8);
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      s.pts.forEach((k, i) => {
        const a = (i / s.pts.length) * Math.PI * 2;
        const f = i === 0 ? ctx.moveTo.bind(ctx) : ctx.lineTo.bind(ctx);
        f(Math.cos(a) * s.r * k, Math.sin(a) * s.r * k);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.nucleus;
      ctx.beginPath();
      ctx.arc(s.nucleus[0], s.nucleus[1], s.nucleus[2], 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "rbc": {
      ctx.fillStyle = pal.rbc;
      if (tiny(s.r * 2)) ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (!tiny(s.r * 2)) {
        ctx.fillStyle = pal.rbcCenter;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "wbc": {
      ctx.fillStyle = pal.wbc;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.nucleus;
      for (let i = 0; i < s.lobes; i++) {
        const a = (i / s.lobes) * Math.PI * 1.4;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * s.r * 0.35, s.y + Math.sin(a) * s.r * 0.35, s.r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "platelet": {
      ctx.fillStyle = pal.platelet;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "paramecium": {
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = pal.body;
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = Math.max(lw(1), 1.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!tiny(4)) {
        ctx.lineWidth = Math.max(lw(0.6), 0.5);
        for (let i = 0; i < 70; i++) {
          const a = (i / 70) * Math.PI * 2;
          const x = (Math.cos(a) * s.w) / 2;
          const y = (Math.sin(a) * s.h) / 2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x * 1.06, y * 1.12);
          ctx.stroke();
        }
      }
      ctx.fillStyle = "#9aa58f";
      ctx.beginPath();
      ctx.ellipse(-s.w * 0.05, 0, s.w * 0.1, s.h * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8f0f8";
      for (const x of [-0.3, 0.3]) {
        ctx.beginPath();
        ctx.arc(x * s.w, 0, s.h * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "alga": {
      ctx.fillStyle = pal.alga;
      if (tiny(s.r * 2)) ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "rod":
    case "coccus": {
      ctx.fillStyle = s.gram === "+" ? pal.pos : pal.neg;
      const sz = s.k === "rod" ? s.w : s.r * 2;
      if (tiny(sz)) ctx.globalAlpha = 0.25;
      ctx.beginPath();
      if (s.k === "rod") {
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, s.h / 2);
      } else ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "pollen": {
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = pal.body;
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = Math.max(lw(1), 0.8);
      ctx.beginPath();
      for (let i = 0; i < s.spikes * 2; i++) {
        const a = (i / (s.spikes * 2)) * Math.PI * 2;
        const r = i % 2 ? s.r * 0.78 : s.r;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.arc(-s.r * 0.2, -s.r * 0.2, s.r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}
