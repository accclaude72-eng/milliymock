"use client";

/*
 * ATLAS CHEM equipment library — procedural models built to real dimensions (metres), origin at
 * the base of each object (worktop level for benchtop items). Glass uses the thick-walled lathe
 * profiles from glass.tsx; instruments get emissive displays; materials follow the chemistry art
 * direction: porcelain-white housings, brushed stainless, borosilicate glass, cyan accents.
 */

import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { GlassVessel, GlassSurface, LiquidVolume, levelForVolume, type Profile } from "./glass";
import { Display, Label } from "./room-kit";
import type { QualityPreset } from "./lab-runtime";

/* ---------- shared materials ---------- */

export function Steel({ rough = 0.28 }: { rough?: number }) {
  return <meshStandardMaterial color="#c6ccd3" metalness={1} roughness={rough} />;
}
export function Housing({ color = "#eef1f4", rough = 0.42 }: { color?: string; rough?: number }) {
  return <meshPhysicalMaterial color={color} roughness={rough} clearcoat={0.35} clearcoatRoughness={0.4} />;
}
export function Rubber({ color = "#22252b" }: { color?: string }) {
  return <meshStandardMaterial color={color} roughness={0.85} />;
}
/** Large flat glass panels (hood sash, cabinet doors, draft shields): cheap, never milky. */
export function PanelGlass({ opacity = 0.12 }: { opacity?: number }) {
  return <meshPhysicalMaterial color="#eaf6ff" transparent opacity={opacity} roughness={0.04} metalness={0} clearcoat={1} clearcoatRoughness={0.03} envMapIntensity={1.4} depthWrite={false} side={THREE.DoubleSide} />;
}

/* ---------- glass profiles ---------- */

function sphereProfile(R: number, neckR: number, neckLen: number, flatBottom = 0): Profile {
  const pts: Profile = [[0, 0]];
  const a0 = Math.asin(Math.min(1, flatBottom / R));
  const aN = Math.asin(neckR / R);
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + a0 + ((Math.PI - aN - a0) * i) / steps; // from bottom towards the neck
    const r = Math.cos(a) * R;
    const y = R + Math.sin(a) * R - (R - Math.sqrt(R * R - flatBottom * flatBottom));
    pts.push([Math.max(r, i === steps ? neckR : 0.0001), y]);
  }
  const top = pts[pts.length - 1][1];
  pts.push([neckR, top + neckLen]);
  return pts;
}

/** 250 mL round-bottom flask (sphere Ø 85 mm, NS 29/32 neck). */
export const RB_FLASK: Profile = sphereProfile(0.0425, 0.0145, 0.045);
/** 250 mL separatory funnel body (pear shape), stem separate. */
export const SEP_FUNNEL: Profile = [
  [0, 0],
  [0.006, 0.002],
  [0.018, 0.02],
  [0.034, 0.06],
  [0.043, 0.1],
  [0.042, 0.125],
  [0.032, 0.15],
  [0.014, 0.165],
  [0.013, 0.19],
];
/** Ø 75 mm 60° filter funnel cone (stem separate). */
export const FUNNEL: Profile = [
  [0, 0],
  [0.0045, 0.001],
  [0.0375, 0.058],
  [0.0378, 0.062],
];

/* ---------- glassware ---------- */

export function RoundBottomFlask({ q, fill = 0, color = "#cfe6f5" }: { q: QualityPreset; fill?: number; color?: string }) {
  const level = fill > 0 ? levelForVolume(RB_FLASK, 0.0016, fill) : 0;
  return (
    <group>
      <GlassVessel outer={RB_FLASK} t={0.0016} q={q} />
      {fill > 0 && <LiquidVolume outer={RB_FLASK} t={0.0016} level={level} color={color} opacity={0.5} />}
    </group>
  );
}

/** Liebig condenser: inner tube in a water jacket, two hose barbs, cooling-water hoses. */
export function LiebigCondenser({ q, length = 0.3, hoses = true }: { q: QualityPreset; length?: number; hoses?: boolean }) {
  const hoseIn = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.022, 0.04, 0), new THREE.Vector3(0.07, 0.02, 0.02), new THREE.Vector3(0.12, -0.15, 0.05), new THREE.Vector3(0.14, -0.5, 0.06)]), 32, 0.0045, 8), []);
  const hoseOut = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.022, length - 0.04, 0), new THREE.Vector3(0.08, length - 0.02, -0.02), new THREE.Vector3(0.16, length - 0.2, -0.05), new THREE.Vector3(0.2, -0.5, -0.06)]), 40, 0.0045, 8), [length]);
  return (
    <group>
      {/* water jacket */}
      <mesh position={[0, length / 2, 0]} renderOrder={2}>
        <cylinderGeometry args={[0.016, 0.016, length - 0.02, 32, 1, true]} />
        <GlassSurface q={q} thickness={0.002} />
      </mesh>
      {[0.01, length - 0.01].map((y) => (
        <mesh key={y} position={[0, y, 0]} renderOrder={2}>
          <cylinderGeometry args={[0.016, 0.006, 0.012, 24, 1, true]} />
          <GlassSurface q={q} thickness={0.002} />
        </mesh>
      ))}
      {/* inner tube with cooling water shimmer */}
      <mesh position={[0, length / 2, 0]} renderOrder={2}>
        <cylinderGeometry args={[0.0055, 0.0055, length + 0.05, 20, 1, true]} />
        <GlassSurface q={q} thickness={0.0015} />
      </mesh>
      <mesh position={[0, length / 2, 0]}>
        <cylinderGeometry args={[0.0148, 0.0148, length - 0.03, 24, 1, true]} />
        <meshPhysicalMaterial color="#bfe3ff" transparent opacity={0.18} roughness={0.1} depthWrite={false} />
      </mesh>
      {/* hose barbs */}
      {[0.04, length - 0.04].map((y) => (
        <mesh key={y} position={[0.02, y, 0]} rotation={[0, 0, Math.PI / 2]} renderOrder={2}>
          <cylinderGeometry args={[0.0035, 0.0035, 0.018, 12, 1, true]} />
          <GlassSurface q={q} thickness={0.001} />
        </mesh>
      ))}
      {hoses && (
        <>
          <mesh geometry={hoseIn}>
            <Rubber color="#2b5c9e" />
          </mesh>
          <mesh geometry={hoseOut}>
            <Rubber color="#9e2b2b" />
          </mesh>
        </>
      )}
    </group>
  );
}

export function SeparatoryFunnel({ q }: { q: QualityPreset }) {
  return (
    <group>
      <group position={[0, 0.05, 0]}>
        <GlassVessel outer={SEP_FUNNEL} t={0.0014} q={q} />
        {/* two immiscible layers: aqueous below, organic (less dense) above */}
        <LiquidVolume outer={SEP_FUNNEL} t={0.0014} level={0.07} color="#7fb6e6" opacity={0.5} />
        <mesh position={[0, 0.082, 0]}>
          <cylinderGeometry args={[0.0405, 0.0385, 0.022, 32]} />
          <meshPhysicalMaterial color="#f3d27a" transparent opacity={0.45} roughness={0.05} depthWrite={false} />
        </mesh>
        {/* PTFE stopper */}
        <mesh position={[0, 0.198, 0]}>
          <cylinderGeometry args={[0.012, 0.011, 0.02, 16]} />
          <meshStandardMaterial color="#f7f7f5" roughness={0.5} />
        </mesh>
      </group>
      {/* stem + stopcock */}
      <mesh position={[0, 0.025, 0]} renderOrder={2}>
        <cylinderGeometry args={[0.004, 0.0028, 0.055, 12, 1, true]} />
        <GlassSurface q={q} thickness={0.001} />
      </mesh>
      <mesh position={[0, 0.042, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.004, 0.022, 4, 10]} />
        <meshStandardMaterial color="#f7f7f5" roughness={0.45} />
      </mesh>
      <mesh position={[0.016, 0.042, 0]}>
        <boxGeometry args={[0.004, 0.016, 0.006]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.4} />
      </mesh>
    </group>
  );
}

export function Funnel({ q }: { q: QualityPreset }) {
  return (
    <group>
      <mesh position={[0, 0.035, 0]} renderOrder={2}>
        <cylinderGeometry args={[0.0045, 0.0035, 0.07, 12, 1, true]} />
        <GlassSurface q={q} thickness={0.001} />
      </mesh>
      <group position={[0, 0.07, 0]}>
        <GlassVessel outer={FUNNEL} t={0.0012} q={q} segments={48} />
        {/* folded filter paper cone */}
        <mesh position={[0, 0.034, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.033, 0.05, 32, 1, true]} />
          <meshStandardMaterial color="#f8f6ef" roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

export function WatchGlass({ q }: { q: QualityPreset }) {
  const geo = useMemo(() => new THREE.SphereGeometry(0.06, 40, 10, 0, Math.PI * 2, Math.PI - 0.73, 0.73), []);
  return (
    <mesh geometry={geo} position={[0, 0.06, 0]} renderOrder={2}>
      <GlassSurface q={q} thickness={0.0015} />
    </mesh>
  );
}

export function PetriDish({ q, crystals = false }: { q: QualityPreset; crystals?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.0075, 0]} renderOrder={2}>
        <cylinderGeometry args={[0.045, 0.045, 0.015, 48, 1, true]} />
        <GlassSurface q={q} thickness={0.001} />
      </mesh>
      <mesh position={[0, 0.0006, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <circleGeometry args={[0.045, 48]} />
        <GlassSurface q={q} thickness={0.001} />
      </mesh>
      {crystals &&
        Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position={[Math.cos(i * 2.4) * 0.02 * (i % 3), 0.003, Math.sin(i * 2.4) * 0.02 * (i % 3)]} rotation={[0.3 * i, i, 0]}>
            <octahedronGeometry args={[0.0035 + (i % 3) * 0.001, 0]} />
            <meshPhysicalMaterial color="#2f7fd1" roughness={0.1} transmission={0.4} thickness={0.004} />
          </mesh>
        ))}
    </group>
  );
}

export function WashBottle() {
  const nozzle = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.205, 0), new THREE.Vector3(0, 0.24, 0), new THREE.Vector3(0.018, 0.255, 0), new THREE.Vector3(0.05, 0.235, 0)]), 20, 0.0028, 8), []);
  return (
    <group>
      <mesh position={[0, 0.085, 0]} castShadow>
        <cylinderGeometry args={[0.036, 0.038, 0.17, 32]} />
        <meshPhysicalMaterial color="#f4f7f9" transparent opacity={0.82} roughness={0.55} transmission={0.25} thickness={0.01} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.0345, 0.0365, 0.12, 32]} />
        <meshPhysicalMaterial color="#d9ecfb" transparent opacity={0.45} roughness={0.2} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.183, 0]}>
        <cylinderGeometry args={[0.022, 0.036, 0.026, 32]} />
        <meshStandardMaterial color="#f4f7f9" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.198, 0]}>
        <cylinderGeometry args={[0.017, 0.017, 0.016, 24]} />
        <meshStandardMaterial color="#1f6fd1" roughness={0.45} />
      </mesh>
      <mesh geometry={nozzle}>
        <meshStandardMaterial color="#f4f7f9" roughness={0.5} />
      </mesh>
      <Label lines={["H₂O", "distillangan"]} w={0.045} h={0.034} stripe="#1f6fd1" position={[0, 0.09, 0.0385]} />
    </group>
  );
}

export function Spatula() {
  return (
    <group rotation={[0, 0.6, 0]}>
      <mesh position={[0, 0.0025, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.0018, 0.0018, 0.15, 10]} />
        <Steel rough={0.22} />
      </mesh>
      {[-0.078, 0.078].map((x) => (
        <mesh key={x} position={[x, 0.0012, 0]} scale={[1.6, 0.18, 1]}>
          <sphereGeometry args={[0.0062, 14, 8]} />
          <Steel rough={0.22} />
        </mesh>
      ))}
    </group>
  );
}

export function Tray({ w = 0.3, d = 0.22 }: { w?: number; d?: number }) {
  return (
    <group>
      <RoundedBox args={[w, 0.004, d]} radius={0.002} position={[0, 0.002, 0]} receiveShadow>
        <meshStandardMaterial color="#f2f4f6" roughness={0.55} />
      </RoundedBox>
      {(
        [
          [0, d / 2 - 0.003, w, 0.006],
          [0, -d / 2 + 0.003, w, 0.006],
        ] as const
      ).map(([x, z, ww], i) => (
        <mesh key={i} position={[x, 0.012, z]}>
          <boxGeometry args={[ww, 0.02, 0.006]} />
          <meshStandardMaterial color="#e6e9ec" roughness={0.55} />
        </mesh>
      ))}
      {[w / 2 - 0.003, -w / 2 + 0.003].map((x) => (
        <mesh key={x} position={[x, 0.012, 0]}>
          <boxGeometry args={[0.006, 0.02, d]} />
          <meshStandardMaterial color="#e6e9ec" roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

/** Ring stand (rod + iron ring) used for funnels and the separatory funnel. */
export function RingStand({ ringY = 0.2, ringR = 0.035, children }: { ringY?: number; ringR?: number; children?: React.ReactNode }) {
  return (
    <group>
      <RoundedBox args={[0.16, 0.012, 0.11]} radius={0.003} position={[-0.04, 0.006, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#2a2e35" metalness={0.4} roughness={0.5} />
      </RoundedBox>
      <mesh position={[-0.09, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.0055, 0.0055, 0.44, 14]} />
        <Steel />
      </mesh>
      <mesh position={[-0.045, ringY, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.003, 0.003, 0.09, 8]} />
        <Steel />
      </mesh>
      <mesh position={[0, ringY, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[ringR, 0.0028, 8, 40]} />
        <Steel />
      </mesh>
      {children}
    </group>
  );
}

/* ---------- heating ---------- */

export function HeatingMantle({ on = true }: { on?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.07, 0.075, 0.09, 40]} />
        <Housing color="#4a5059" rough={0.6} />
      </mesh>
      {/* glass-fibre bowl */}
      <mesh position={[0, 0.092, 0]} rotation={[Math.PI, 0, 0]}>
        <sphereGeometry args={[0.05, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={on ? "#e9dcc7" : "#ddd6c9"} roughness={1} side={THREE.BackSide} emissive={on ? "#ff6a1a" : "#000000"} emissiveIntensity={on ? 0.08 : 0} />
      </mesh>
      <mesh position={[0, 0.091, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.05, 0.07, 40]} />
        <meshStandardMaterial color="#3d434b" roughness={0.6} />
      </mesh>
      <mesh position={[0.05, 0.04, 0.052]} rotation={[0.25, 0.75, 0]}>
        <boxGeometry args={[0.04, 0.05, 0.012]} />
        <Housing color="#2f343b" />
      </mesh>
      <mesh position={[0.055, 0.04, 0.06]} rotation={[Math.PI / 2 + 0.25, 0, 0]}>
        <cylinderGeometry args={[0.009, 0.009, 0.01, 18]} />
        <meshStandardMaterial color="#111317" roughness={0.4} />
      </mesh>
      <mesh position={[0.038, 0.058, 0.064]}>
        <sphereGeometry args={[0.0025, 10, 8]} />
        <meshBasicMaterial color={on ? [2.4, 0.5, 0.2] : "#552222"} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Reflux set-up: heating mantle, round-bottom flask, Liebig condenser, stand and clamps. */
export function RefluxSetup({ q, boiling = true }: { q: QualityPreset; boiling?: boolean }) {
  return (
    <group>
      <HeatingMantle on={boiling} />
      <group position={[0, 0.05, 0]}>
        <RoundBottomFlask q={q} fill={110} color="#e8d9a8" />
      </group>
      <group position={[0, 0.19, 0]}>
        <LiebigCondenser q={q} length={0.3} />
      </group>
      <RetortRod x={-0.12} h={0.62} />
      {[0.165, 0.38].map((y) => (
        <Clamp key={y} y={y} reach={0.12} />
      ))}
    </group>
  );
}

function RetortRod({ x, h }: { x: number; h: number }) {
  return (
    <group>
      <RoundedBox args={[0.2, 0.012, 0.13]} radius={0.003} position={[x + 0.05, 0.006, -0.02]} castShadow receiveShadow>
        <meshStandardMaterial color="#2a2e35" metalness={0.4} roughness={0.5} />
      </RoundedBox>
      <mesh position={[x, h / 2, -0.02]} castShadow>
        <cylinderGeometry args={[0.0055, 0.0055, h, 14]} />
        <Steel />
      </mesh>
    </group>
  );
}

function Clamp({ y, reach }: { y: number; reach: number }) {
  return (
    <group position={[0, y, 0]}>
      <mesh position={[-reach / 2, 0, -0.01]} rotation={[0, 0.15, Math.PI / 2]}>
        <cylinderGeometry args={[0.0035, 0.0035, reach, 8]} />
        <Steel />
      </mesh>
      <mesh position={[-reach, 0, -0.02]}>
        <boxGeometry args={[0.022, 0.022, 0.022]} />
        <meshStandardMaterial color="#1f2328" metalness={0.5} roughness={0.4} />
      </mesh>
      {[-0.019, 0.019].map((z) => (
        <mesh key={z} position={[0, 0, z]}>
          <boxGeometry args={[0.012, 0.014, 0.006]} />
          <Rubber color="#3b3f46" />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- instruments ---------- */

export function AnalyticalBalance({ reading = "0.0000 g" }: { reading?: string }) {
  return (
    <group>
      {/* base with sloped display */}
      <RoundedBox args={[0.22, 0.07, 0.34]} radius={0.01} smoothness={4} position={[0, 0.035, 0]} castShadow receiveShadow>
        <Housing />
      </RoundedBox>
      <RoundedBox args={[0.2, 0.04, 0.07]} radius={0.008} position={[0, 0.07, 0.13]} rotation={[-0.35, 0, 0]} castShadow>
        <Housing color="#e3e7eb" />
      </RoundedBox>
      <Display w={0.12} h={0.026} lines={[{ text: reading, size: 52, align: "right", color: "#e8fff4" }]} bg="#0a1a14" position={[0, 0.0828, 0.1642]} rotation={[-0.35, 0, 0]} />
      {[-0.07, -0.04, 0.04, 0.07].map((x) => (
        <mesh key={x} position={[x, 0.072, 0.145]} rotation={[-0.35, 0, 0]}>
          <boxGeometry args={[0.018, 0.004, 0.01]} />
          <meshStandardMaterial color="#2e3238" roughness={0.4} />
        </mesh>
      ))}
      {/* draft shield */}
      <group position={[0, 0.07, -0.035]}>
        {(
          [
            [0, 0.11, 0.1, 0.2, 0.004, 0.22],
            [0.098, 0.11, 0, 0.004, 0.22, 0.2],
            [-0.098, 0.11, 0, 0.004, 0.22, 0.2],
            [0, 0.11, -0.1, 0.2, 0.004, 0.22],
          ] as const
        ).map(([x, y, z, w, d, h], i) => (
          <mesh key={i} position={[x, y, z]}>
            <boxGeometry args={[w, h, d]} />
            <PanelGlass opacity={0.14} />
          </mesh>
        ))}
        <mesh position={[0, 0.221, 0]}>
          <boxGeometry args={[0.2, 0.004, 0.2]} />
          <PanelGlass opacity={0.14} />
        </mesh>
        {/* frame edges */}
        {[
          [0.1, 0.1],
          [-0.1, 0.1],
          [0.1, -0.1],
          [-0.1, -0.1],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.11, z]}>
            <boxGeometry args={[0.006, 0.222, 0.006]} />
            <Housing color="#d8dde2" />
          </mesh>
        ))}
        <mesh position={[0, 0.226, 0]}>
          <boxGeometry args={[0.06, 0.008, 0.012]} />
          <Housing color="#bfc5cc" />
        </mesh>
        {/* weighing pan with a weighing boat */}
        <mesh position={[0, 0.012, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.003, 40]} />
          <Steel rough={0.2} />
        </mesh>
        <mesh position={[0, 0.006, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.01, 12]} />
          <Steel />
        </mesh>
      </group>
      {/* level bubble */}
      <mesh position={[0.08, 0.071, -0.15]}>
        <cylinderGeometry args={[0.008, 0.008, 0.003, 20]} />
        <meshPhysicalMaterial color="#a8e6a1" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

const SPECTRUM: [number, number][] = Array.from({ length: 60 }, (_, i) => {
  const x = i / 59;
  // absorbance band of an aqueous Cu²⁺ complex (λmax ≈ 800 nm on a 400–900 nm axis)
  return [x, 0.08 + 0.78 * Math.exp(-(((x - 0.8) / 0.2) ** 2))] as [number, number];
});

export function Spectrophotometer() {
  return (
    <group>
      {/* lower body + raised rear sample compartment */}
      <RoundedBox args={[0.38, 0.09, 0.3]} radius={0.012} smoothness={4} position={[0, 0.045, 0]} castShadow receiveShadow>
        <Housing />
      </RoundedBox>
      <RoundedBox args={[0.38, 0.06, 0.15]} radius={0.01} smoothness={4} position={[0, 0.115, -0.075]} castShadow>
        <Housing />
      </RoundedBox>
      {/* front control panel, tilted up towards the user (front edge lower) */}
      <group position={[0, 0.098, 0.075]} rotation={[0.3, 0, 0]}>
        <RoundedBox args={[0.36, 0.014, 0.14]} radius={0.005} castShadow>
          <Housing color="#e4e8ec" />
        </RoundedBox>
        <Display
          w={0.17}
          h={0.09}
          lines={[
            { text: "λ 800 nm   A 0.742", size: 36 },
            { text: "Cu²⁺ (aq) · 1 cm", size: 26, color: "#8fd7ff", bold: false },
          ]}
          chart={SPECTRUM}
          chartColor="#4fc3ff"
          bg="#06121c"
          position={[-0.07, 0.0075, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[0.07 + (i % 4) * 0.024, 0.009, -0.03 + Math.floor(i / 4) * 0.025]}>
            <boxGeometry args={[0.018, 0.004, 0.016]} />
            <meshStandardMaterial color={i === 11 ? "#22b8cf" : "#3a3f46"} roughness={0.45} />
          </mesh>
        ))}
      </group>
      {/* sample compartment lid with handle */}
      <RoundedBox args={[0.13, 0.012, 0.12]} radius={0.004} position={[0.08, 0.151, -0.075]} castShadow>
        <Housing color="#2f3540" rough={0.35} />
      </RoundedBox>
      <mesh position={[0.08, 0.158, -0.012]}>
        <boxGeometry args={[0.05, 0.005, 0.01]} />
        <Steel />
      </mesh>
      <Label lines={["ATLAS UV-Vis"]} w={0.08} h={0.014} bg="#eef1f4" fg="#3b4552" position={[-0.12, 0.05, 0.1505]} />
      {/* a cuvette rack beside it */}
      <group position={[-0.24, 0, 0.02]}>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.05, 0.024, 0.03]} />
          <meshStandardMaterial color="#f5f6f7" roughness={0.5} />
        </mesh>
        {[-0.014, 0, 0.014].map((x, i) => (
          <mesh key={x} position={[x, 0.04, 0]}>
            <boxGeometry args={[0.0105, 0.045, 0.0105]} />
            <meshPhysicalMaterial color={["#ffffff", "#9ecbf0", "#3b82c4"][i]} transparent opacity={0.6} roughness={0.05} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Centrifuge({ rpm = "4000" }: { rpm?: string }) {
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.15, 0.16, 0.2, 48]} />
        <Housing />
      </mesh>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.145, 0.15, 0.012, 48]} />
        <Housing color="#dfe4e9" />
      </mesh>
      {/* viewing window on the lid */}
      <mesh position={[0, 0.2065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.07, 40]} />
        <meshPhysicalMaterial color="#1b2733" roughness={0.08} clearcoat={1} metalness={0.2} />
      </mesh>
      {/* rotor visible through the window */}
      <mesh position={[0, 0.19, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 0.012, 24]} />
        <Steel rough={0.35} />
      </mesh>
      {/* control panel */}
      <RoundedBox args={[0.16, 0.06, 0.03]} radius={0.006} position={[0, 0.07, 0.15]} rotation={[-0.2, 0, 0]}>
        <Housing color="#2f343b" rough={0.35} />
      </RoundedBox>
      <Display w={0.09} h={0.03} lines={[{ text: `${rpm} min⁻¹`, size: 46, color: "#ffd27a" }]} bg="#1a1206" position={[-0.02, 0.073, 0.1665]} rotation={[-0.2, 0, 0]} />
      <mesh position={[0.058, 0.072, 0.167]} rotation={[Math.PI / 2 - 0.2, 0, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.006, 18]} />
        <meshStandardMaterial color="#22b8cf" roughness={0.35} />
      </mesh>
      <Label lines={["Muvozanat!", "juft joylang"]} w={0.06} h={0.03} stripe="#f6c400" position={[0.1, 0.13, 0.12]} rotation={[0, 0.65, 0]} />
    </group>
  );
}

export function PhMeter({ pH = "7.00", temp = "25.0" }: { pH?: string; temp?: string }) {
  return (
    <group>
      <RoundedBox args={[0.18, 0.06, 0.2]} radius={0.01} position={[0, 0.03, 0]} castShadow receiveShadow>
        <Housing />
      </RoundedBox>
      <Display
        w={0.11}
        h={0.055}
        lines={[
          { text: `${pH} pH`, size: 64, color: "#e9fff6" },
          { text: `${temp} °C  ATC`, size: 30, color: "#7fe0b8", bold: false },
        ]}
        position={[0, 0.0612, 0.02]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      {/* electrode arm */}
      <mesh position={[-0.07, 0.17, -0.06]} castShadow>
        <cylinderGeometry args={[0.005, 0.005, 0.26, 12]} />
        <Steel />
      </mesh>
      <mesh position={[-0.02, 0.27, -0.06]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.006, 0.006, 0.11, 10]} />
        <Housing color="#d4d9de" />
      </mesh>
      <group position={[0.03, 0.27, -0.06]}>
        <mesh position={[0, -0.06, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.12, 14]} />
          <meshStandardMaterial color="#1b1e23" roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.13, 0]}>
          <cylinderGeometry args={[0.0055, 0.006, 0.03, 14]} />
          <meshPhysicalMaterial color="#e7f2fa" transparent opacity={0.45} roughness={0.05} />
        </mesh>
        <mesh position={[0, -0.146, 0]}>
          <sphereGeometry args={[0.0055, 14, 10]} />
          <meshPhysicalMaterial color="#e7f2fa" transparent opacity={0.5} roughness={0.05} />
        </mesh>
      </group>
      {/* calibration buffers pH 4 / 7 / 10 */}
      {[
        ["4.01", "#d23b3b"],
        ["7.00", "#e7b416"],
        ["10.01", "#2f6fd1"],
      ].map(([v, c], i) => (
        <group key={v} position={[0.13 + i * 0.045, 0, 0.04 - i * 0.01]}>
          <mesh position={[0, 0.04, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, 0.08, 20]} />
            <meshPhysicalMaterial color="#f7f9fa" roughness={0.4} transparent opacity={0.9} />
          </mesh>
          <mesh position={[0, 0.088, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.016, 16]} />
            <meshStandardMaterial color={c} roughness={0.45} />
          </mesh>
          <Label lines={["pH", v]} w={0.028} h={0.03} stripe={c} position={[0, 0.04, 0.0182]} />
        </group>
      ))}
    </group>
  );
}

export function ConductivityMeter() {
  return (
    <group>
      <RoundedBox args={[0.08, 0.16, 0.035]} radius={0.01} position={[0, 0.08, 0]} rotation={[-0.35, 0, 0]} castShadow>
        <Housing color="#e3e8ec" />
      </RoundedBox>
      <Display
        w={0.06}
        h={0.045}
        lines={[
          { text: "1413", size: 70, align: "center", color: "#e6f7ff" },
          { text: "µS/cm", size: 34, align: "center", color: "#8fd7ff", bold: false },
        ]}
        bg="#04121b"
        position={[0, 0.119, 0.0062]}
        rotation={[-0.35, 0, 0]}
      />
      <mesh position={[0.06, 0.08, 0.02]}>
        <cylinderGeometry args={[0.006, 0.006, 0.16, 12]} />
        <meshStandardMaterial color="#1b1e23" roughness={0.4} />
      </mesh>
    </group>
  );
}

/* ---------- room fixtures ---------- */

/**
 * Bench-mounted fume hood (1200 × 800 mm work surface), origin at worktop level, centre.
 * Sash raised to the 380 mm working height, airflow monitor, interior light, baffle slots.
 */
export function FumeHood({ children }: { children?: React.ReactNode }) {
  const W = 1.2;
  const D = 0.8;
  const H = 1.5;
  const sashBottom = 0.38;
  return (
    <group>
      {/* base: two cabinets — left one a yellow flammables safety cabinet */}
      <mesh position={[0, -0.46, -0.01]} receiveShadow>
        <boxGeometry args={[W, 0.84, D - 0.06]} />
        <Housing color="#c3ccd4" rough={0.7} />
      </mesh>
      <RoundedBox args={[W / 2 - 0.02, 0.74, 0.02]} radius={0.004} position={[-W / 4, -0.44, D / 2 - 0.03]}>
        <Housing color="#f2c230" rough={0.5} />
      </RoundedBox>
      <RoundedBox args={[W / 2 - 0.02, 0.74, 0.02]} radius={0.004} position={[W / 4, -0.44, D / 2 - 0.03]}>
        <Housing color="#d9e1e8" rough={0.5} />
      </RoundedBox>
      <Label lines={["YONUVCHI", "suyuqliklar"]} w={0.16} h={0.08} bg="#f2c230" fg="#111" position={[-W / 4, -0.3, D / 2 - 0.018]} />
      {[-W / 4 + 0.2, W / 4 - 0.2].map((x) => (
        <mesh key={x} position={[x, -0.12, D / 2 - 0.015]}>
          <boxGeometry args={[0.012, 0.12, 0.012]} />
          <Steel />
        </mesh>
      ))}
      <mesh position={[0, -0.87, D / 2 - 0.06]}>
        <boxGeometry args={[W, 0.06, 0.02]} />
        <meshStandardMaterial color="#3a3f47" roughness={0.6} />
      </mesh>
      {/* epoxy work surface with a raised spill lip */}
      <RoundedBox args={[W, 0.03, D]} radius={0.006} position={[0, -0.015, 0]} receiveShadow>
        <meshPhysicalMaterial color="#1e2227" roughness={0.38} clearcoat={0.5} clearcoatRoughness={0.3} />
      </RoundedBox>
      <mesh position={[0, 0.006, D / 2 - 0.02]}>
        <boxGeometry args={[W - 0.16, 0.012, 0.02]} />
        <meshPhysicalMaterial color="#1e2227" roughness={0.38} clearcoat={0.5} />
      </mesh>
      {/* side posts */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (W / 2 - 0.04), H / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, H, D]} />
          <Housing color="#e9ecef" rough={0.5} />
        </mesh>
      ))}
      {/* interior: back baffle with exhaust slots, liner */}
      <mesh position={[0, H / 2 - 0.05, -D / 2 + 0.03]} receiveShadow>
        <boxGeometry args={[W - 0.16, H - 0.1, 0.02]} />
        <meshStandardMaterial color="#d7dbd9" roughness={0.75} />
      </mesh>
      {[0.12, 0.62, 1.12].map((y) => (
        <mesh key={y} position={[0, y, -D / 2 + 0.042]}>
          <boxGeometry args={[W - 0.3, 0.018, 0.004]} />
          <meshStandardMaterial color="#5b616a" roughness={0.6} />
        </mesh>
      ))}
      {/* canopy and front fascia */}
      <mesh position={[0, H - 0.13, 0]} castShadow>
        <boxGeometry args={[W, 0.26, D]} />
        <Housing color="#e9ecef" rough={0.5} />
      </mesh>
      <mesh position={[0, H - 0.27, -0.03]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W - 0.2, 0.5]} />
        <meshBasicMaterial color={[1.1, 1.1, 1.07]} toneMapped={false} />
      </mesh>
      <pointLight position={[0, H - 0.35, 0]} intensity={0.6} distance={1.6} decay={2} color="#fff8ee" />
      {/* exhaust duct to the ceiling */}
      <mesh position={[0, H + 0.2, -0.1]}>
        <cylinderGeometry args={[0.125, 0.125, 0.4, 32]} />
        <Steel rough={0.4} />
      </mesh>
      {/* sash: stainless frame, safety glass, handle bar */}
      <group position={[0, 0, D / 2 - 0.035]}>
        <mesh position={[0, (sashBottom + H - 0.27) / 2, 0]}>
          <boxGeometry args={[W - 0.18, H - 0.27 - sashBottom, 0.006]} />
          <PanelGlass opacity={0.1} />
        </mesh>
        <mesh position={[0, sashBottom + 0.015, 0.01]}>
          <boxGeometry args={[W - 0.16, 0.03, 0.02]} />
          <Steel rough={0.25} />
        </mesh>
        <mesh position={[0, sashBottom + 0.02, 0.035]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, W - 0.3, 16]} />
          <Steel rough={0.2} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * (W / 2 - 0.09), (sashBottom + H - 0.27) / 2, 0.005]}>
            <boxGeometry args={[0.02, H - 0.27 - sashBottom, 0.02]} />
            <Steel rough={0.25} />
          </mesh>
        ))}
        {/* sash-height marker: maximum safe working opening */}
        <Label lines={["MAKS. 40 cm"]} w={0.1} h={0.02} bg="#f6c400" fg="#111" position={[W / 2 - 0.04, 0.4, 0.012]} />
      </group>
      {/* airflow monitor on the right post */}
      <group position={[W / 2 - 0.04, 1.05, D / 2 + 0.002]}>
        <RoundedBox args={[0.07, 0.11, 0.012]} radius={0.004}>
          <Housing color="#2f343b" rough={0.35} />
        </RoundedBox>
        <Display
          w={0.054}
          h={0.04}
          lines={[
            { text: "0.52", size: 80, align: "center", color: "#7dffb0" },
            { text: "m/s  OK", size: 40, align: "center", color: "#7dffb0", bold: false },
          ]}
          bg="#051a0d"
          position={[0, 0.02, 0.0065]}
        />
        <mesh position={[0, -0.03, 0.007]}>
          <sphereGeometry args={[0.005, 12, 8]} />
          <meshBasicMaterial color={[0.3, 2.2, 0.6]} toneMapped={false} />
        </mesh>
      </group>
      {children}
    </group>
  );
}

/** Wall cabinet with four glazed doors and glassware on two shelves; LED strip underneath. */
export function WallCabinet({ w = 1.6, h = 0.62, d = 0.32 }: { w?: number; h?: number; d?: number }) {
  const items = useMemo(() => {
    const out: { x: number; y: number; kind: "beaker" | "flask" | "bottle"; s: number; amber: boolean }[] = [];
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 14; i++) {
        const kinds = ["beaker", "flask", "bottle"] as const;
        out.push({ x: -w / 2 + 0.07 + i * ((w - 0.14) / 13), y: row * (h / 2) + 0.02, kind: kinds[(i + row) % 3], s: 0.8 + ((i * 7 + row) % 4) * 0.12, amber: (i + row * 3) % 5 === 0 });
      }
    return out;
  }, [w, h]);
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <Housing color="#e6eaee" rough={0.6} />
      </mesh>
      {/* interior back + shelf */}
      <mesh position={[0, h / 2, d / 2 - 0.001]}>
        <planeGeometry args={[w - 0.04, h - 0.04]} />
        <meshStandardMaterial color="#f7f8f9" roughness={0.8} />
      </mesh>
      {items.map((it, k) => (
        <group key={k} position={[it.x, it.y + 0.012, d / 2 + 0.06]} scale={it.s}>
          {it.kind === "beaker" && (
            <mesh position={[0, 0.045, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.09, 18, 1, true]} />
              <PanelGlass opacity={0.25} />
            </mesh>
          )}
          {it.kind === "flask" && (
            <mesh position={[0, 0.05, 0]}>
              <coneGeometry args={[0.035, 0.1, 18, 1, true]} />
              <PanelGlass opacity={0.25} />
            </mesh>
          )}
          {it.kind === "bottle" && (
            <>
              <mesh position={[0, 0.05, 0]}>
                <cylinderGeometry args={[0.026, 0.026, 0.1, 16]} />
                <meshPhysicalMaterial color={it.amber ? "#6b3a12" : "#eef5fa"} transparent opacity={it.amber ? 0.9 : 0.5} roughness={0.15} />
              </mesh>
              <mesh position={[0, 0.108, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 0.016, 12]} />
                <meshStandardMaterial color="#1f2328" />
              </mesh>
            </>
          )}
        </group>
      ))}
      {/* shelf */}
      <mesh position={[0, h / 2, d / 2 + 0.06]}>
        <boxGeometry args={[w - 0.04, 0.012, 0.14]} />
        <meshStandardMaterial color="#dfe3e8" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.006, d / 2 + 0.06]}>
        <boxGeometry args={[w - 0.04, 0.012, 0.14]} />
        <meshStandardMaterial color="#dfe3e8" roughness={0.6} />
      </mesh>
      {/* glazed doors with frames and pulls */}
      {[0, 1, 2, 3].map((i) => {
        const dw = w / 4;
        const x = -w / 2 + dw / 2 + i * dw;
        return (
          <group key={i} position={[x, h / 2, d / 2 + 0.145]}>
            <mesh>
              <boxGeometry args={[dw - 0.012, h - 0.012, 0.004]} />
              <PanelGlass opacity={0.14} />
            </mesh>
            {(
              [
                [0, h / 2 - 0.018, dw - 0.012, 0.03],
                [0, -h / 2 + 0.018, dw - 0.012, 0.03],
              ] as const
            ).map(([fx, fy, fw, fh], k) => (
              <mesh key={k} position={[fx, fy, 0]}>
                <boxGeometry args={[fw, fh, 0.016]} />
                <Housing color="#eef1f4" />
              </mesh>
            ))}
            {[-1, 1].map((s) => (
              <mesh key={s} position={[(s * (dw - 0.04)) / 2, 0, 0]}>
                <boxGeometry args={[0.03, h - 0.012, 0.016]} />
                <Housing color="#eef1f4" />
              </mesh>
            ))}
            <mesh position={[(i % 2 ? -1 : 1) * (dw / 2 - 0.045), -h / 2 + 0.07, 0.014]}>
              <boxGeometry args={[0.01, 0.08, 0.01]} />
              <Steel />
            </mesh>
          </group>
        );
      })}
      {/* side panels close the box behind the doors */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2, d / 2 + 0.075]}>
          <boxGeometry args={[0.018, h, 0.15]} />
          <Housing color="#e6eaee" rough={0.6} />
        </mesh>
      ))}
      <mesh position={[0, h, d / 2 + 0.075]}>
        <boxGeometry args={[w, 0.018, 0.15]} />
        <Housing color="#e6eaee" rough={0.6} />
      </mesh>
      {/* under-cabinet LED strip */}
      <mesh position={[0, -0.004, d / 2 + 0.08]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w - 0.1, 0.02]} />
        <meshBasicMaterial color={[1.8, 1.85, 1.9]} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Sink unit with stainless basin, gooseneck faucet and a deck-mounted eyewash. */
export function SinkUnit() {
  const W = 0.9;
  const D = 0.78;
  const goose = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.0, -0.3), new THREE.Vector3(0, 0.3, -0.3), new THREE.Vector3(0, 0.38, -0.22), new THREE.Vector3(0, 0.33, -0.12), new THREE.Vector3(0, 0.26, -0.1)]), 40, 0.011, 12), []);
  const bowl = useMemo(() => new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.012, 0), new THREE.Vector2(0.03, 0.03), new THREE.Vector2(0.034, 0.034)], 24), []);
  return (
    <group>
      {/* cabinet */}
      <mesh position={[0, -0.46, -0.01]} receiveShadow>
        <boxGeometry args={[W, 0.84, D - 0.06]} />
        <Housing color="#c3ccd4" rough={0.7} />
      </mesh>
      {[-W / 4, W / 4].map((x) => (
        <RoundedBox key={x} args={[W / 2 - 0.02, 0.74, 0.02]} radius={0.004} position={[x, -0.44, D / 2 - 0.03]}>
          <Housing color="#d9e1e8" rough={0.5} />
        </RoundedBox>
      ))}
      {/* stainless top around the basin */}
      {(
        [
          [0, -0.3, W, 0.18],
          [0, 0.31, W, 0.16],
          [-0.37, 0, 0.16, 0.44],
          [0.37, 0, 0.16, 0.44],
        ] as const
      ).map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, -0.01, z]} receiveShadow>
          <boxGeometry args={[w, 0.02, d]} />
          <Steel rough={0.32} />
        </mesh>
      ))}
      {/* basin: bottom + four walls */}
      <mesh position={[0, -0.2, 0]} receiveShadow>
        <boxGeometry args={[0.58, 0.01, 0.44]} />
        <Steel rough={0.4} />
      </mesh>
      {(
        [
          [0, -0.105, -0.22, 0.58, 0.19, 0.01],
          [0, -0.105, 0.22, 0.58, 0.19, 0.01],
          [-0.29, -0.105, 0, 0.01, 0.19, 0.44],
          [0.29, -0.105, 0, 0.01, 0.19, 0.44],
        ] as const
      ).map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]}>
          <boxGeometry args={[w, h, d]} />
          <Steel rough={0.4} />
        </mesh>
      ))}
      <mesh position={[0, -0.194, 0.05]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.025, 24]} />
        <meshStandardMaterial color="#5c6168" metalness={1} roughness={0.3} />
      </mesh>
      {/* gooseneck faucet with lever */}
      <mesh geometry={goose} castShadow>
        <Steel rough={0.15} />
      </mesh>
      <mesh position={[0.05, 0.05, -0.3]} rotation={[0, 0, -0.5]}>
        <boxGeometry args={[0.1, 0.012, 0.02]} />
        <Steel rough={0.15} />
      </mesh>
      {/* eyewash: deck mounted, green ABS bowls, push flag */}
      <group position={[0.36, 0, -0.18]}>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.12, 14]} />
          <Steel rough={0.2} />
        </mesh>
        <mesh position={[0, 0.12, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.1, 12]} />
          <Steel rough={0.2} />
        </mesh>
        {[-0.045, 0.045].map((x) => (
          <group key={x} position={[x, 0.125, 0.1]}>
            <mesh geometry={bowl}>
              <meshStandardMaterial color="#1f9d55" roughness={0.45} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0.042, 0]} rotation={[0.3, 0, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.006, 20]} />
              <meshStandardMaterial color="#f2c230" roughness={0.5} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.125, 0.1]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.008, 0.008, 0.09, 10]} />
          <Steel rough={0.2} />
        </mesh>
        <mesh position={[0.07, 0.16, 0.04]} rotation={[0, 0, 0.3]}>
          <boxGeometry args={[0.012, 0.08, 0.05]} />
          <meshStandardMaterial color="#1f9d55" roughness={0.45} />
        </mesh>
      </group>
    </group>
  );
}

/** Plumbed safety shower: floor-to-ceiling pipe, green shower head, pull rod with triangle. Origin at floor. */
export function SafetyShower({ height = 2.3 }: { height?: number }) {
  return (
    <group>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.019, 0.019, height, 16]} />
        <meshStandardMaterial color="#e2c400" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.07, 0.08, 0.02, 24]} />
        <meshStandardMaterial color="#c9ae00" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, height - 0.08, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 0.4, 12]} />
        <meshStandardMaterial color="#e2c400" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, height - 0.15, 0.4]}>
        <coneGeometry args={[0.13, 0.12, 32, 1, true]} />
        <meshStandardMaterial color="#1f9d55" roughness={0.45} side={THREE.DoubleSide} />
      </mesh>
      {/* pull rod + triangle handle */}
      <mesh position={[0.1, height - 0.45, 0.2]}>
        <cylinderGeometry args={[0.005, 0.005, 0.7, 8]} />
        <Steel />
      </mesh>
      <mesh position={[0.1, height - 0.83, 0.2]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.07, 0.008, 6, 3]} />
        <meshStandardMaterial color="#1f9d55" roughness={0.45} />
      </mesh>
      {/* floor marking */}
      <mesh position={[0, 0.002, 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.47, 48]} />
        <meshStandardMaterial color="#1f9d55" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** 5 kg CO₂ extinguisher on a wall bracket. Origin at the bracket. */
export function FireExtinguisher() {
  const hose = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.02, 0.57, 0.05), new THREE.Vector3(0.09, 0.55, 0.07), new THREE.Vector3(0.1, 0.35, 0.08), new THREE.Vector3(0.08, 0.2, 0.08)]), 24, 0.007, 8), []);
  return (
    <group>
      <mesh position={[0, 0.27, 0.07]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 0.5, 32]} />
        <meshPhysicalMaterial color="#c8102e" roughness={0.3} clearcoat={0.8} clearcoatRoughness={0.2} />
      </mesh>
      <mesh position={[0, 0.52, 0.07]}>
        <sphereGeometry args={[0.07, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color="#c8102e" roughness={0.3} clearcoat={0.8} />
      </mesh>
      <mesh position={[0, 0.6, 0.07]}>
        <cylinderGeometry args={[0.018, 0.022, 0.06, 16]} />
        <meshStandardMaterial color="#202227" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.03, 0.635, 0.07]} rotation={[0, 0, -0.2]}>
        <boxGeometry args={[0.1, 0.012, 0.025]} />
        <meshStandardMaterial color="#202227" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh geometry={hose}>
        <Rubber />
      </mesh>
      <mesh position={[0.08, 0.17, 0.08]}>
        <coneGeometry args={[0.03, 0.08, 18, 1, true]} />
        <meshStandardMaterial color="#202227" roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      <Label lines={["CO₂", "5 kg · B, C"]} w={0.08} h={0.09} bg="#ffffff" stripe="#111111" position={[0, 0.3, 0.1405]} />
      {/* bracket */}
      <mesh position={[0, 0.42, 0.005]}>
        <boxGeometry args={[0.06, 0.12, 0.01]} />
        <Steel />
      </mesh>
    </group>
  );
}

export function FirstAidBox() {
  return (
    <group>
      <RoundedBox args={[0.3, 0.22, 0.1]} radius={0.01} position={[0, 0, 0.05]} castShadow>
        <meshPhysicalMaterial color="#008a4b" roughness={0.35} clearcoat={0.5} />
      </RoundedBox>
      <mesh position={[0, 0, 0.101]}>
        <planeGeometry args={[0.03, 0.11]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 0, 0.101]}>
        <planeGeometry args={[0.11, 0.03]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

/** Bench service turret: gas (yellow), water (blue), vacuum (grey) taps and a double socket. */
export function ServiceTurret() {
  return (
    <group>
      <RoundedBox args={[0.24, 0.12, 0.07]} radius={0.01} position={[0, 0.06, 0]} castShadow>
        <Steel rough={0.25} />
      </RoundedBox>
      {[
        ["#f2c230", -0.07],
        ["#2f6fd1", 0],
        ["#8b9097", 0.07],
      ].map(([c, x]) => (
        <group key={c as string} position={[x as number, 0.08, 0.035]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.02]}>
            <cylinderGeometry args={[0.006, 0.006, 0.04, 12]} />
            <Steel rough={0.15} />
          </mesh>
          <mesh position={[0, 0.02, 0.012]}>
            <boxGeometry args={[0.012, 0.03, 0.012]} />
            <meshStandardMaterial color={c as string} roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.006, 0.045]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.004, 0.005, 0.02, 10]} />
            <Steel rough={0.15} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.03, 0.0355]}>
        <planeGeometry args={[0.16, 0.035]} />
        <meshStandardMaterial color="#f4f5f6" roughness={0.5} />
      </mesh>
      {[-0.035, 0.035].map((x) => (
        <mesh key={x} position={[x, 0.03, 0.036]}>
          <circleGeometry args={[0.012, 20]} />
          <meshStandardMaterial color="#d9dcdf" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/** 10 L HDPE chemical waste jerrycan with hazard label. Origin at floor/worktop. */
export function WasteCan({ label = "Kislotali chiqindi", color = "#f4f1e8" }: { label?: string; color?: string }) {
  return (
    <group>
      <RoundedBox args={[0.24, 0.3, 0.17]} radius={0.02} smoothness={4} position={[0, 0.15, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color={color} roughness={0.55} transmission={0.1} thickness={0.01} />
      </RoundedBox>
      <mesh position={[0.07, 0.31, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.03, 20]} />
        <meshStandardMaterial color="#c8102e" roughness={0.45} />
      </mesh>
      <mesh position={[-0.05, 0.315, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.03, 0.009, 8, 16, Math.PI]} />
        <meshPhysicalMaterial color={color} roughness={0.55} />
      </mesh>
      <Label lines={["CHIQINDI", label]} w={0.15} h={0.09} stripe="#f6c400" position={[0, 0.16, 0.0855]} />
    </group>
  );
}
