"use client";

/*
 * Post-processing for every lab scene, scaled by the quality preset:
 *  low    → none (plain WebGL, best for weak GPUs)
 *  medium → SMAA anti-aliasing + light bloom
 *  high   → + screen-space ambient occlusion (N8AO), stronger bloom, vignette
 *  ultra  → + higher AO quality, soft PCSS shadows
 */

import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { SoftShadows } from "@react-three/drei";
import { ToneMappingMode } from "postprocessing";
import type { QualityPreset } from "./lab-runtime";

export function LabEffects({ q, aoRadius = 0.08, dark = false }: { q: QualityPreset; aoRadius?: number; dark?: boolean }) {
  if (q.effects === 0) return null;
  return (
    <>
      {q.effects >= 3 && <SoftShadows size={18} samples={12} focus={0.6} />}
      <EffectComposer multisampling={0} enableNormalPass={q.effects >= 2}>
        {q.effects >= 2 ? <N8AO aoRadius={aoRadius} distanceFalloff={0.6} intensity={dark ? 1.6 : 2.2} quality={q.effects >= 3 ? "high" : "medium"} halfRes={q.effects < 3} /> : <></>}
        <Bloom mipmapBlur intensity={q.effects >= 2 ? 0.6 : 0.35} luminanceThreshold={1} luminanceSmoothing={0.15} />
        {q.effects >= 2 ? <Vignette offset={0.25} darkness={0.45} /> : <></>}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <SMAA />
      </EffectComposer>
    </>
  );
}
