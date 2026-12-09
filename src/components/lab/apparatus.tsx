"use client";

/*
 * Procedural laboratory apparatus (no external model files): lathe-turned glassware, stands,
 * burners and benchtop devices. Sizes are roughly real-world metres (a 250 mL beaker ≈ 7 cm wide).
 */

import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { prettyFormula } from "@/lib/lab/formula";
import { APPARATUS_BY_ID, FOCUS_RADIUS } from "./catalog";
import type { QualityPreset } from "./lab-runtime";
import { wallProfile, type Profile } from "./glass";

export interface SceneCtx {
  q: QualityPreset;
  selected: string | null;
  select: (id: string | null) => void;
  offsets: Record<string, { dx: number; dz: number; rot: number }>;
  reduced: boolean;
  /** InteractionManager: when set, a selected object can be dragged across the bench */
  startDrag?: (id: string, base: [number, number, number]) => void;
}
export const LabSceneContext = createContext<SceneCtx | null>(null);
export const useScene = () => useContext(LabSceneContext)!;

const v2 = (pts: [number, number][]) => pts.map(([x, y]) => new THREE.Vector2(x, y));

/* ---------- materials ---------- */

export function GlassMaterial({ tint = "#ffffff" }: { tint?: string }) {
  const { q } = useScene();
  if (q.transmission) {
    return <meshPhysicalMaterial color={tint} transmission={1} roughness={0.03} thickness={0.003} ior={1.474} metalness={0} specularIntensity={1} attenuationColor="#d9f1ea" attenuationDistance={0.35} clearcoat={1} clearcoatRoughness={0.02} side={THREE.FrontSide} envMapIntensity={1.2} />;
  }
  // closed thick-walled geometry: front faces only, otherwise four stacked transparent surfaces turn milky
  return <meshPhysicalMaterial color={tint === "#ffffff" ? "#f2f8fc" : tint} transparent opacity={0.1} roughness={0.02} metalness={0} clearcoat={1} clearcoatRoughness={0.02} specularIntensity={1} envMapIntensity={1.25} side={THREE.FrontSide} depthWrite={false} />;
}

/** Lathe a closed (thick-walled) glass profile once per shape. */
function useWall(outer: Profile, t: number, segments: number) {
  const geo = useMemo(() => new THREE.LatheGeometry(wallProfile(outer, t), segments), [outer, t, segments]);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

/* ---------- text label (canvas sprite; no extra React roots) ---------- */

export function TextSprite({
  text,
  height = 0.03,
  position,
  spriteRef,
  mono = false,
}: {
  text: string;
  height?: number;
  position?: [number, number, number];
  spriteRef?: React.RefObject<THREE.Sprite | null>;
  mono?: boolean;
}) {
  const made = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    const font = `600 44px ${mono ? "ui-monospace, Menlo, monospace" : "Arial, sans-serif"}`;
    g.font = font;
    const w = Math.ceil(g.measureText(text).width) + 36;
    c.width = w;
    c.height = 68;
    g.font = font;
    g.fillStyle = "rgba(10,14,22,0.82)";
    g.beginPath();
    g.roundRect(0, 0, w, 68, 14);
    g.fill();
    g.fillStyle = "#ffffff";
    g.textBaseline = "middle";
    g.fillText(text, 18, 36);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { tex, aspect: w / 68 };
  }, [text, mono]);
  useEffect(() => () => made?.tex.dispose(), [made]);
  if (!made) return null;
  return (
    <sprite ref={spriteRef} position={position} scale={[height * made.aspect, height, 1]} renderOrder={10}>
      <spriteMaterial map={made.tex} depthTest={false} transparent />
    </sprite>
  );
}

/* ---------- selection wrapper ---------- */

export function Selectable({
  id,
  position,
  rotation = [0, 0, 0],
  label,
  children,
  fixed = false,
  labelY = 0.2,
  ring = 0.064,
  focusR,
  focusUp,
}: {
  id: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  label?: string;
  children: React.ReactNode;
  /** room fixtures and installed instruments: inspectable but not draggable */
  fixed?: boolean;
  /** height of the name tag above the origin (m) */
  labelY?: number;
  /** radius of the selection ring (m) */
  ring?: number;
  /** discovery-mode framing radius (m); defaults to the catalogue value */
  focusR?: number;
  /** 0..1: aim the discovery camera at the upper part of a tall object */
  focusUp?: number;
}) {
  const { selected, select, offsets, startDrag } = useScene();
  const off = fixed ? { dx: 0, dz: 0, rot: 0 } : (offsets[id] ?? { dx: 0, dz: 0, rot: 0 });
  const on = selected === id;
  const base = id.split(":")[0];
  const name = label ?? APPARATUS_BY_ID[base]?.uz ?? id;
  return (
    <group
      // discovery mode finds the object by name and frames it with focusR
      name={`sel:${id}`}
      userData={{ focusR: focusR ?? FOCUS_RADIUS[base] ?? Math.max(0.16, labelY * 0.7), focusUp }}
      position={[position[0] + off.dx, position[1], position[2] + off.dz]}
      rotation={[rotation[0], rotation[1] + off.rot, rotation[2]]}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 4) return; // the pointer moved: it was a drag
        select(on ? null : id);
      }}
      onPointerDown={(e) => {
        if (!on || !startDrag || fixed) return;
        e.stopPropagation();
        startDrag(id, position);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      {children}
      {on && (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0015, 0]}>
            <ringGeometry args={[ring * 0.94, ring * 1.06, 48]} />
            <meshBasicMaterial color="#ffb020" transparent opacity={0.9} />
          </mesh>
          <TextSprite text={name} position={[0, labelY, 0]} height={Math.max(0.022, labelY * 0.06)} />
        </>
      )}
    </group>
  );
}

/* ---------- liquids ---------- */

export function liquidLook(color: string | null) {
  return color ? { color, opacity: 0.78 } : { color: "#cfe6f5", opacity: 0.38 };
}

/** Frustum-shaped liquid body whose height and colour are driven imperatively via the ref. */
export function Liquid({
  bottomR,
  topR,
  height,
  y0 = 0.003,
  meshRef,
  matRef,
  color,
}: {
  bottomR: number;
  topR: number;
  height: number;
  y0?: number;
  meshRef?: React.RefObject<THREE.Mesh | null>;
  matRef?: React.RefObject<THREE.MeshPhysicalMaterial | null>;
  color?: string | null;
}) {
  const look = liquidLook(color ?? null);
  return (
    <mesh ref={meshRef} position={[0, y0 + height / 2, 0]}>
      <cylinderGeometry args={[topR, bottomR, height, 40]} />
      <meshPhysicalMaterial ref={matRef} color={look.color} transparent opacity={look.opacity} roughness={0.1} transmission={0} depthWrite={false} />
    </mesh>
  );
}

/* ---------- glassware ---------- */

// 250 mL Griffin beaker: outer Ø 72 mm, height 96 mm, wall 1.4 mm
const BEAKER: Profile = [
  [0, 0],
  [0.032, 0],
  [0.0355, 0.003],
  [0.036, 0.007],
  [0.036, 0.096],
];

export function BeakerGlass({ scale = 1 }: { scale?: number }) {
  const beaker = useWall(BEAKER, 0.0014, 56);
  return (
    <group scale={scale}>
      <mesh castShadow geometry={beaker}>
        <GlassMaterial />
      </mesh>
      {/* printed white enamel graduations */}
      {[0.024, 0.036, 0.048, 0.06, 0.072, 0.084].map((y, i) => (
        <mesh key={y} position={[0, y, 0.0362]}>
          <boxGeometry args={[i % 2 ? 0.006 : 0.012, 0.0008, 0.0003]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
    </group>
  );
}

const FLASK: Profile = [
  [0, 0],
  [0.039, 0],
  [0.0435, 0.004],
  [0.0435, 0.009],
  [0.015, 0.085],
  [0.015, 0.123],
];
export const flaskRadiusAt = (y: number) => (y < 0.006 ? 0.042 : y > 0.085 ? 0.013 : 0.042 - ((y - 0.006) / 0.079) * 0.029);

export function FlaskGlass() {
  const geo = useWall(FLASK, 0.0015, 56);
  return (
    <mesh castShadow geometry={geo}>
      <GlassMaterial />
    </mesh>
  );
}

// 16 × 150 mm test tube with a hemispherical bottom
const TUBE: Profile = (() => {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push([Math.sin(a) * 0.008, 0.008 - Math.cos(a) * 0.008]);
  }
  pts.push([0.008, 0.15]);
  return pts;
})();

export function TubeGlass() {
  const geo = useWall(TUBE, 0.0009, 32);
  return (
    <mesh castShadow geometry={geo}>
      <GlassMaterial />
    </mesh>
  );
}

const CYL = v2([
  [0, 0.012],
  [0.013, 0.012],
  [0.013, 0.2],
  [0.016, 0.204],
]);
export function GraduatedCylinder() {
  return (
    <group>
      <mesh castShadow position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.03, 0.032, 0.012, 6]} />
        <GlassMaterial />
      </mesh>
      <mesh castShadow>
        <latheGeometry args={[CYL, 28]} />
        <GlassMaterial />
      </mesh>
      <Liquid bottomR={0.012} topR={0.012} height={0.11} y0={0.013} color={null} />
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[0, 0.03 + i * 0.019, 0.0132]}>
          <boxGeometry args={[i % 2 ? 0.005 : 0.01, 0.0009, 0.0004]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
    </group>
  );
}

const VOL = (() => {
  const pts: [number, number][] = [[0, 0.002]];
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 + (i / 12) * Math.PI;
    pts.push([Math.cos(a) * 0.045 + 0.0005, 0.047 + Math.sin(a) * 0.045]);
  }
  pts.push([0.009, 0.1], [0.009, 0.2], [0.011, 0.203]);
  return v2(pts.map(([x, y]) => [Math.max(0, Math.min(x, 0.045)), y] as [number, number]));
})();
export function VolumetricFlask() {
  return (
    <group>
      <mesh castShadow>
        <latheGeometry args={[VOL, 36]} />
        <GlassMaterial />
      </mesh>
      <mesh position={[0, 0.16, 0]}>
        <torusGeometry args={[0.0092, 0.0006, 6, 24]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 0.208, 0]}>
        <cylinderGeometry args={[0.011, 0.011, 0.012, 16]} />
        <meshStandardMaterial color="#2f6fb0" roughness={0.6} />
      </mesh>
    </group>
  );
}

export function Pipette() {
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.0025, 0.0025, 0.26, 10]} />
        <GlassMaterial />
      </mesh>
      <mesh position={[0, -0.02, 0]}>
        <sphereGeometry args={[0.009, 16, 12]} />
        <GlassMaterial />
      </mesh>
    </group>
  );
}

export function Dropper() {
  return (
    <group rotation={[0, 0, Math.PI / 2.2]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.003, 0.0015, 0.07, 10]} />
        <GlassMaterial />
      </mesh>
      <mesh position={[0, 0.045, 0]} castShadow>
        <capsuleGeometry args={[0.006, 0.018, 6, 12]} />
        <meshStandardMaterial color="#c0392b" roughness={0.7} />
      </mesh>
    </group>
  );
}

export function GlassRod({ length = 0.2 }: { length?: number }) {
  return (
    <mesh castShadow>
      <cylinderGeometry args={[0.0028, 0.0028, length, 10]} />
      <GlassMaterial tint="#eef7ff" />
    </mesh>
  );
}

/* ---------- labelled reagent bottle ---------- */

function useLabelTexture(text: string, sub: string, hazard: boolean) {
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 160;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fbfaf5";
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = hazard ? "#e8492f" : "#2f6fb0";
    g.fillRect(0, 0, 256, 22);
    g.fillStyle = "#16130f";
    g.font = "bold 58px Arial, sans-serif";
    g.textAlign = "center";
    g.fillText(prettyFormula(text), 128, 92, 236);
    g.font = "22px Arial, sans-serif";
    g.fillStyle = "#57514a";
    g.fillText(sub.slice(0, 22), 128, 134, 236);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text, sub, hazard]);
  useEffect(() => () => tex?.dispose(), [tex]);
  return tex;
}

export function ReagentBottle({ formula, name, color, solid, hazard = false }: { formula: string; name: string; color: string | null; solid?: boolean; hazard?: boolean }) {
  const tex = useLabelTexture(formula, name, hazard);
  const look = liquidLook(color);
  return (
    <group>
      <mesh castShadow position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.09, 32]} />
        <meshPhysicalMaterial color={solid ? "#5a3a18" : "#e7f2fb"} transparent opacity={solid ? 0.85 : 0.3} roughness={0.08} clearcoat={1} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.055, 24]} />
        <meshStandardMaterial color={solid ? (color ?? "#f4f4f0") : look.color} transparent opacity={solid ? 1 : look.opacity} roughness={solid ? 0.9 : 0.2} />
      </mesh>
      <mesh position={[0, 0.1, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.024, 0.02, 24]} />
        <meshPhysicalMaterial color="#e7f2fb" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.117, 0]} castShadow>
        <cylinderGeometry args={[0.013, 0.013, 0.016, 20]} />
        <meshStandardMaterial color="#1b1b1f" roughness={0.5} />
      </mesh>
      {tex && (
        <mesh position={[0, 0.048, 0]}>
          <cylinderGeometry args={[0.0284, 0.0284, 0.04, 32, 1, true, -0.9, 1.8]} />
          <meshStandardMaterial map={tex} roughness={0.8} />
        </mesh>
      )}
    </group>
  );
}

/* ---------- stands, heating, devices ---------- */

export function Stand({ clampY = 0.16 }: { clampY?: number }) {
  const steel = <meshStandardMaterial color="#8d939b" metalness={0.8} roughness={0.35} />;
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.006, 0]}>
        <boxGeometry args={[0.16, 0.012, 0.11]} />
        <meshStandardMaterial color="#2c2f36" metalness={0.4} roughness={0.6} />
      </mesh>
      <mesh castShadow position={[-0.05, 0.16, 0]}>
        <cylinderGeometry args={[0.005, 0.005, 0.32, 12]} />
        {steel}
      </mesh>
      <mesh castShadow position={[-0.02, clampY, 0]}>
        <boxGeometry args={[0.07, 0.008, 0.012]} />
        {steel}
      </mesh>
      <mesh castShadow position={[-0.05, clampY, 0]}>
        <boxGeometry args={[0.016, 0.02, 0.02]} />
        <meshStandardMaterial color="#3a3d44" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

export function Flame({ color = "#ffb347", size = 1, intensity = 1, wobble = true, brilliance = 1, flicker = 0.1 }: { color?: string; size?: number; intensity?: number; wobble?: boolean; brilliance?: number; flicker?: number }) {
  // HDR colours (> 1) so the bloom pass makes the flame glow; brilliance scales luminance (Mg ≫ CH₄ ≫ H₂)
  const hot = useMemo(() => new THREE.Color(color).multiplyScalar(2.2 * brilliance), [color, brilliance]);
  const core = useMemo(() => new THREE.Color("#ffffff").multiplyScalar(2.6 * brilliance), [brilliance]);
  const outer = useRef<THREE.Mesh>(null);
  const inner = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const f = wobble ? 1 + (Math.sin(t * 17) * 0.6 + Math.sin(t * 7.3) * 0.5 + Math.sin(t * 31.7) * 0.3) * flicker : 1;
    const s = Math.max(0.0001, size * intensity);
    outer.current?.scale.set(s, s * f, s);
    inner.current?.scale.set(s * 0.6, s * f * 0.7, s * 0.6);
    if (light.current) light.current.intensity = 0.06 * intensity * f * brilliance;
  });
  return (
    <group>
      <mesh ref={outer} position={[0, 0.03, 0]}>
        <coneGeometry args={[0.012, 0.06, 18, 1, true]} />
        <meshBasicMaterial color={hot} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={inner} position={[0, 0.022, 0]}>
        <coneGeometry args={[0.008, 0.04, 14, 1, true]} />
        <meshBasicMaterial color={core} transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <pointLight ref={light} color={color} distance={0.35} decay={2} position={[0, 0.05, 0]} />
    </group>
  );
}

export function SpiritLamp({ flame }: { flame: number }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.025, 0]}>
        <sphereGeometry args={[0.035, 24, 16, 0, Math.PI * 2, 0, Math.PI / 1.6]} />
        <GlassMaterial />
      </mesh>
      <mesh position={[0, 0.014, 0]}>
        <cylinderGeometry args={[0.03, 0.032, 0.024, 24]} />
        <meshStandardMaterial color="#9ecbe8" transparent opacity={0.45} />
      </mesh>
      <mesh position={[0, 0.058, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.01, 0.012, 16]} />
        <meshStandardMaterial color="#b08d57" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.067, 0]}>
        <cylinderGeometry args={[0.002, 0.002, 0.008, 8]} />
        <meshStandardMaterial color="#efe3c6" />
      </mesh>
      {flame > 0.01 && (
        <group position={[0, 0.068, 0]}>
          <Flame color="#ffad4d" size={0.8} intensity={flame} />
        </group>
      )}
    </group>
  );
}

export function Burner({ flame, color }: { flame: number; color: string }) {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.035, 0.04, 0.012, 32]} />
        <meshStandardMaterial color="#2c2f36" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh castShadow position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.008, 0.009, 0.1, 20]} />
        <meshStandardMaterial color="#a7adb5" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.03, 0.006]}>
        <torusGeometry args={[0.01, 0.002, 8, 20]} />
        <meshStandardMaterial color="#7a7f87" metalness={0.8} roughness={0.3} />
      </mesh>
      {flame > 0.01 && (
        <group position={[0, 0.11, 0]}>
          <Flame color={color} size={1.5} intensity={flame} />
        </group>
      )}
    </group>
  );
}

export function Thermometer({ columnRef }: { columnRef?: React.RefObject<THREE.Mesh | null> }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.0035, 0.0035, 0.2, 12]} />
        <GlassMaterial />
      </mesh>
      <mesh position={[0, 0.004, 0]}>
        <sphereGeometry args={[0.0045, 12, 10]} />
        <meshStandardMaterial color="#d6332b" />
      </mesh>
      <mesh ref={columnRef} position={[0, 0.004, 0]} scale={[1, 0.45, 1]}>
        <cylinderGeometry args={[0.0013, 0.0013, 0.19, 8]} />
        <meshBasicMaterial color="#d6332b" />
      </mesh>
    </group>
  );
}

export function DigitalScale({ reading = "0.00 g" }: { reading?: string }) {
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "#0e2a1a";
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = "#6dff9e";
    g.font = "bold 40px monospace";
    g.textAlign = "right";
    g.fillText(reading, 240, 46);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [reading]);
  useEffect(() => () => tex?.dispose(), [tex]);
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.014, 0]}>
        <boxGeometry args={[0.16, 0.028, 0.2]} />
        <meshStandardMaterial color="#e9eaec" roughness={0.5} />
      </mesh>
      <mesh castShadow position={[0, 0.031, -0.02]}>
        <cylinderGeometry args={[0.06, 0.06, 0.006, 40]} />
        <meshStandardMaterial color="#c3c8cf" metalness={0.85} roughness={0.25} />
      </mesh>
      {tex && (
        <mesh position={[0, 0.02, 0.1005]}>
          <planeGeometry args={[0.1, 0.022]} />
          <meshBasicMaterial map={tex} />
        </mesh>
      )}
    </group>
  );
}

export function MagneticStirrer() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.02, 0]}>
        <boxGeometry args={[0.14, 0.04, 0.16]} />
        <meshStandardMaterial color="#f1f2f4" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.041, -0.01]}>
        <cylinderGeometry args={[0.055, 0.055, 0.003, 40]} />
        <meshStandardMaterial color="#9aa1aa" metalness={0.6} roughness={0.35} />
      </mesh>
      {[-0.03, 0.03].map((x) => (
        <mesh key={x} position={[x, 0.02, 0.081]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.006, 20]} />
          <meshStandardMaterial color="#2c2f36" />
        </mesh>
      ))}
    </group>
  );
}

export function EvaporatingDish({ fill, fillRef }: { fill?: string | null; fillRef?: React.RefObject<THREE.MeshStandardMaterial | null> }) {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.018, 0]} rotation={[Math.PI, 0, 0]}>
        <sphereGeometry args={[0.045, 32, 12, 0, Math.PI * 2, 0, Math.PI / 3.2]} />
        <meshStandardMaterial color="#f7f5ef" roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      {fill !== undefined && (
        <mesh position={[0, 0.006, 0]} scale={[1, 0.25, 1]}>
          <sphereGeometry args={[0.024, 20, 12]} />
          <meshStandardMaterial ref={fillRef} color={fill ?? "#dddddd"} roughness={0.95} />
        </mesh>
      )}
    </group>
  );
}

export function Tongs() {
  const steel = <meshStandardMaterial color="#9aa0a8" metalness={0.85} roughness={0.3} />;
  return (
    <group rotation={[0, 0, Math.PI / 2]} position={[0, 0.006, 0]}>
      {[-0.006, 0.006].map((z) => (
        <mesh key={z} castShadow position={[0, 0, z]} rotation={[z > 0 ? 0.08 : -0.08, 0, 0]}>
          <boxGeometry args={[0.004, 0.2, 0.004]} />
          {steel}
        </mesh>
      ))}
    </group>
  );
}

export function GasJar() {
  const pts = useMemo(
    () =>
      v2([
        [0, 0.001],
        [0.03, 0.001],
        [0.03, 0.15],
        [0.034, 0.152],
      ]),
    [],
  );
  return (
    <mesh castShadow>
      <latheGeometry args={[pts, 32]} />
      <GlassMaterial />
    </mesh>
  );
}

export function Goggles() {
  return (
    <group position={[0, 0.02, 0]} rotation={[-0.2, 0, 0]}>
      {[-0.032, 0.032].map((x) => (
        <mesh key={x} position={[x, 0, 0]} castShadow>
          <sphereGeometry args={[0.028, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.6]} />
          <meshPhysicalMaterial color="#bfe6ff" transparent opacity={0.45} roughness={0.1} clearcoat={1} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={[0, -0.004, -0.01]}>
        <torusGeometry args={[0.07, 0.004, 8, 32, Math.PI]} />
        <meshStandardMaterial color="#1f2937" roughness={0.8} />
      </mesh>
    </group>
  );
}

export function Gloves() {
  return (
    <group>
      {[-0.03, 0.03].map((x, i) => (
        <group key={x} position={[x, 0.008, 0]} rotation={[0, i ? -0.3 : 0.25, 0]}>
          <mesh castShadow scale={[1, 0.35, 1.6]}>
            <sphereGeometry args={[0.025, 16, 10]} />
            <meshStandardMaterial color="#4f7bd8" roughness={0.8} />
          </mesh>
          {[-0.016, -0.006, 0.004, 0.014].map((fx) => (
            <mesh key={fx} castShadow position={[fx, 0, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.004, 0.02, 4, 8]} />
              <meshStandardMaterial color="#4f7bd8" roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function WasteBin() {
  const tex = useLabelTexture("Chiqindi", "Kimyoviy chiqindilar", true);
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.07, 0.06, 0.18, 32]} />
        <meshStandardMaterial color="#f2c230" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.185, 0]}>
        <cylinderGeometry args={[0.074, 0.074, 0.014, 32]} />
        <meshStandardMaterial color="#2c2f36" roughness={0.6} />
      </mesh>
      {tex && (
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.0662, 0.0662, 0.06, 32, 1, true, -0.7, 1.4]} />
          <meshStandardMaterial map={tex} />
        </mesh>
      )}
    </group>
  );
}

export function TubeRack({ fills }: { fills: (string | null)[] }) {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.05, 0]}>
        <boxGeometry args={[0.2, 0.008, 0.05]} />
        <meshStandardMaterial color="#c9a46c" roughness={0.8} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.004, 0]}>
        <boxGeometry args={[0.2, 0.008, 0.05]} />
        <meshStandardMaterial color="#c9a46c" roughness={0.8} />
      </mesh>
      {[-0.096, 0.096].map((x) => (
        <mesh key={x} castShadow position={[x, 0.027, 0]}>
          <boxGeometry args={[0.008, 0.054, 0.05]} />
          <meshStandardMaterial color="#b48d55" roughness={0.8} />
        </mesh>
      ))}
      {fills.map((c, i) => (
        <group key={i} position={[-0.07 + i * 0.035, 0.008, 0]}>
          <TubeGlass />
          <Liquid bottomR={0.008} topR={0.008} height={0.05} y0={0.002} color={c} />
        </group>
      ))}
    </group>
  );
}

/** Wall shelf with instanced bottles (one draw call for all bottles). */
export function ReagentShelf({ count = 18 }: { count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const palette = ["#6b3b17", "#e9f3fb", "#2b5e2b", "#e9f3fb", "#7a2a1a", "#e9f3fb"];
    for (let i = 0; i < count; i++) {
      const row = i < count / 2 ? 0 : 1;
      const col = i % Math.ceil(count / 2);
      const h = 0.09 + ((i * 37) % 5) * 0.01;
      m.compose(new THREE.Vector3(-0.6 + col * 0.13, row * 0.32 + h / 2 + 0.012, 0), new THREE.Quaternion(), new THREE.Vector3(1, h / 0.1, 1));
      ref.current?.setMatrixAt(i, m);
      ref.current?.setColorAt(i, new THREE.Color(palette[i % palette.length]));
      m.compose(new THREE.Vector3(-0.6 + col * 0.13, row * 0.32 + h + 0.02, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      caps.current?.setMatrixAt(i, m);
    }
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    }
    if (caps.current) caps.current.instanceMatrix.needsUpdate = true;
  }, [count]);
  return (
    <group>
      {[0, 0.32].map((y) => (
        <mesh key={y} receiveShadow castShadow position={[0, y, 0]}>
          <boxGeometry args={[1.3, 0.016, 0.18]} />
          <meshStandardMaterial color="#d8d2c6" roughness={0.7} />
        </mesh>
      ))}
      <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.1, 16]} />
        <meshStandardMaterial roughness={0.25} transparent opacity={0.85} />
      </instancedMesh>
      <instancedMesh ref={caps} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.014, 0.014, 0.02, 12]} />
        <meshStandardMaterial color="#202227" roughness={0.5} />
      </instancedMesh>
    </group>
  );
}

export function Chamber({ children }: { children?: React.ReactNode }) {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.012, 0]}>
        <cylinderGeometry args={[0.08, 0.09, 0.024, 40]} />
        <meshStandardMaterial color="#2c2f36" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <torusGeometry args={[0.07, 0.006, 12, 48]} />
        <meshStandardMaterial color="#58c4ff" emissive="#1d8fd6" emissiveIntensity={0.8} />
      </mesh>
      <mesh castShadow position={[0, 0.15, 0]}>
        <sphereGeometry args={[0.12, 48, 32]} />
        <GlassMaterial tint="#f2fbff" />
      </mesh>
      {children}
    </group>
  );
}
