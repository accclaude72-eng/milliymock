"use client";

/*
 * MaterialLibrary + glassware geometry.
 *  - Glassware is lathed from a CLOSED wall profile (outer surface → rounded rim → inner surface),
 *    so walls have real thickness (≈ 1.2–1.8 mm) and the rim/bottom catch light like real
 *    borosilicate glass instead of a single paper-thin surface.
 *  - Borosilicate: ior 1.474, very low roughness, slight green-blue attenuation in thick parts.
 *  - Liquids are lathed from the vessel's inner radius up to the fill level with a concave
 *    meniscus (water wets glass; ≈ 1.5 mm rise at the wall), ior 1.333.
 */

import { useMemo } from "react";
import * as THREE from "three";
import type { QualityPreset } from "./lab-runtime";

export type Profile = [number, number][]; // [radius, y] from the bottom centre up to the rim

/** Closed wall profile with thickness t (m) and a rounded rim. */
export function wallProfile(outer: Profile, t: number): THREE.Vector2[] {
  const yMin = outer[0][1];
  const pts: THREE.Vector2[] = outer.map(([r, y]) => new THREE.Vector2(r, y));
  const [rr, ry] = outer[outer.length - 1];
  // rounded rim (half circle of diameter t)
  for (let k = 1; k <= 5; k++) {
    const a = (k / 6) * Math.PI;
    pts.push(new THREE.Vector2(rr - t / 2 + (Math.cos(a) * t) / 2, ry + (Math.sin(a) * t) / 2));
  }
  // inner surface back down (offset inwards, bottom raised by 1.5 t)
  for (let i = outer.length - 1; i >= 0; i--) {
    const [r, y] = outer[i];
    const iy = y <= yMin + 1e-6 ? y + t * 1.5 : Math.max(yMin + t * 1.5, y);
    pts.push(new THREE.Vector2(Math.max(0, r - t), iy));
  }
  return pts;
}

/** Inner radius at height y for a given outer profile (linear interpolation). */
export function innerRadiusAt(outer: Profile, t: number, y: number) {
  for (let i = 1; i < outer.length; i++) {
    const [r0, y0] = outer[i - 1];
    const [r1, y1] = outer[i];
    if (y >= y0 && y <= y1) {
      const k = (y - y0) / (y1 - y0 || 1);
      return Math.max(0, r0 + (r1 - r0) * k - t);
    }
  }
  return Math.max(0, outer[outer.length - 1][0] - t);
}

export function GlassSurface({ q, tint = "#ffffff", thickness = 0.004 }: { q: QualityPreset; tint?: string; thickness?: number }) {
  if (q.transmission)
    return (
      <meshPhysicalMaterial
        color={tint}
        transmission={1}
        thickness={thickness}
        ior={1.474}
        roughness={0.03}
        metalness={0}
        specularIntensity={1}
        attenuationColor="#d9f1ea"
        attenuationDistance={0.35}
        clearcoat={1}
        clearcoatRoughness={0.02}
        envMapIntensity={1.2}
        side={THREE.FrontSide}
      />
    );
  return <meshPhysicalMaterial color={tint === "#ffffff" ? "#f2f8fc" : tint} transparent opacity={0.1} roughness={0.02} metalness={0} clearcoat={1} clearcoatRoughness={0.02} specularIntensity={1} envMapIntensity={1.25} side={THREE.FrontSide} depthWrite={false} />;
}

/** Thick-walled glass vessel from an outer profile. */
export function GlassVessel({ outer, t = 0.0015, q, segments = 64, tint }: { outer: Profile; t?: number; q: QualityPreset; segments?: number; tint?: string }) {
  const geo = useMemo(() => new THREE.LatheGeometry(wallProfile(outer, t), segments), [outer, t, segments]);
  return (
    <mesh geometry={geo} castShadow={q.shadows} renderOrder={2}>
      <GlassSurface q={q} tint={tint} thickness={t * 2} />
    </mesh>
  );
}

/** Liquid filling a vessel up to `level` (m above the outer bottom) with a concave meniscus. */
export function LiquidVolume({ outer, t = 0.0015, level, color, opacity = 0.55, meniscus = 0.0015, segments = 48 }: { outer: Profile; t?: number; level: number; color: string; opacity?: number; meniscus?: number; segments?: number }) {
  const lv = Math.round(level * 10000) / 10000; // rebuild only on 0.1 mm changes
  const geo = useMemo(() => {
    const y0 = outer[0][1] + t * 1.5;
    if (lv <= y0 + 0.0003) return null;
    const pts: THREE.Vector2[] = [new THREE.Vector2(0, y0)];
    const N = 14;
    for (let i = 0; i <= N; i++) {
      const y = y0 + ((lv - y0) * i) / N;
      pts.push(new THREE.Vector2(innerRadiusAt(outer, t, y) - 0.0002, y));
    }
    const R = innerRadiusAt(outer, t, lv) - 0.0002;
    // meniscus: rises toward the wall (capillary curve ~ exponential decay away from the wall)
    for (let k = 0; k <= 10; k++) {
      const r = R * (1 - k / 10);
      const rise = meniscus * Math.exp(-((R - r) / (meniscus * 1.6)));
      pts.push(new THREE.Vector2(r, lv + rise - meniscus * 0.05));
    }
    return new THREE.LatheGeometry(pts, segments);
  }, [outer, t, lv, meniscus, segments]);
  if (!geo) return null;
  return (
    <mesh geometry={geo} renderOrder={1}>
      <meshPhysicalMaterial color={color} transparent opacity={opacity} roughness={0.04} ior={1.333} clearcoat={1} clearcoatRoughness={0.02} specularIntensity={0.8} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ---------- standard outer profiles (metres) ---------- */

/** 250 mL Griffin beaker, Ø 70 mm × 95 mm, with pouring lip ignored. */
export const BEAKER_250: Profile = [
  [0, 0],
  [0.031, 0],
  [0.0345, 0.0025],
  [0.035, 0.006],
  [0.035, 0.095],
];

/** 250 mL Erlenmeyer flask, base Ø 85 mm, neck Ø 34 mm, height 135 mm. */
export const ERLENMEYER_250: Profile = [
  [0, 0],
  [0.038, 0],
  [0.0425, 0.004],
  [0.0425, 0.01],
  [0.032, 0.05],
  [0.018, 0.098],
  [0.017, 0.105],
  [0.017, 0.135],
];

/** 50 mL burette barrel, Ø 12 mm, graduated length 0.55 m (tube only, tip separate). */
export const BURETTE_TUBE: Profile = [
  [0, 0],
  [0.0045, 0],
  [0.006, 0.006],
  [0.006, 0.62],
];

/** Height (m above the outer bottom) of V mL in a vessel — integrates the inner cross-section. */
export function levelForVolume(outer: Profile, t: number, mL: number) {
  const target = mL * 1e-6;
  const y0 = outer[0][1] + t * 1.5;
  const top = outer[outer.length - 1][1];
  let v = 0;
  const dy = 0.0002;
  for (let y = y0; y < top; y += dy) {
    const r = innerRadiusAt(outer, t, y + dy / 2);
    v += Math.PI * r * r * dy;
    if (v >= target) return y + dy;
  }
  return top;
}
