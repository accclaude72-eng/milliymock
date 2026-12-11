/*
 * Shared simulation clock (read every frame by the 3D scenes without React re-renders) and the
 * rendering quality presets with device detection.
 */

export class LabClock {
  t = 0;
  playing = false;
  speed = 1;
  duration = 10;
  private listeners = new Set<() => void>();
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  emit() {
    this.listeners.forEach((f) => f());
  }
  set(t: number) {
    this.t = Math.max(0, Math.min(this.duration, t));
    this.emit();
  }
  /** Starts (or restarts after the end) at the given speed. */
  play(speed: number) {
    if (this.t >= this.duration) this.t = 0;
    this.speed = speed;
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
  rewind(duration?: number) {
    if (duration !== undefined) this.duration = duration;
    this.t = 0;
    this.playing = false;
  }
  setSpeed(s: number) {
    this.speed = s;
  }
  /** Advances by dt seconds; returns true when playback just reached the end. */
  advance(dt: number) {
    if (!this.playing) return false;
    this.t = Math.min(this.duration, this.t + dt * this.speed);
    if (this.t >= this.duration) {
      this.playing = false;
      return true;
    }
    return false;
  }
}

/** Holds the canvases of the 3D views (for screenshots). */
export class CanvasRegistry {
  private map: Record<string, HTMLCanvasElement> = {};
  set(kind: "bench" | "mol", c: HTMLCanvasElement) {
    this.map[kind] = c;
  }
  get(kind: "bench" | "mol"): HTMLCanvasElement | undefined {
    return this.map[kind];
  }
}

export type Quality = "low" | "medium" | "high" | "ultra";

export interface QualityPreset {
  label: string;
  dpr: [number, number];
  shadows: boolean;
  shadowSize: number;
  antialias: boolean;
  transmission: boolean;
  segments: number;
  particles: number;
  env: boolean;
  /** 0 none · 1 SMAA + bloom · 2 + ambient occlusion · 3 + soft shadows, high-quality AO */
  effects: 0 | 1 | 2 | 3;
}

export const QUALITY: Record<Quality, QualityPreset> = {
  low: { label: "Past", dpr: [1, 1], shadows: false, shadowSize: 512, antialias: false, transmission: false, segments: 12, particles: 0.35, env: false, effects: 0 },
  medium: { label: "O‘rta", dpr: [1, 1.5], shadows: true, shadowSize: 1024, antialias: true, transmission: false, segments: 20, particles: 0.7, env: true, effects: 1 },
  high: { label: "Yuqori", dpr: [1, 2], shadows: true, shadowSize: 2048, antialias: true, transmission: true, segments: 28, particles: 1, env: true, effects: 2 },
  ultra: { label: "Ultra", dpr: [1.5, 2], shadows: true, shadowSize: 4096, antialias: true, transmission: true, segments: 40, particles: 1.4, env: true, effects: 3 },
};

export interface DeviceInfo {
  webgl: boolean;
  webgl2: boolean;
  renderer: string | null;
  mobile: boolean;
  reducedMotion: boolean;
  recommended: Quality;
}

/** One tap on the on-screen "+" / "−" buttons moves the camera by this factor. */
export const ZOOM_STEP = 1.3;

/** Camera distance after one zoom-button step, clamped to the orbit controls' limits. */
export function zoomedDistance(distance: number, dir: 1 | -1, min = 0, max = Infinity): number {
  const next = dir > 0 ? distance / ZOOM_STEP : distance * ZOOM_STEP;
  return Math.min(max, Math.max(min, next));
}

/** Phone/tablet (coarse pointer) — also true inside the Android apps' WebView. */
export function isTouchDevice(): boolean {
  try {
    return matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

/** Best-effort capability probe; never throws. */
export function detectDevice(): DeviceInfo {
  const info: DeviceInfo = { webgl: false, webgl2: false, renderer: null, mobile: false, reducedMotion: false, recommended: "medium" };
  try {
    const c = document.createElement("canvas");
    const gl2 = c.getContext("webgl2");
    const gl = (gl2 ?? c.getContext("webgl")) as WebGLRenderingContext | null;
    info.webgl = !!gl;
    info.webgl2 = !!gl2;
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      info.renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : null;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    info.mobile = isTouchDevice();
    info.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const cores = navigator.hardwareConcurrency ?? 4;
    const integrated = /intel|mali|adreno [1-5]|powervr|swiftshader|llvmpipe/i.test(info.renderer ?? "");
    // low-end Android (≤3 GB RAM, old Mali/Adreno/PowerVR GPUs) → no post-processing, 1× pixels
    const weakMobile = info.mobile && (mem <= 3 || cores <= 4 || /mali-[2-7]|mali-t|adreno \(tm\) [1-5]\d\d|powervr/i.test(info.renderer ?? ""));
    if (!info.webgl2 || mem <= 2 || weakMobile || /swiftshader|llvmpipe/i.test(info.renderer ?? "")) info.recommended = "low";
    else if (info.mobile || integrated || mem <= 4 || cores <= 4) info.recommended = "medium";
    else info.recommended = mem >= 8 && cores >= 8 ? "high" : "medium";
  } catch {
    /* keep defaults */
  }
  return info;
}

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
