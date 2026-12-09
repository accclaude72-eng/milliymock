"use client";

/*
 * Room kit: procedural canvas textures (floor vinyl, wall tiles), instrument displays (emissive
 * LCD/OLED screens drawn on a canvas) and safety signs in ISO 7010 colours. Everything is drawn
 * locally — no image downloads, nothing to license.
 */

import { useEffect, useMemo } from "react";
import * as THREE from "three";

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

/** Canvas texture built once per key and disposed on unmount. */
export function useCanvasTexture(key: string, w: number, h: number, draw: Draw, repeat?: [number, number]) {
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    return t;
    // the draw function is described by `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, w, h, repeat?.[0], repeat?.[1]]);
  useEffect(() => () => tex?.dispose(), [tex]);
  return tex;
}

/** Deterministic noise so textures look the same on every load. */
function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** 600 × 600 mm vinyl tiles with faint mottling (one tile per texture repeat). */
export const drawVinyl: Draw = (g, w, h) => {
  g.fillStyle = "#aab3bc";
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) {
    const v = 150 + Math.floor(rand(i) * 40);
    g.fillStyle = `rgba(${v},${v + 4},${v + 8},0.35)`;
    g.fillRect(rand(i + 1) * w, rand(i + 2) * h, 1 + rand(i + 3) * 3, 1 + rand(i + 4) * 3);
  }
  g.strokeStyle = "rgba(120,130,140,0.55)";
  g.lineWidth = 2;
  g.strokeRect(1, 1, w - 2, h - 2);
};

/** 100 × 100 mm glazed wall tiles with grout lines (4 × 4 tiles per repeat). */
export const drawWallTiles: Draw = (g, w, h) => {
  g.fillStyle = "#cfd5db";
  g.fillRect(0, 0, w, h);
  const n = 4;
  const s = w / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = 246 + Math.floor(rand(i * 7 + j) * 6);
      const grd = g.createLinearGradient(i * s, j * s, (i + 1) * s, (j + 1) * s);
      grd.addColorStop(0, `rgb(${v},${v + 1},${v + 3})`);
      grd.addColorStop(1, `rgb(${v - 8},${v - 6},${v - 4})`);
      g.fillStyle = grd;
      g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    }
};

/* ---------- emissive instrument display ---------- */

export interface DisplayLine {
  text: string;
  size?: number; // px at 512 width
  color?: string;
  align?: CanvasTextAlign;
  bold?: boolean;
}

/**
 * Instrument screen. `lines` are laid out top to bottom; `chart` optionally draws a polyline
 * (normalised 0..1 points) — used for the spectrophotometer spectrum and the pH curve.
 */
export function Display({
  w,
  h,
  lines,
  bg = "#0b1a14",
  chart,
  chartColor = "#38e0a0",
  glow = 1.25,
  position,
  rotation,
}: {
  w: number;
  h: number;
  lines: DisplayLine[];
  bg?: string;
  chart?: [number, number][];
  chartColor?: string;
  glow?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const key = JSON.stringify({ w, h, lines, bg, chart, chartColor });
  const px = 512;
  const py = Math.max(64, Math.round((px * h) / w));
  const tex = useCanvasTexture(key, px, py, (g, W, H) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    let y = 14;
    for (const l of lines) {
      const size = l.size ?? 44;
      g.font = `${l.bold === false ? 500 : 700} ${size}px ui-monospace, Menlo, Consolas, monospace`;
      g.fillStyle = l.color ?? "#d7ffe9";
      g.textBaseline = "top";
      g.textAlign = l.align ?? "left";
      g.fillText(l.text, l.align === "right" ? W - 18 : l.align === "center" ? W / 2 : 18, y);
      y += size * 1.18;
    }
    if (chart && chart.length > 1) {
      const top = y + 6;
      const bh = H - top - 12;
      g.strokeStyle = "rgba(255,255,255,0.15)";
      g.lineWidth = 1;
      g.strokeRect(18, top, W - 36, bh);
      g.strokeStyle = chartColor;
      g.lineWidth = 3;
      g.beginPath();
      chart.forEach(([x, v], i) => {
        const X = 18 + x * (W - 36);
        const Y = top + bh - v * bh;
        if (i) g.lineTo(X, Y);
        else g.moveTo(X, Y);
      });
      g.stroke();
    }
  });
  const color = useMemo(() => new THREE.Color(glow, glow, glow), [glow]);
  if (!tex) return null;
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} color={color} toneMapped={false} />
    </mesh>
  );
}

/* ---------- safety signs (ISO 7010 colour scheme) ---------- */

export type SignKind = "mandatory" | "safe" | "fire" | "warning" | "prohibition";

const SIGN_COLORS: Record<SignKind, { bg: string; fg: string }> = {
  mandatory: { bg: "#1e5aa8", fg: "#ffffff" }, // blue: you must
  safe: { bg: "#008a4b", fg: "#ffffff" }, // green: safe condition / first aid
  fire: { bg: "#c8102e", fg: "#ffffff" }, // red: fire equipment
  warning: { bg: "#f6c400", fg: "#111111" }, // yellow: warning
  prohibition: { bg: "#ffffff", fg: "#111111" }, // white field, red ring and bar: do not
};

export function Sign({ kind, title, sub, w = 0.24, h = 0.16, icon, position, rotation }: { kind: SignKind; title: string; sub?: string; w?: number; h?: number; icon?: "goggles" | "eye" | "shower" | "fire" | "cross" | "hood" | "flame" | "biohazard" | "food" | "gloves" | "coat" | "voltage" | "laser"; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const key = `${kind}|${title}|${sub}|${icon}|${w}|${h}`;
  const W = 512;
  const H = Math.round((W * h) / w);
  const tex = useCanvasTexture(key, W, H, (g) => {
    const { bg, fg } = SIGN_COLORS[kind];
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, W, H);
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(8, 8, W - 16, H - 16, 18);
    g.fill();
    // pictogram panel
    const s = H - 48;
    const cx = 24 + s / 2;
    const cy = H / 2;
    g.strokeStyle = fg;
    g.fillStyle = fg;
    g.lineWidth = 12;
    g.lineCap = "round";
    if (kind === "mandatory") {
      g.beginPath();
      g.arc(cx, cy, s / 2 - 6, 0, Math.PI * 2);
      g.stroke();
    } else if (kind === "warning") {
      g.beginPath();
      g.moveTo(cx, cy - s / 2 + 6);
      g.lineTo(cx + s / 2 - 6, cy + s / 2 - 10);
      g.lineTo(cx - s / 2 + 6, cy + s / 2 - 10);
      g.closePath();
      g.stroke();
    }
    if (kind === "prohibition") {
      g.strokeStyle = "#c8102e";
      g.lineWidth = 14;
      g.beginPath();
      g.arc(cx, cy, s / 2 - 8, 0, Math.PI * 2);
      g.stroke();
    }
    const r = s * 0.22;
    switch (icon) {
      case "voltage":
        g.beginPath();
        g.moveTo(cx + r * 0.2, cy - r * 1.5);
        g.lineTo(cx - r * 0.7, cy + r * 0.2);
        g.lineTo(cx + r * 0.05, cy + r * 0.2);
        g.lineTo(cx - r * 0.3, cy + r * 1.5);
        g.lineTo(cx + r * 0.8, cy - r * 0.3);
        g.lineTo(cx + r * 0.05, cy - r * 0.3);
        g.closePath();
        g.fill();
        break;
      case "laser":
        g.beginPath();
        g.arc(cx - r * 0.5, cy + r * 0.4, r * 0.3, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 8;
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          g.beginPath();
          g.moveTo(cx - r * 0.5 + Math.cos(a) * r * 0.45, cy + r * 0.4 + Math.sin(a) * r * 0.45);
          g.lineTo(cx - r * 0.5 + Math.cos(a) * r * 0.75, cy + r * 0.4 + Math.sin(a) * r * 0.75);
          g.stroke();
        }
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(cx - r * 0.1, cy);
        g.lineTo(cx + r * 1.3, cy - r * 1.1);
        g.stroke();
        break;
      case "biohazard": {
        // three interlocking crescents + centre ring
        g.lineWidth = 9;
        for (let k = 0; k < 3; k++) {
          const a = (k * 2 * Math.PI) / 3 - Math.PI / 2;
          g.beginPath();
          g.arc(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75 + 6, r * 0.75, 0, Math.PI * 2);
          g.stroke();
        }
        g.beginPath();
        g.arc(cx, cy + 6, r * 0.4, 0, Math.PI * 2);
        g.stroke();
        break;
      }
      case "food":
        g.fillStyle = "#111111";
        g.fillRect(cx - r * 0.9, cy - r * 0.2, r * 1.8, r * 0.9);
        g.beginPath();
        g.arc(cx, cy - r * 0.2, r * 0.9, Math.PI, 0);
        g.fill();
        break;
      case "gloves":
        g.beginPath();
        g.roundRect(cx - r * 0.7, cy - r * 0.6, r * 1.4, r * 1.8, r * 0.4);
        g.fill();
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          g.roundRect(cx - r * 0.7 + k * r * 0.36, cy - r * 1.5, r * 0.3, r * 1.1, r * 0.15);
          g.fill();
        }
        break;
      case "coat":
        g.beginPath();
        g.moveTo(cx - r * 0.5, cy - r * 1.4);
        g.lineTo(cx + r * 0.5, cy - r * 1.4);
        g.lineTo(cx + r * 1.3, cy - r * 0.8);
        g.lineTo(cx + r * 1, cy + r * 1.5);
        g.lineTo(cx - r * 1, cy + r * 1.5);
        g.lineTo(cx - r * 1.3, cy - r * 0.8);
        g.closePath();
        g.fill();
        break;
      case "goggles":
        g.beginPath();
        g.ellipse(cx - r * 0.9, cy, r * 0.8, r * 0.6, 0, 0, Math.PI * 2);
        g.ellipse(cx + r * 0.9, cy, r * 0.8, r * 0.6, 0, 0, Math.PI * 2);
        g.fill();
        g.fillRect(cx - r * 2.1, cy - 5, r * 4.2, 10);
        break;
      case "eye":
        g.beginPath();
        g.ellipse(cx, cy + r * 0.3, r * 1.4, r * 0.7, 0, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(cx, cy + r * 0.3, r * 0.35, 0, Math.PI * 2);
        g.fill();
        for (const dx of [-0.6, 0, 0.6]) {
          g.beginPath();
          g.moveTo(cx + dx * r, cy - r * 1.6);
          g.lineTo(cx + dx * r, cy - r * 0.8);
          g.stroke();
        }
        break;
      case "shower":
        g.beginPath();
        g.moveTo(cx - r * 1.2, cy - r * 1.4);
        g.lineTo(cx + r * 1.2, cy - r * 1.4);
        g.stroke();
        for (const dx of [-0.8, -0.3, 0.2, 0.7]) {
          g.beginPath();
          g.moveTo(cx + dx * r, cy - r);
          g.lineTo(cx + dx * r - 6, cy + r * 1.4);
          g.stroke();
        }
        break;
      case "fire":
      case "flame":
        g.beginPath();
        g.moveTo(cx, cy - r * 1.7);
        g.bezierCurveTo(cx + r * 1.6, cy - r * 0.2, cx + r * 1.2, cy + r * 1.5, cx, cy + r * 1.5);
        g.bezierCurveTo(cx - r * 1.2, cy + r * 1.5, cx - r * 1.4, cy, cx, cy - r * 1.7);
        g.fill();
        break;
      case "cross":
        g.fillRect(cx - r * 0.45, cy - r * 1.4, r * 0.9, r * 2.8);
        g.fillRect(cx - r * 1.4, cy - r * 0.45, r * 2.8, r * 0.9);
        break;
      case "hood":
        g.strokeRect(cx - r * 1.3, cy - r * 1.3, r * 2.6, r * 2.6);
        for (const dy of [-0.5, 0, 0.5]) {
          g.beginPath();
          g.moveTo(cx - r * 0.6, cy + dy * r + r * 0.4);
          g.lineTo(cx, cy + dy * r - r * 0.2);
          g.lineTo(cx + r * 0.6, cy + dy * r + r * 0.4);
          g.stroke();
        }
        break;
    }
    if (kind === "prohibition") {
      g.strokeStyle = "#c8102e";
      g.lineWidth = 14;
      g.beginPath();
      g.moveTo(cx - (s / 2 - 16) * 0.7, cy - (s / 2 - 16) * 0.7);
      g.lineTo(cx + (s / 2 - 16) * 0.7, cy + (s / 2 - 16) * 0.7);
      g.stroke();
    }
    // text
    g.fillStyle = kind === "prohibition" ? "#111111" : fg;
    g.textBaseline = "middle";
    g.textAlign = "left";
    const tx = 24 + s + 22;
    g.font = `800 ${Math.round(H * 0.2)}px Arial, sans-serif`;
    wrap(g, title.toUpperCase(), tx, sub ? H * 0.38 : H / 2, W - tx - 24, H * 0.22);
    if (sub) {
      g.font = `500 ${Math.round(H * 0.12)}px Arial, sans-serif`;
      wrap(g, sub, tx, H * 0.7, W - tx - 24, H * 0.14);
    }
  });
  if (!tex) return null;
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={tex} roughness={0.5} />
    </mesh>
  );
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (g.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  const y0 = y - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => g.fillText(l, x, y0 + i * lh));
}

/** Flat printed label (bottle labels, equipment plates). */
export function Label({ lines, w, h, bg = "#ffffff", fg = "#111827", stripe, position, rotation }: { lines: string[]; w: number; h: number; bg?: string; fg?: string; stripe?: string; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const W = 256;
  const H = Math.max(32, Math.round((W * h) / w));
  const tex = useCanvasTexture(`lbl|${lines.join("|")}|${w}|${h}|${bg}|${stripe}`, W, H, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    if (stripe) {
      g.fillStyle = stripe;
      g.fillRect(0, 0, W, H * 0.18);
    }
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const n = lines.length;
    lines.forEach((l, i) => {
      g.font = `${i === 0 ? 800 : 500} ${Math.round(H / (n + 1.2))}px Arial, sans-serif`;
      g.fillText(l, W / 2, H * (0.18 + ((i + 0.6) * 0.8) / n));
    });
  });
  if (!tex) return null;
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={tex} roughness={0.6} />
    </mesh>
  );
}

/** Sage-grey 600 mm vinyl tiles for the biology lab. */
export const drawVinylSage: Draw = (g, w, h) => {
  g.fillStyle = "#8d9e91";
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) {
    const v = 125 + Math.floor(rand(i + 77) * 40);
    g.fillStyle = `rgba(${v - 6},${v + 6},${v - 2},0.35)`;
    g.fillRect(rand(i + 1) * w, rand(i + 2) * h, 1 + rand(i + 3) * 3, 1 + rand(i + 4) * 3);
  }
  g.strokeStyle = "rgba(105,120,108,0.6)";
  g.lineWidth = 2;
  g.strokeRect(1, 1, w - 2, h - 2);
};
