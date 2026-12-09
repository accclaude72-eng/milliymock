"use client";

/*
 * LightingManager. Image-based lighting comes from three.js RoomEnvironment rendered through a
 * PMREM generator — a procedural, physically plausible interior (no external HDR download, works
 * offline). On top of it each laboratory gets a preset of direct lights:
 *   chem   — clean, neutral white overhead panels, controlled speculars for glass and liquids
 *   bio    — slightly warmer key light, softer contrast for specimens and the microscope
 *   phys   — neutral classroom light with a stronger key for readable shadows
 *   studio — even three-point light for molecules (no table, no floor)
 */

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { QualityPreset } from "./lab-runtime";

export type LightPreset = "chem" | "bio" | "phys" | "studio";

const PRESETS: Record<LightPreset, { envIntensity: number; hemi: [string, string, number]; key: { pos: [number, number, number]; color: string; intensity: number }; fill: { pos: [number, number, number]; color: string; intensity: number }; exposure: number }> = {
  chem: { envIntensity: 0.5, hemi: ["#ffffff", "#8d949e", 0.3], key: { pos: [1.2, 2.6, 1.4], color: "#fffaf2", intensity: 1.8 }, fill: { pos: [-1.6, 1.4, 1.2], color: "#e8f1ff", intensity: 0.45 }, exposure: 1.0 },
  bio: { envIntensity: 0.5, hemi: ["#fff8ee", "#7f8c83", 0.3], key: { pos: [0.9, 2.4, 1.2], color: "#fff4e3", intensity: 1.6 }, fill: { pos: [-1.4, 1.2, 1], color: "#eaf6ff", intensity: 0.4 }, exposure: 1.0 },
  phys: { envIntensity: 0.55, hemi: ["#ffffff", "#7d838d", 0.32], key: { pos: [2, 4, 3], color: "#ffffff", intensity: 1.7 }, fill: { pos: [-3, 2, 1], color: "#e6eeff", intensity: 0.4 }, exposure: 1.0 },
  studio: { envIntensity: 1.0, hemi: ["#ffffff", "#7d8794", 0.45], key: { pos: [5, 8, 10], color: "#ffffff", intensity: 1.6 }, fill: { pos: [-6, -3, 4], color: "#a8c8ff", intensity: 0.5 }, exposure: 1.0 },
};

/** Sets scene.environment from a PMREM-filtered RoomEnvironment (disposed on unmount). */
function RoomIBL({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const tex = pmrem.fromScene(room, 0.04).texture;
    applyEnv(scene, tex, intensity);
    return () => {
      applyEnv(scene, null, 1);
      tex.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, intensity]);
  return null;
}

function applyEnv(scene: THREE.Scene, tex: THREE.Texture | null, intensity: number) {
  scene.environment = tex;
  scene.environmentIntensity = intensity;
}

export function LabEnvironment({ preset, q, shadows = false, shadowExtent = 1 }: { preset: LightPreset; q: QualityPreset; shadows?: boolean; shadowExtent?: number }) {
  const p = PRESETS[preset];
  return (
    <>
      {q.env && <RoomIBL intensity={p.envIntensity} />}
      <hemisphereLight args={[p.hemi[0], p.hemi[1], q.env ? p.hemi[2] : p.hemi[2] * 2]} />
      <directionalLight
        position={p.key.pos}
        color={p.key.color}
        intensity={p.key.intensity}
        castShadow={shadows && q.shadows}
        shadow-mapSize={[q.shadowSize, q.shadowSize]}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />
      <directionalLight position={p.fill.pos} color={p.fill.color} intensity={p.fill.intensity} />
    </>
  );
}
