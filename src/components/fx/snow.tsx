"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/format-utils";

/*
 * Interactive snow. Flakes fall over the page (they never block clicks), drift away from the mouse or
 * finger, settle on top of buttons and cards, and fall off again when touched — then new snow builds
 * up. A tap anywhere throws a small puff of snow. Clear in light and dark mode. Off for visitors who
 * prefer reduced motion (until they switch it on) and paused while the tab is hidden.
 */

const KEY = "mm-snow";
/** Elements snow settles on. */
const CAPS = ".btn, .chip, .snowcap, [data-snowcap]";

interface Flake {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  sway: number;
  /** Puff flakes fade out instead of looping. */
  life?: number;
}
interface Cap {
  el: Element;
  /** Settled flakes: x offset from the element's left edge, height above its top edge, radius. */
  dots: { dx: number; h: number; r: number }[];
  cols: Map<number, number>;
  shake: number;
}

export function snowEnabled(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "on") return true;
    if (v === "off") return false;
  } catch {}
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function setSnow(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
  window.dispatchEvent(new CustomEvent("mm-snow", { detail: on }));
}

export function SnowLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the visitor's saved choice
    setOn(snowEnabled());
    const f = (e: Event) => setOn((e as CustomEvent<boolean>).detail);
    window.addEventListener("mm-snow", f);
    return () => window.removeEventListener("mm-snow", f);
  }, []);

  useEffect(() => {
    if (!on) return;
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let w = 0,
      h = 0,
      dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const want = () => Math.round(Math.min(190, Math.max(60, (w * h) / 7500)));
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const make = (top = false): Flake => {
      const r = rnd(1.6, 4.2);
      return { x: rnd(0, w), y: top ? rnd(-40, -4) : rnd(-h, h), r, vx: 0, vy: 0.35 + r * 0.28, phase: rnd(0, Math.PI * 2), sway: rnd(0.2, 0.7) };
    };
    let flakes: Flake[] = Array.from({ length: want() }, () => make());
    const puff: Flake[] = [];
    const caps = new Map<Element, Cap>();
    const pointer = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };

    const onMove = (x: number, y: number) => {
      const now = performance.now();
      const dt = Math.max(16, now - pointer.t);
      pointer.vx = ((x - pointer.x) / dt) * 16;
      pointer.vy = ((y - pointer.y) / dt) * 16;
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
    };
    const pm = (e: PointerEvent) => onMove(e.clientX, e.clientY);
    const pd = (e: PointerEvent) => {
      onMove(e.clientX, e.clientY);
      // A tap throws a small puff of snow.
      for (let i = 0; i < 14; i++) {
        const a = rnd(0, Math.PI * 2),
          s = rnd(1.2, 4.2);
        puff.push({ x: e.clientX, y: e.clientY, r: rnd(1, 2.8), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, phase: 0, sway: 0, life: 1 });
      }
    };
    const pl = () => {
      pointer.x = pointer.y = -999;
    };
    window.addEventListener("pointermove", pm, { passive: true });
    window.addEventListener("pointerdown", pd, { passive: true });
    window.addEventListener("pointerleave", pl);
    window.addEventListener("resize", resize);

    // Which elements are on screen to settle on (refreshed now and then, not every frame).
    let targets: Element[] = [];
    const scan = () => {
      targets = [...document.querySelectorAll(CAPS)].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 24 && r.bottom > 0 && r.top < h && r.top > 8;
      });
      for (const el of caps.keys()) if (!el.isConnected) caps.delete(el);
    };
    scan();
    const scanT = window.setInterval(scan, 700);

    const release = (c: Cap, rect: DOMRect) => {
      for (const d of c.dots) puff.push({ x: rect.left + d.dx, y: rect.top - d.h, r: d.r, vx: rnd(-2.2, 2.2) + pointer.vx * 0.3, vy: rnd(-2.4, -0.4), phase: 0, sway: 0, life: 1 });
      c.dots = [];
      c.cols.clear();
    };

    let raf = 0,
      t = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      t += 1;
      const dark = document.documentElement.getAttribute("data-mode") === "dark" || window.getComputedStyle(document.documentElement).colorScheme === "dark";
      ctx.clearRect(0, 0, w, h);
      // Light mode: white flakes with a soft blue edge so they stay visible on white.
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.shadowColor = dark ? "rgba(255,255,255,0.7)" : "rgba(30,64,140,0.75)";
      ctx.shadowBlur = dark ? 7 : 4;
      ctx.strokeStyle = dark ? "rgba(255,255,255,0)" : "rgba(60,86,135,0.7)";
      ctx.lineWidth = 0.9;
      const rects = targets.map((el) => [el, el.getBoundingClientRect()] as const);
      // Touching (or brushing past) a snowy element knocks its snow off.
      for (const [el, r] of rects) {
        const c = caps.get(el);
        if (!c || !c.dots.length) continue;
        const near = pointer.x > r.left - 14 && pointer.x < r.right + 14 && pointer.y > r.top - 26 && pointer.y < r.bottom + 6;
        if (near && Math.hypot(pointer.vx, pointer.vy) > 0.6) release(c, r);
      }
      const target = want();
      if (flakes.length < target) flakes.push(make(true));
      for (const f of flakes) {
        f.phase += 0.012;
        const dx = f.x - pointer.x,
          dy = f.y - pointer.y,
          d2 = dx * dx + dy * dy;
        // The mouse/finger pushes flakes away (and carries them a little in its direction).
        if (d2 < 95 * 95) {
          const d = Math.sqrt(d2) || 1,
            k = (1 - d / 95) * 2.4;
          f.vx += (dx / d) * k + pointer.vx * 0.04;
          f.vy += (dy / d) * k * 0.6;
        }
        f.vx *= 0.94;
        f.vy += ((0.35 + f.r * 0.28) - f.vy) * 0.05;
        const py = f.y;
        f.x += f.vx + Math.sin(f.phase) * f.sway;
        f.y += f.vy;
        // Settle on top of a button/card it falls onto.
        for (const [el, r] of rects) {
          if (py <= r.top && f.y > r.top && f.x > r.left + 3 && f.x < r.right - 3) {
            let c = caps.get(el);
            if (!c) caps.set(el, (c = { el, dots: [], cols: new Map(), shake: 0 }));
            const col = Math.round((f.x - r.left) / 5),
              hgt = c.cols.get(col) ?? 0;
            if (hgt < 9 && c.dots.length < r.width * 0.9) {
              c.cols.set(col, hgt + f.r * 0.85);
              c.dots.push({ dx: f.x - r.left, h: hgt + f.r * 0.6, r: f.r });
              f.y = h + 10;
            }
            break;
          }
        }
        if (f.y > h + 8 || f.x < -20 || f.x > w + 20) Object.assign(f, make(true));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        if (!dark) ctx.stroke();
      }
      if (flakes.length > target + 10) flakes = flakes.slice(0, target);
      // Settled snow: a soft white cap along the top edge that grows as flakes land.
      for (const [el, r] of rects) {
        const c = caps.get(el);
        if (!c || !c.dots.length) continue;
        const thick = Math.min(10, 2 + (c.dots.length * 48) / Math.max(30, r.width));
        const x0 = r.left + 2,
          x1 = r.right - 2,
          seed = r.width * 0.37;
        ctx.beginPath();
        ctx.moveTo(x0, r.top + 1.5);
        const steps = Math.max(4, Math.round((x1 - x0) / 9));
        for (let i = 0; i <= steps; i++) {
          const x = x0 + ((x1 - x0) * i) / steps;
          const edge = Math.min(1, i / 1.5, (steps - i) / 1.5);
          const bump = 0.65 + 0.35 * Math.sin(i * 1.7 + seed);
          ctx.lineTo(x, r.top + 1 - thick * bump * edge);
        }
        ctx.lineTo(x1, r.top + 1.5);
        ctx.closePath();
        ctx.fill();
        if (!dark) ctx.stroke();
        for (const d of c.dots.slice(-14)) {
          ctx.beginPath();
          ctx.arc(r.left + d.dx, r.top - Math.min(thick, d.h) - d.r * 0.3, d.r * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Puffs and knocked-off snow: fall with gravity and fade.
      for (let i = puff.length - 1; i >= 0; i--) {
        const p = puff[i];
        p.vy += 0.12;
        p.vx *= 0.98;
        p.x += p.vx;
        p.y += p.vy;
        p.life! -= 0.012;
        if (p.life! <= 0 || p.y > h + 10) {
          puff.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, p.life! * 1.6);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(scanT);
      window.removeEventListener("pointermove", pm);
      window.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointerleave", pl);
      window.removeEventListener("resize", resize);
      ctx.clearRect(0, 0, w, h);
    };
  }, [on]);

  if (!on) return null;
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[60] select-none no-print" />;
}

/** ❄ switch for the header. */
export function SnowToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the visitor's saved choice
    setOn(snowEnabled());
    const f = (e: Event) => setOn((e as CustomEvent<boolean>).detail);
    window.addEventListener("mm-snow", f);
    return () => window.removeEventListener("mm-snow", f);
  }, []);
  return (
    <button type="button" className={cx("btn btn-ghost btn-sm !px-2.5", className)} aria-pressed={on} aria-label={on ? "Qorni o‘chirish" : "Qorni yoqish"} title={on ? "Qorni o‘chirish" : "Qorni yoqish"} onClick={() => setSnow(!on)}>
      <span aria-hidden className={cx("text-base leading-none", !on && "opacity-40")}>
        ❄
      </span>
    </button>
  );
}
