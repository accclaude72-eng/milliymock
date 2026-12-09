"use client";

/*
 * Dynamic quality: drei's PerformanceMonitor watches the real frame rate and moves the render
 * resolution (device-pixel ratio) between the preset's limits — down on weak/integrated GPUs or
 * busy moments, back up when there is headroom.
 * The ceiling is the smaller of the preset's maximum and the screen's own devicePixelRatio:
 * rendering more pixels than the display has only costs GPU time (measured: on a 1.25× screen an
 * uncapped 1.5 pushed the chemistry room from 60 to 30 fps on Intel UHD graphics).
 */

import { useMemo } from "react";
import { PerformanceMonitor } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import type { QualityPreset } from "./lab-runtime";

export function dprRange(q: QualityPreset, deviceRatio: number): [number, number] {
  const [lo, hi] = q.dpr;
  const top = Math.max(0.75, Math.min(hi, deviceRatio || 1));
  const min = Math.min(lo, 0.75, top);
  return [min, top];
}

export function AutoQuality({ q }: { q: QualityPreset }) {
  const setDpr = useThree((s) => s.setDpr);
  const device = useThree((s) => s.viewport.initialDpr);
  const [min, top] = useMemo(() => dprRange(q, typeof window === "undefined" ? device : window.devicePixelRatio), [q, device]);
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
