"use client";

/*
 * LabCanvas — the one <Canvas> every lab scene renders through. It adds what phones, tablets and
 * the Android apps' WebView need, so the scenes themselves stay about science:
 *  - render resolution capped for touch screens (see dprRange) and taken from the quality preset;
 *  - the render loop stops while the canvas is scrolled out of view or the tab/app is in the
 *    background (no battery drain, no overheating, simulations pause instead of skipping);
 *  - a lost WebGL context (common on low-memory Android when the app is backgrounded) shows a
 *    "restore" card instead of a frozen black box;
 *  - large on-screen buttons (zoom in/out, full screen) — pinch is not discoverable and a mouse
 *    wheel does not exist on a phone;
 *  - touch-tuned orbit controls (one finger rotates, two fingers pinch-zoom and pan) and a one-time
 *    gesture hint on touch devices;
 *  - "full screen" is a CSS overlay, not the Fullscreen API, so it also works inside WebView.
 */

import { Canvas, useThree, type CanvasProps } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MOUSE, TOUCH } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { cx } from "@/lib/format-utils";
import { dprRange } from "./auto-quality";
import { isTouchDevice, zoomedDistance, type QualityPreset } from "./lab-runtime";

const HINT_KEY = "mm-lab-gesture-hint";

export interface LabCanvasProps extends Omit<CanvasProps, "dpr"> {
  q: QualityPreset;
  /** hide the zoom / full-screen buttons (e.g. for tiny preview canvases) */
  noPad?: boolean;
}

type Orbit = OrbitControlsImpl & { minDistance: number; maxDistance: number };
interface Emitter {
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
  dispatchEvent(e: { type: string }): void;
}

/**
 * Any user gesture (drag, pinch, wheel, the zoom buttons) cancels the scene's automatic camera
 * flight (view presets, discovery focus) — otherwise the flight keeps pulling the camera back
 * and a pinch on a phone seems to "not work".
 */
export function useInterruptFlight(controls: React.RefObject<unknown>, goal: { current: unknown }) {
  useEffect(() => {
    const c = controls.current as Emitter | null;
    if (!c?.addEventListener) return;
    const stop = () => {
      goal.current = null;
    };
    c.addEventListener("start", stop);
    return () => c.removeEventListener("start", stop);
  });
}


export function LabCanvas({ q, noPad, children, frameloop, gl, onCreated, className, style, ...rest }: LabCanvasProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const orbit = useRef<{ controls: Orbit | null; invalidate: () => void }>({ controls: null, invalidate: () => undefined });
  const [onScreen, setOnScreen] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [lost, setLost] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [full, setFull] = useState(false);
  const [touch, setTouch] = useState(false);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    /* eslint-disable react-hooks/set-state-in-effect -- client-only device probe */
    const t = isTouchDevice();
    setTouch(t);
    try {
      if (t && !localStorage.getItem(HINT_KEY)) setHint(true);
    } catch {
      /* private mode */
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    const vis = () => setPageVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", vis);
    let io: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "120px" });
      io.observe(el);
    }
    return () => {
      document.removeEventListener("visibilitychange", vis);
      io?.disconnect();
    };
  }, []);

  // pseudo full screen: lock page scroll, Esc closes
  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const onControls = useCallback((controls: Orbit | null, invalidate: () => void) => {
    orbit.current = { controls, invalidate };
  }, []);

  const dismissHint = useCallback(() => {
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(dismissHint, 6000);
    return () => window.clearTimeout(id);
  }, [hint, dismissHint]);

  const dpr = useMemo(() => (typeof window === "undefined" ? q.dpr : dprRange(q, window.devicePixelRatio, touch)), [q, touch]);
  const running = onScreen && pageVisible && !lost;

  const zoom = (dir: 1 | -1) => {
    const c = orbit.current.controls;
    if (!c) return;
    const cam = c.object;
    const offset = cam.position.clone().sub(c.target);
    const d = offset.length();
    if (d <= 0) return;
    // "start"/"end" like a real gesture, so scenes can stop an automatic camera flight
    const events = c as unknown as Emitter;
    events.dispatchEvent({ type: "start" });
    offset.setLength(zoomedDistance(d, dir, c.minDistance, c.maxDistance));
    cam.position.copy(c.target).add(offset);
    c.update();
    events.dispatchEvent({ type: "end" });
    orbit.current.invalidate();
  };

  return (
    <div
      ref={wrap}
      className={cx("lab-canvas", full ? "fixed inset-0 z-[80] h-[100svh] w-screen bg-paper-2" : "relative h-full w-full", className)}
      style={style}
      onPointerDown={hint ? dismissHint : undefined}
    >
      <Canvas
        key={generation}
        {...rest}
        dpr={dpr}
        frameloop={running ? (frameloop ?? "always") : "never"}
        gl={gl}
        onCreated={(state) => {
          const el = state.gl.domElement;
          el.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setLost(true);
          });
          el.addEventListener("webglcontextrestored", () => setLost(false));
          onCreated?.(state);
        }}
      >
        {children}
        <ControlsBridge onControls={onControls} touch={touch} />
      </Canvas>

      {lost && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-paper-2/95 p-4 text-center text-sm">
          <div>
            <p className="font-semibold">3D sahna to‘xtab qoldi</p>
            <p className="mt-1 text-muted">Qurilma xotirani bo‘shatish uchun grafikani o‘chirdi.</p>
            <button
              type="button"
              className="btn btn-primary mt-3"
              onClick={() => {
                setLost(false);
                setGeneration((g) => g + 1);
              }}
            >
              ↻ Qayta yuklash
            </button>
          </div>
        </div>
      )}

      {!noPad && (
        <div className="lab-pad absolute bottom-2 right-2 z-[5] flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
          <PadButton label="Yaqinlashtirish" onClick={() => zoom(1)}>
            +
          </PadButton>
          <PadButton label="Uzoqlashtirish" onClick={() => zoom(-1)}>
            −
          </PadButton>
          <PadButton label={full ? "To‘liq ekrandan chiqish" : "To‘liq ekran"} onClick={() => setFull((f) => !f)}>
            {full ? "✕" : "⛶"}
          </PadButton>
        </div>
      )}

      {hint && (
        <button type="button" onClick={dismissHint} className="absolute inset-x-3 top-3 z-[6] mx-auto max-w-xs rounded-xl bg-ink/85 px-3 py-2 text-left text-xs leading-relaxed text-paper shadow-lg">
          <span className="block">☝ Bir barmoq — aylantirish</span>
          <span className="block">🤏 Ikki barmoq — yaqinlashtirish va surish</span>
          <span className="block">👆 Bir marta tegish — jihozni tanlash</span>
          <span className="mt-1 block text-paper/70">Tushunarli — yopish</span>
        </button>
      )}
    </div>
  );
}

function PadButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid h-11 w-11 place-items-center rounded-xl border border-hair bg-card/90 text-xl font-semibold leading-none text-ink shadow-md backdrop-blur active:scale-95"
    >
      {children}
    </button>
  );
}

/** Reads the scene's default OrbitControls (makeDefault) and tunes them for touch. */
function ControlsBridge({ onControls, touch }: { onControls: (c: Orbit | null, invalidate: () => void) => void; touch: boolean }) {
  const current = useThree((s) => s.controls);
  const get = useThree((s) => s.get);
  useEffect(() => {
    const { controls, invalidate } = get();
    const c = controls as Orbit | null;
    onControls(c, invalidate);
    if (!c || !("touches" in c)) return;
    c.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
    c.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
    c.screenSpacePanning = true;
    if (touch) {
      // a finger covers more screen than a mouse moves: calmer rotation, steadier pinch
      c.rotateSpeed = 0.75;
      c.zoomSpeed = 0.9;
      c.panSpeed = 0.8;
    }
  }, [current, get, onControls, touch]);
  return null;
}
