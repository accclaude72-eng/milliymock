"use client";

import { LabEffects } from "../effects";
/* 3D B-DNA double helix from a sequence: 0.34 nm rise, 36° per base pair (≈ 10 bp/turn), radius 1 nm. */

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { LabCanvas } from "../lab-canvas";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { TextSprite } from "../apparatus";
import type { QualityPreset } from "../lab-runtime";

import { BASE_COLOR } from "./dna-colors";

export default function DnaScene({ seq, comp, q, dark, spin }: { seq: string; comp: string; q: QualityPreset; dark: boolean; spin: boolean }) {
  const shown = seq.slice(0, 60);
  const h = shown.length * 0.34;
  return (
    <LabCanvas q={q} flat={q.effects > 0} gl={{ antialias: q.antialias, preserveDrawingBuffer: true }} camera={{ position: [0, 0, Math.max(6, h * 1.1)], fov: 40 }}>
      <color attach="background" args={[dark ? "#0b1220" : "#f3f5f8"]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 6, 8]} intensity={1.5} />
      <OrbitControls makeDefault enableDamping />
      <Helix seq={shown} comp={comp.slice(0, 60)} spin={spin} />
      <LabEffects q={q} aoRadius={0.6} dark={dark} />
    </LabCanvas>
  );
}

function Helix({ seq, comp, spin }: { seq: string; comp: string; spin: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (spin && g.current) g.current.rotation.y += dt * 0.35;
  });
  const n = seq.length;
  const data = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const a = (i * 2 * Math.PI) / 10.5;
        const y = (i - (n - 1) / 2) * 0.34;
        const p1 = new THREE.Vector3(Math.cos(a), y, Math.sin(a));
        // minor/major groove: second strand offset by ~150°
        const a2 = a + (150 * Math.PI) / 180;
        const p2 = new THREE.Vector3(Math.cos(a2), y, Math.sin(a2));
        return { p1, p2 };
      }),
    [n],
  );
  const strand = (k: 1 | 2) => new THREE.CatmullRomCurve3(data.map((d) => (k === 1 ? d.p1 : d.p2)));
  const s1 = useMemo(() => (n > 1 ? strand(1) : null), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const s2 = useMemo(() => (n > 1 ? strand(2) : null), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group ref={g}>
      {s1 && (
        <mesh>
          <tubeGeometry args={[s1, n * 8, 0.09, 8, false]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      )}
      {s2 && (
        <mesh>
          <tubeGeometry args={[s2, n * 8, 0.09, 8, false]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
      )}
      {data.map((d, i) => {
        const mid = d.p1.clone().add(d.p2).multiplyScalar(0.5);
        const dir1 = mid.clone().sub(d.p1);
        const half = dir1.length();
        const q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir1.clone().normalize());
        const q2 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.p2.clone().sub(mid).normalize());
        return (
          <group key={i}>
            <mesh position={d.p1.clone().add(mid).multiplyScalar(0.5)} quaternion={q1}>
              <cylinderGeometry args={[0.07, 0.07, half, 8]} />
              <meshStandardMaterial color={BASE_COLOR[seq[i]]} />
            </mesh>
            <mesh position={d.p2.clone().add(mid).multiplyScalar(0.5)} quaternion={q2}>
              <cylinderGeometry args={[0.07, 0.07, half, 8]} />
              <meshStandardMaterial color={BASE_COLOR[comp[i]]} />
            </mesh>
            <mesh position={d.p1}>
              <sphereGeometry args={[0.13, 10, 8]} />
              <meshStandardMaterial color="#475569" />
            </mesh>
            <mesh position={d.p2}>
              <sphereGeometry args={[0.13, 10, 8]} />
              <meshStandardMaterial color="#475569" />
            </mesh>
          </group>
        );
      })}
      {n > 0 && (
        <>
          <TextSprite text="5′" position={[data[0].p1.x * 1.4, data[0].p1.y - 0.4, data[0].p1.z * 1.4]} height={0.32} />
          <TextSprite text="3′" position={[data[n - 1].p1.x * 1.4, data[n - 1].p1.y + 0.4, data[n - 1].p1.z * 1.4]} height={0.32} />
        </>
      )}
    </group>
  );
}
