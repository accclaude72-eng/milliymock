"use client";

/*
 * Dynamic quality: drei's PerformanceMonitor watches the real frame rate and moves the render
 * resolution (device-pixel ratio) between the preset's limits — down on weak/integrated GPUs or
 * busy moments, back up when there is headroom.
 * The ceiling is the smaller of the preset's maximum and the screen's own devicePixelRatio:
 * rendering more pixels than the display has only costs GPU time (measured: on a 1.25× screen an
 * uncapped 1.5 pushed the chemistry room from 60 to 30 fps on Intel UHD graphics).
 * Touch devices (phones, tablets, the Android apps' WebView) are capped at 1.5×: a 3× phone screen
 * would otherwise shade 4× the pixels of 1.5× for a difference nobody can see on a 6" display,
 * and mobile GPUs overheat and throttle within minutes.
 */

import { useMemo } from "react";
import { PerformanceMonitor } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { isTouchDevice, type QualityPreset } from "./lab-runtime";

/** Highest render resolution on touch screens. */
export const TOUCH_DPR_CAP = 1.5;

export function dprRange(q: QualityPreset, deviceRatio: number, touch = false): [number, number] {
  const [lo, hi] = q.dpr;
  const top = Math.max(0.75, Math.min(hi, deviceRatio || 1, touch ? TOUCH_DPR_CAP : Infinity));
  const min = Math.min(lo, 0.75, top);
  return [min, top];
}

export function AutoQuality({ q }: { q: QualityPreset }) {
  const setDpr = useThree((s) => s.setDpr);
  const device = useThree((s) => s.viewport.initialDpr);
  const [min, top] = useMemo(() => (typeof window === "undefined" ? dprRange(q, device) : dprRange(q, window.devicePixelRatio, isTouchDevice())), [q, device]);
  return (
    <PerformanceMonitor
      // below 45 fps → decline, above 58 fps → incline; give up flipping after 6 swings
      bounds={() => [45, 58]}
      flipflops={6}
      factor={1}
      onChange={({ factor }) => setDpr(Math.round((min + (top - min) * factor) * 100) / 100)}
      onFallback={() => setDpr(min)}
    />
  );
}
