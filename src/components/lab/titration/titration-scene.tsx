"use client";

/* 3D titration rig: 50 mL burette with PTFE stopcock, 250 mL Erlenmeyer flask on a magnetic stirrer, pH meter. */

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { LabCanvas } from "../lab-canvas";
import { ContactShadows, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { prettyFormula } from "@/lib/lab/formula";
import { TextSprite } from "../apparatus";
import { LabEffects } from "../effects";
import { BURETTE_TUBE, ERLENMEYER_250, GlassVessel, LiquidVolume, levelForVolume } from "../glass";
import { LabEnvironment } from "../lighting";
import type { QualityPreset } from "../lab-runtime";

interface Props {
  q: QualityPreset;
  vt: number;
  capacity: number;
  dripping: boolean;
  colour: string | null;
  alpha: number;
  vFlask: number;
  analyte: string;
  titrant: string;
  ca: number;
  ct: number;
  pH: number;
}

const BURETTE_BASE_Y = 0.2; // bottom of the barrel above the bench
const SCALE_TOP = 0.58; // 0 mL mark (from barrel bottom)
const SCALE_BOTTOM = 0.06; // 50 mL mark
const FLASK_X = 0;

export default function TitrationScene(props: Props) {
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0} shadows={props.q.shadows} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }} camera={{ position: [0.26, 0.3, 0.5], fov: 38, near: 0.01, far: 20 }}>
      <color attach="background" args={["#e6ebef"]} />
      <LabEnvironment preset="chem" q={props.q} shadows shadowExtent={0.8} />
      <OrbitControls makeDefault target={[0, 0.2, 0]} enableDamping minDistance={0.2} maxDistance={2} maxPolarAngle={1.5} />
      <Rig {...props} />
      <LabEffects q={props.q} aoRadius={0.04} />
    </LabCanvas>
  );
}

function Rig({ q, vt, capacity, dripping, colour, alpha, vFlask, analyte, titrant, ca, ct, pH }: Props) {
  // burette liquid: the remaining volume sits between the stopcock and the meniscus
  const remaining = capacity - vt;
  const meniscusY = SCALE_BOTTOM + ((SCALE_TOP - SCALE_BOTTOM) * remaining) / capacity;
  const flaskLevel = levelForVolume(ERLENMEYER_250, 0.0016, vFlask);
  const water = "#cfe6f5";
  const liquidColor = colour && alpha > 0.02 ? colour : water;
  const liquidOpacity = 0.38 + alpha * 0.5;
  const stirBar = useRef<THREE.Mesh>(null);
  const drop = useRef<THREE.Mesh>(null);
  useFrame(({ clock }, dt) => {
    if (stirBar.current) stirBar.current.rotation.y += dt * 12;
    if (drop.current) {
      drop.current.visible = dripping;
      const ph = (clock.elapsedTime * 2.2) % 1;
      drop.current.position.y = BURETTE_BASE_Y - 0.035 - ph * (BURETTE_BASE_Y - 0.035 - flaskLevel - 0.04);
    }
  });
  const ticks = useMemo(() => Array.from({ length: capacity + 1 }, (_, i) => i), [capacity]);
  const barX = 0;
  return (
    <group>
      {/* bench: epoxy resin top with bevelled edge on a cabinet */}
      <RoundedBox args={[1.4, 0.04, 0.7]} radius={0.008} smoothness={4} position={[0, -0.02, 0]} receiveShadow>
        <meshPhysicalMaterial color="#20242a" roughness={0.32} clearcoat={0.6} clearcoatRoughness={0.25} />
      </RoundedBox>
      <mesh position={[0, -0.46, 0]}>
        <boxGeometry args={[1.36, 0.84, 0.64]} />
        <meshStandardMaterial color="#d6dbe1" roughness={0.7} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.88, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#c3c9d0" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.6, -0.36]}>
        <planeGeometry args={[4, 2]} />
        <meshStandardMaterial color="#eef1f4" roughness={0.95} />
      </mesh>

      {/* retort stand */}
      <RoundedBox args={[0.22, 0.014, 0.16]} radius={0.004} position={[-0.09, 0.007, -0.05]} castShadow receiveShadow>
        <meshStandardMaterial color="#2a2e35" metalness={0.5} roughness={0.45} />
      </RoundedBox>
      <mesh position={[-0.12, 0.42, -0.05]} castShadow>
        <cylinderGeometry args={[0.0065, 0.0065, 0.84, 20]} />
        <meshStandardMaterial color="#b8bec6" metalness={0.95} roughness={0.22} />
      </mesh>
      {/* burette clamp */}
      <mesh position={[-0.065, 0.62, -0.025]} rotation={[0, 0.4, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.005, 0.005, 0.11, 14]} />
        <meshStandardMaterial color="#b8bec6" metalness={0.95} roughness={0.22} />
      </mesh>
      <RoundedBox args={[0.03, 0.03, 0.03]} radius={0.004} position={[barX, 0.62, 0]} castShadow>
        <meshStandardMaterial color="#1f5fbf" roughness={0.5} />
      </RoundedBox>

      {/* burette */}
      <group position={[barX, BURETTE_BASE_Y, 0]}>
        <GlassVessel outer={BURETTE_TUBE} t={0.0012} q={q} segments={40} />
        <LiquidVolume outer={BURETTE_TUBE} t={0.0012} level={meniscusY} color={water} opacity={0.45} meniscus={0.0012} segments={32} />
        {ticks.map((i) => {
          const y = SCALE_TOP - ((SCALE_TOP - SCALE_BOTTOM) * i) / capacity;
          const long = i % 5 === 0;
          return (
            <mesh key={i} position={[0, y, 0.0062]}>
              <boxGeometry args={[long ? 0.006 : 0.003, 0.0006, 0.0004]} />
              <meshBasicMaterial color="#111827" />
            </mesh>
          );
        })}
        {[0, 10, 20, 30, 40, 50].map((i) => (
          <TextSprite key={i} text={String(i)} position={[0.014, SCALE_TOP - ((SCALE_TOP - SCALE_BOTTOM) * i) / capacity, 0.006]} height={0.011} mono />
        ))}
        {/* stopcock: glass body + PTFE key */}
        <mesh position={[0, -0.012, 0]}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.024, 20]} />
          <meshPhysicalMaterial color="#eaf4fb" transparent opacity={0.3} roughness={0.05} clearcoat={1} depthWrite={false} />
        </mesh>
        <mesh position={[0, -0.014, 0]} rotation={[0, dripping ? 0 : Math.PI / 2, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.0035, 0.022, 6, 12]} />
          <meshStandardMaterial color={dripping ? "#2563eb" : "#1d4ed8"} roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.034, 0]}>
          <cylinderGeometry args={[0.0018, 0.001, 0.022, 12]} />
          <meshPhysicalMaterial color="#eaf4fb" transparent opacity={0.35} roughness={0.05} depthWrite={false} />
        </mesh>
        <TextSprite text={`${prettyFormula(titrant)} · ${ct.toFixed(2).replace(".", ",")} M`} position={[0.06, 0.66, 0]} height={0.016} />
        <TextSprite text={`${vt.toFixed(2).replace(".", ",")} mL sarflandi`} position={[0.06, meniscusY, 0]} height={0.013} mono />
      </group>

      {/* falling drop */}
      <mesh ref={drop} position={[barX, 0.15, 0]} visible={false}>
        <sphereGeometry args={[0.0022, 12, 10]} />
        <meshPhysicalMaterial color="#dcefff" transparent opacity={0.8} roughness={0.02} ior={1.333} />
      </mesh>

      {/* magnetic stirrer */}
      <RoundedBox args={[0.13, 0.035, 0.15]} radius={0.006} position={[FLASK_X, 0.0175, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#f3f4f6" roughness={0.45} />
      </RoundedBox>
      <mesh position={[FLASK_X, 0.0355, -0.008]}>
        <cylinderGeometry args={[0.05, 0.05, 0.002, 48]} />
        <meshStandardMaterial color="#9aa1aa" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[FLASK_X + 0.035, 0.018, 0.0755]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.006, 20]} />
        <meshStandardMaterial color="#111827" />
      </mesh>

      {/* Erlenmeyer flask */}
      <group position={[FLASK_X, 0.0365, -0.008]}>
        <GlassVessel outer={ERLENMEYER_250} t={0.0016} q={q} />
        <LiquidVolume outer={ERLENMEYER_250} t={0.0016} level={flaskLevel} color={liquidColor} opacity={liquidOpacity} />
        <mesh ref={stirBar} position={[0, 0.006, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.0035, 0.018, 6, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>
        <TextSprite text={`${prettyFormula(analyte)} · ${ca.toFixed(2).replace(".", ",")} M`} position={[0.08, 0.06, 0.02]} height={0.014} />
      </group>

      {/* pH meter with probe */}
      <RoundedBox args={[0.12, 0.05, 0.09]} radius={0.008} position={[0.24, 0.025, 0.02]} rotation={[0, -0.4, 0]} castShadow>
        <meshStandardMaterial color="#e5e7eb" roughness={0.45} />
      </RoundedBox>
      <TextSprite text={`pH ${pH.toFixed(2).replace(".", ",")}`} position={[0.24, 0.085, 0.02]} height={0.022} mono />
      <mesh position={[0.02, 0.12, 0.012]} rotation={[0, 0, -0.18]} castShadow>
        <cylinderGeometry args={[0.004, 0.004, 0.2, 14]} />
        <meshStandardMaterial color="#111827" roughness={0.5} />
      </mesh>
      <ContactShadows position={[0, 0.001, 0]} opacity={0.35} scale={1.2} blur={2.2} far={0.6} />
    </group>
  );
}
