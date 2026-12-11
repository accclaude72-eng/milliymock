"use client";

import { LabEffects } from "../effects";
import { AutoQuality } from "../auto-quality";
/* 3D biology workbench: microscope, slides, Petri dishes, specimens and models (procedural). */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { LabCanvas, useInterruptFlight } from "../lab-canvas";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { DigitalScale, Dropper, GlassMaterial, LabSceneContext, Pipette, Selectable, TextSprite, TubeRack, type SceneCtx } from "../apparatus";
import type { QualityPreset } from "../lab-runtime";
import { focusGoal, type RoomBounds } from "../discovery";
import { LabEnvironment } from "../lighting";
import { BIO_VIEWS, type BioView } from "./bio-bench-data";
import BioRoom from "./bio-room";

/** walls at x = ±2.7, back wall z = −0.47, ceiling 1.9, floor −0.9 */
const BIO_BOUNDS: RoomBounds = { x: [-2.55, 2.55], y: [-0.75, 1.75], z: [-0.3, 4.8] };


export interface BioBenchProps {
  q: QualityPreset;
  selected: string | null;
  select: (id: string | null) => void;
  resetSignal: number;
  view?: BioView;
  viewNonce?: number;
}

export default function BioBench(props: BioBenchProps) {
  const ctx: SceneCtx = { q: props.q, selected: props.selected, select: props.select, offsets: {}, reduced: false };
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0} shadows={props.q.shadows} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }} camera={{ position: [0, 0.42, 0.75], fov: 40, near: 0.01, far: 20 }} onPointerMissed={() => props.select(null)}>
      <LabSceneContext.Provider value={ctx}>
        <Scene {...props} />
      </LabSceneContext.Provider>
      <LabEffects q={props.q} aoRadius={0.05} />
        <AutoQuality q={props.q} />
    </LabCanvas>
  );
}

function Scene({ q, resetSignal, selected, view, viewNonce }: BioBenchProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  useEffect(() => {
    const k = Math.min(2.1, Math.max(1, 1.45 / aspect));
    camera.position.set(0, 0.36 + 0.2 * (k - 1), 0.75 * k);
    camera.updateProjectionMatrix();
    controls.current?.update();
    controls.current?.saveState();
  }, [aspect, camera]);
  useEffect(() => {
    if (resetSignal) controls.current?.reset();
  }, [resetSignal]);
  // camera presets and discovery-mode framing, animated in useFrame
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useInterruptFlight(controls, goal);
  useEffect(() => {
    if (!view) return;
    const v = BIO_VIEWS[view];
    const k = Math.min(2, Math.max(1, 1.2 / aspect));
    const target = new THREE.Vector3(...v.target);
    goal.current = { pos: new THREE.Vector3(...v.pos).sub(target).multiplyScalar(k).add(target), target };
    // re-run only when the user picks a view, not on resize
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, viewNonce]);
  const scene = useThree((st) => st.scene);
  useEffect(() => {
    if (!selected) return;
    const g = focusGoal(scene, camera as THREE.PerspectiveCamera, selected, BIO_BOUNDS);
    if (g) goal.current = g;
  }, [selected, scene, camera]);
  useFrame(() => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    camera.position.lerp(g.pos, 0.08);
    c.target.lerp(g.target, 0.08);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.002) goal.current = null;
  });
  return (
    <>
      <color attach="background" args={["#e9eee8"]} />
      <fog attach="fog" args={["#e9eee8", 7, 16]} />
      <LabEnvironment preset="bio" q={q} shadows shadowExtent={1.6} />
      <ContactShadows position={[0, 0.0005, -0.06]} scale={[1.8, 0.82]} opacity={0.35} blur={2.4} far={0.5} resolution={512} />
      <OrbitControls ref={controls} makeDefault target={[0, 0.1, 0]} minDistance={0.2} maxDistance={5.6} maxPolarAngle={1.48} enableDamping />
      <BioRoom />

      <Selectable id="microscope" label="Yorug‘lik mikroskopi" position={[0, 0, 0]}>
        <Microscope />
      </Selectable>
      <Selectable id="slides" label="Buyum oynalari" position={[0.17, 0, 0.12]}>
        <Slides />
      </Selectable>
      <Selectable id="petri" label="Petri likopchalari" position={[-0.3, 0, 0.1]}>
        <PetriDishes />
      </Selectable>
      <Selectable id="jars" label="Namunalar idishlari" position={[-0.55, 0, -0.2]}>
        <Jars />
      </Selectable>
      <Selectable id="rack" label="Probirkalar shtativi" position={[0.4, 0, -0.22]}>
        <TubeRack fills={["#f3d5a5", "#cfe6f5", "#e8a0a8", null, "#b9d9a0"]} />
      </Selectable>
      <Selectable id="pipette" label="Pipetka" position={[0.3, 0.004, 0.2]}>
        <Pipette />
      </Selectable>
      <Selectable id="dropper" label="Tomizgich" position={[0.45, 0.004, 0.18]}>
        <Dropper />
      </Selectable>
      <Selectable id="scale" label="Raqamli o‘lchov asbobi" position={[-0.62, 0, 0.12]}>
        <DigitalScale reading="0.00 g" />
      </Selectable>
      <Selectable id="cellmodel" label="Hujayra modeli" position={[-0.28, 0, -0.22]}>
        <CellModel />
      </Selectable>
      <Selectable id="torso" label="Anatomik model" position={[0.66, 0, 0.02]}>
        <Torso />
      </Selectable>
      <Selectable id="screen" label="Interaktiv ekran" position={[0.05, 0, -0.36]}>
        <Screen />
      </Selectable>
    </>
  );
}

function Microscope() {
  const dark = <meshStandardMaterial color="#20242b" metalness={0.4} roughness={0.45} />;
  const white = <meshStandardMaterial color="#f1f1ee" roughness={0.4} />;
  const chrome = <meshStandardMaterial color="#c9ced6" metalness={0.9} roughness={0.2} />;
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.015, -0.01]}>
        <boxGeometry args={[0.13, 0.03, 0.18]} />
        {white}
      </mesh>
      <mesh position={[0, 0.031, 0.03]}>
        <cylinderGeometry args={[0.018, 0.018, 0.004, 24]} />
        <meshStandardMaterial color="#fff6d8" emissive="#fff1b0" emissiveIntensity={0.9} />
      </mesh>
      <mesh castShadow position={[0, 0.13, -0.075]} rotation={[0.12, 0, 0]}>
        <boxGeometry args={[0.05, 0.22, 0.04]} />
        {white}
      </mesh>
      <mesh castShadow position={[0, 0.09, 0.025]}>
        <boxGeometry args={[0.11, 0.008, 0.09]} />
        {dark}
      </mesh>
      <mesh position={[0, 0.0955, 0.03]}>
        <boxGeometry args={[0.075, 0.002, 0.026]} />
        <GlassMaterial />
      </mesh>
      {[-0.03, 0.03].map((x) => (
        <mesh key={x} position={[x, 0.097, 0.01]}>
          <boxGeometry args={[0.006, 0.002, 0.03]} />
          {chrome}
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.19, 0.0]} rotation={[0.5, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.03, 24]} />
        {dark}
      </mesh>
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} castShadow position={[Math.cos(k * 1.57) * 0.014, 0.162, 0.02 + Math.sin(k * 1.57) * 0.014]} rotation={[0.25, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.008, 0.03 + k * 0.004, 14]} />
          {chrome}
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.25, -0.04]} rotation={[-0.6, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.014, 0.11, 18]} />
        {white}
      </mesh>
      <mesh castShadow position={[0, 0.3, -0.075]} rotation={[-0.6, 0, 0]}>
        <cylinderGeometry args={[0.011, 0.011, 0.03, 18]} />
        {dark}
      </mesh>
      {[-0.032, 0.032].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.07, -0.07]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.012, 24]} />
            {dark}
          </mesh>
          <mesh castShadow position={[x * 1.35, 0.07, -0.07]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.009, 0.009, 0.01, 18]} />
            {chrome}
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Slides() {
  return (
    <group>
      {[0, 1, 2, 3].map((k) => (
        <group key={k} position={[0, 0.002 + k * 0.0022, k * 0.004]} rotation={[0, 0.15 * k, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.075, 0.0012, 0.026]} />
            <GlassMaterial />
          </mesh>
          <mesh position={[-0.026, 0.0008, 0]}>
            <boxGeometry args={[0.02, 0.0004, 0.024]} />
            <meshStandardMaterial color={["#ffffff", "#f6d365", "#a1c4fd", "#fbc2eb"][k]} />
          </mesh>
          <mesh position={[0.008, 0.0008, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.0004, 16]} />
            <meshStandardMaterial color={["#c88f3a", "#5c8a3a", "#4a6fb0", "#c0506a"][k]} transparent opacity={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PetriDishes() {
  const colonies = useMemo(() => {
    const out: [number, number, number, string][] = [];
    let s = 3;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let d = 0; d < 3; d++)
      for (let i = 0; i < 14; i++) {
        const a = r() * Math.PI * 2;
        const rr = Math.sqrt(r()) * 0.035;
        out.push([d, Math.cos(a) * rr, Math.sin(a) * rr, ["#f4f1de", "#f2cc8f", "#e07a5f"][d]]);
      }
    return out;
  }, []);
  return (
    <group>
      {[0, 1, 2].map((d) => (
        <group key={d} position={[(d - 1) * 0.1, 0, d === 1 ? -0.04 : 0]}>
          <mesh castShadow position={[0, 0.006, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.012, 40, 1, true]} />
            <GlassMaterial />
          </mesh>
          <mesh position={[0, 0.004, 0]}>
            <cylinderGeometry args={[0.044, 0.044, 0.006, 40]} />
            <meshStandardMaterial color="#e9d8a6" transparent opacity={0.85} roughness={0.3} />
          </mesh>
          {colonies
            .filter((c) => c[0] === d)
            .map((c, i) => (
              <mesh key={i} position={[c[1], 0.0075, c[2]]}>
                <sphereGeometry args={[0.003 + (i % 3) * 0.001, 8, 6]} />
                <meshStandardMaterial color={c[3]} />
              </mesh>
            ))}
        </group>
      ))}
    </group>
  );
}

function Jars() {
  return (
    <group>
      {[0, 1].map((k) => (
        <group key={k} position={[k * 0.09, 0, 0]}>
          <mesh castShadow position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.035, 0.035, 0.12, 32]} />
            <GlassMaterial />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.033, 0.033, 0.095, 32]} />
            <meshStandardMaterial color="#e8c77a" transparent opacity={0.45} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.05, 0]} scale={k ? [0.6, 1.4, 0.25] : [1, 0.7, 0.7]}>
            <sphereGeometry args={[0.018, 16, 12]} />
            <meshStandardMaterial color={k ? "#4f7a3a" : "#c98b6b"} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.125, 0]}>
            <cylinderGeometry args={[0.037, 0.037, 0.012, 32]} />
            <meshStandardMaterial color="#2c2f36" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CellModel() {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.y += dt * 0.4;
  });
  return (
    <group>
      <mesh castShadow position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.03, 0.04, 0.04, 24]} />
        <meshStandardMaterial color="#2c2f36" />
      </mesh>
      <group ref={g} position={[0, 0.1, 0]}>
        <mesh>
          <sphereGeometry args={[0.06, 32, 24, 0, Math.PI * 1.5]} />
          <meshStandardMaterial color="#7cc4ff" transparent opacity={0.5} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[-0.01, 0, 0]}>
          <sphereGeometry args={[0.02, 20, 16]} />
          <meshStandardMaterial color="#8b6fd6" />
        </mesh>
        {[0, 1, 2].map((k) => (
          <mesh key={k} position={[0.03 * Math.cos(k * 2), 0.02 * Math.sin(k * 3), 0.03 * Math.sin(k * 2)]} rotation={[k, k, 0]}>
            <capsuleGeometry args={[0.006, 0.014, 4, 8]} />
            <meshStandardMaterial color="#f08a4b" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Torso() {
  return (
    <group>
      <mesh castShadow position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.04, 0.05, 0.04, 24]} />
        <meshStandardMaterial color="#2c2f36" />
      </mesh>
      <mesh position={[0, 0.13, 0]} scale={[1, 1.5, 0.7]}>
        <capsuleGeometry args={[0.045, 0.06, 8, 20]} />
        <meshStandardMaterial color="#f1c7a6" transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <sphereGeometry args={[0.035, 20, 16]} />
        <meshStandardMaterial color="#f1c7a6" transparent opacity={0.5} />
      </mesh>
      {[-0.022, 0.022].map((x) => (
        <mesh key={x} position={[x, 0.16, 0]} scale={[0.8, 1.4, 0.7]}>
          <sphereGeometry args={[0.02, 16, 12]} />
          <meshStandardMaterial color="#f4a6b4" />
        </mesh>
      ))}
      <mesh position={[0.006, 0.145, 0.01]}>
        <sphereGeometry args={[0.012, 16, 12]} />
        <meshStandardMaterial color="#d62839" />
      </mesh>
      <mesh position={[0.012, 0.1, 0.005]} scale={[1.4, 0.7, 0.8]}>
        <sphereGeometry args={[0.018, 16, 12]} />
        <meshStandardMaterial color="#8c3b2a" />
      </mesh>
    </group>
  );
}

function Screen() {
  return (
    <group>
      <mesh castShadow position={[0, 0.01, 0]}>
        <boxGeometry args={[0.12, 0.02, 0.06]} />
        <meshStandardMaterial color="#2c2f36" />
      </mesh>
      <mesh castShadow position={[0, 0.07, 0]}>
        <boxGeometry args={[0.015, 0.1, 0.015]} />
        <meshStandardMaterial color="#2c2f36" />
      </mesh>
      <mesh castShadow position={[0, 0.16, 0]}>
        <boxGeometry args={[0.34, 0.2, 0.012]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0, 0.16, 0.0065]}>
        <planeGeometry args={[0.32, 0.18]} />
        <meshBasicMaterial color="#0b3b2e" />
      </mesh>
      <TextSprite text="🧬 Biologik tajribalar" position={[0, 0.19, 0.02]} height={0.026} />
      <TextSprite text="12 ta interaktiv model" position={[0, 0.14, 0.02]} height={0.018} />
    </group>
  );
}
