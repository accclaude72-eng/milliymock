"use client";

import { LabEffects } from "../effects";
/*
 * Schematic 3D human body and brain built from primitives. Educational orientation model only:
 * shapes and positions are simplified (not anatomically exact, not for diagnosis).
 */

import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { LabCanvas, useInterruptFlight } from "../lab-canvas";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { BRAIN_BY_ID, BRAIN_PARTS, ORGAN_BY_ID, SYSTEMS, type BodySystem } from "@/lib/lab/bio/anatomy";
import { TextSprite } from "../apparatus";
import type { QualityPreset } from "../lab-runtime";

type V3 = [number, number, number];

interface Ctx {
  selected: string | null;
  xray: boolean;
}
const ACtx = createContext<Ctx>({ selected: null, xray: false });
const SYS_COLOR = Object.fromEntries(SYSTEMS.map((s) => [s.id, s.color])) as Record<BodySystem, string>;

function Mat({ id, color, opacity = 1 }: { id: string; color?: string; opacity?: number }) {
  const { selected, xray } = useContext(ACtx);
  const on = selected === id;
  const sys = ORGAN_BY_ID[id]?.system;
  const o = xray ? Math.min(opacity, 0.45) : opacity;
  return <meshStandardMaterial color={color ?? (BRAIN_BY_ID[id]?.color || (sys ? SYS_COLOR[sys] : "#ccc"))} emissive={on ? "#ffb020" : "#000"} emissiveIntensity={on ? 0.6 : 0} roughness={0.5} transparent={o < 1} opacity={o} depthWrite={o >= 1} />;
}

/** Tags a subtree with the structure id for picking. */
function Tag({ id, children }: { id: string; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    ref.current?.traverse((o) => (o.userData.part = id));
  });
  return <group ref={ref}>{children}</group>;
}

/** Cylinder between two points. */
function Rod({ a, b, r, id, color, opacity }: { a: V3; b: V3; r: number; id: string; color?: string; opacity?: number }) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const pos = va.clone().add(vb).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const len = dir.length();
  return (
    <mesh position={pos} quaternion={quat}>
      <capsuleGeometry args={[r, Math.max(0.001, len - r * 2), 6, 12]} />
      <Mat id={id} color={color} opacity={opacity} />
    </mesh>
  );
}

function Tube({ pts, r, id, color, closed = false }: { pts: V3[]; r: number; id: string; color?: string; closed?: boolean }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), [pts, closed]);
  return (
    <mesh>
      <tubeGeometry args={[curve, Math.max(24, pts.length * 12), r, 8, closed]} />
      <Mat id={id} color={color} />
    </mesh>
  );
}

function Blob({ p, r, s = [1, 1, 1], rot = [0, 0, 0], id, color, opacity }: { p: V3; r: number; s?: V3; rot?: V3; id: string; color?: string; opacity?: number }) {
  return (
    <mesh position={p} scale={s} rotation={rot}>
      <sphereGeometry args={[r, 28, 20]} />
      <Mat id={id} color={color} opacity={opacity} />
    </mesh>
  );
}

const both = (f: (side: 1 | -1) => React.ReactNode) => (
  <>
    {f(1)}
    {f(-1)}
  </>
);

/** Focus points used to move the camera to a structure. */
export const ORGAN_FOCUS: Record<string, V3> = {
  skull: [0, 1.62, 0], spine: [0, 1.25, -0.06], ribs: [0, 1.28, 0], clavicle: [0, 1.45, 0.04], pelvis: [0, 0.92, 0], humerus: [0.23, 1.27, 0], forearm: [0.28, 0.98, 0], femur: [0.095, 0.68, 0], leg: [0.1, 0.28, 0],
  deltoid: [0.2, 1.42, 0], pectoralis: [0.07, 1.33, 0.08], biceps: [0.235, 1.27, 0.04], abdominals: [0, 1.08, 0.1], diaphragm: [0, 1.15, 0], quadriceps: [0.095, 0.68, 0.05], gastrocnemius: [0.1, 0.3, -0.04],
  brain: [0, 1.65, 0], "spinal-cord": [0, 1.25, -0.06], nerves: [0, 1.0, 0],
  heart: [0.02, 1.27, 0.05], aorta: [0, 1.2, 0], "vena-cava": [-0.03, 1.2, 0], arteries: [0, 1.0, 0], veins: [0, 1.0, 0],
  trachea: [0, 1.44, 0.03], bronchi: [0, 1.35, 0.02], lungs: [0, 1.3, 0.02],
  esophagus: [0, 1.3, -0.02], stomach: [0.07, 1.1, 0.05], liver: [-0.06, 1.13, 0.05], gallbladder: [-0.05, 1.08, 0.09], pancreas: [0.02, 1.06, 0.01], "small-intestine": [0, 0.98, 0.05], "large-intestine": [0, 0.98, 0.04],
  kidneys: [0, 1.05, -0.05], ureters: [0, 0.97, -0.01], bladder: [0, 0.88, 0.06],
  uterus: [0, 0.9, 0.03], ovaries: [0, 0.91, 0.03], testes: [0, 0.8, 0.08], prostate: [0, 0.86, 0.04],
};

export interface AnatomyProps {
  q: QualityPreset;
  visible: Set<BodySystem>;
  skin: number;
  variant: "female" | "male";
  selected: string | null;
  onSelect: (id: string | null) => void;
  section: number;
  xray: boolean;
  labels: boolean;
  resetSignal: number;
  dark: boolean;
}

export default function AnatomyScene(props: AnatomyProps) {
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }} camera={{ position: [0, 1.15, 2.6], fov: 40, near: 0.01, far: 50 }} onPointerMissed={() => props.onSelect(null)}>
      <color attach="background" args={[props.dark ? "#0b1220" : "#eef2f6"]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[2, 4, 3]} intensity={1.5} />
      <directionalLight position={[-3, 2, -2]} intensity={0.5} color="#a8c8ff" />
      <Body {...props} />
      <LabEffects q={props.q} aoRadius={0.08} dark={props.dark} />
    </LabCanvas>
  );
}

/** Global renderer clipping (cross-section view). */
export function setClipping(gl: THREE.WebGLRenderer, planes: THREE.Plane[]) {
  gl.clippingPlanes = planes;
}

function useClipAndFocus(section: number, focus: V3 | null, defaultTarget: V3, resetSignal: number, scaleZ: number, zoomDist: number) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const camGoal = useRef<THREE.Vector3 | null>(null);
  const controls = useRef<OrbitControlsImpl>(null);
  useEffect(() => {
    setClipping(gl, section ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), section * scaleZ)] : []);
    return () => setClipping(gl, []);
  }, [gl, section, scaleZ]);
  useEffect(() => controls.current?.saveState(), []);
  const goal = useRef<THREE.Vector3 | null>(null);
  useInterruptFlight(controls, goal);
  useInterruptFlight(controls, camGoal);
  const focusKey = focus ? focus.join() : "";
  useEffect(() => {
    goal.current = new THREE.Vector3(...(focus ?? defaultTarget));
    const c = controls.current;
    if (focus && c) {
      // fly in: keep the viewing direction, stop zoomDist away from the structure
      const dir = camera.position.clone().sub(c.target).normalize();
      camGoal.current = goal.current.clone().add(dir.multiplyScalar(zoomDist));
    } else camGoal.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);
  useEffect(() => {
    if (resetSignal) {
      controls.current?.reset();
      goal.current = null;
    }
  }, [resetSignal]);
  useFrame(() => {
    const c = controls.current;
    if (!c) return;
    if (camGoal.current) {
      camera.position.lerp(camGoal.current, 0.1);
      if (camera.position.distanceTo(camGoal.current) < 0.002) camGoal.current = null;
    }
    if (goal.current) {
      c.target.lerp(goal.current, 0.12);
      if (c.target.distanceTo(goal.current) < 0.001) goal.current = null;
    }
    if (goal.current || camGoal.current) c.update();
  });
  return controls;
}

function pick(e: ThreeEvent<MouseEvent>, onSelect: (id: string | null) => void, skip: (id: string) => boolean) {
  e.stopPropagation();
  for (const i of e.intersections) {
    let o: THREE.Object3D | null = i.object;
    while (o && !o.userData.part) o = o.parent;
    const id = o?.userData.part as string | undefined;
    if (id && !skip(id) && i.object.visible) return onSelect(id);
  }
  onSelect(null);
}

function Body({ visible, skin, variant, selected, onSelect, section, xray, labels, resetSignal }: AnatomyProps) {
  const controls = useClipAndFocus(section, selected ? (ORGAN_FOCUS[selected] ?? null) : null, [0, 1.0, 0], resetSignal, 0.2, 0.75);
  const show = (s: BodySystem) => visible.has(s);
  return (
    <ACtx.Provider value={{ selected, xray }}>
      <OrbitControls ref={controls} makeDefault target={[0, 1.0, 0]} minDistance={0.25} maxDistance={5} enableDamping />
      <group onClick={(e) => pick(e, onSelect, (id) => id === "skin")}>
        {skin > 0.01 && <Skin opacity={skin} />}
        {show("skeletal") && <Skeleton />}
        {show("muscular") && <Muscles />}
        {show("nervous") && <Nervous />}
        {show("cardiovascular") && <Cardio />}
        {show("respiratory") && <Respiratory />}
        {show("digestive") && <Digestive />}
        {show("urinary") && <Urinary />}
        {show("reproductive") && <Reproductive variant={variant} />}
      </group>
      {labels && selected && ORGAN_FOCUS[selected] && <TextSprite text={ORGAN_BY_ID[selected]?.uz ?? selected} position={[ORGAN_FOCUS[selected][0], ORGAN_FOCUS[selected][1] + 0.08, ORGAN_FOCUS[selected][2] + 0.15]} height={0.04} />}
    </ACtx.Provider>
  );
}

function Skin({ opacity }: { opacity: number }) {
  const m = <meshStandardMaterial color="#e8b896" transparent opacity={opacity * 0.6} depthWrite={false} roughness={0.7} side={THREE.DoubleSide} />;
  const limb = (a: V3, b: V3, r: number, k: string) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    return (
      <mesh key={k} position={va.clone().add(vb).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())}>
        <capsuleGeometry args={[r, d.length(), 6, 16]} />
        {m}
      </mesh>
    );
  };
  return (
    <Tag id="skin">
      <mesh position={[0, 1.63, 0]} scale={[1, 1.15, 1.05]}>
        <sphereGeometry args={[0.1, 32, 24]} />
        {m}
      </mesh>
      {limb([0, 1.47, 0], [0, 1.55, 0], 0.05, "neck")}
      <mesh position={[0, 1.2, 0]} scale={[1, 1, 0.62]}>
        <capsuleGeometry args={[0.17, 0.42, 8, 24]} />
        {m}
      </mesh>
      <mesh position={[0, 0.9, 0]} scale={[1.05, 0.7, 0.68]}>
        <sphereGeometry args={[0.17, 28, 20]} />
        {m}
      </mesh>
      {both((s) => (
        <group key={s}>
          {limb([0.2 * s, 1.42, 0], [0.26 * s, 1.12, 0], 0.048, "ua")}
          {limb([0.26 * s, 1.12, 0], [0.3 * s, 0.85, 0.02], 0.04, "fa")}
          {limb([0.095 * s, 0.86, 0], [0.1 * s, 0.48, 0.01], 0.075, "th")}
          {limb([0.1 * s, 0.48, 0.01], [0.1 * s, 0.08, -0.01], 0.055, "sh")}
          <mesh position={[0.1 * s, 0.03, 0.05]} scale={[0.8, 0.5, 2]}>
            <sphereGeometry args={[0.05, 16, 12]} />
            {m}
          </mesh>
          <mesh position={[0.31 * s, 0.78, 0.02]} scale={[0.6, 1.2, 0.4]}>
            <sphereGeometry args={[0.05, 16, 12]} />
            {m}
          </mesh>
        </group>
      ))}
    </Tag>
  );
}

function Skeleton() {
  const vertebrae = useMemo(() => Array.from({ length: 24 }, (_, i) => [0, 1.52 - i * 0.023, -0.07 + Math.sin((i / 23) * Math.PI * 2) * 0.012] as V3), []);
  return (
    <>
      <Tag id="skull">
        <Blob p={[0, 1.64, -0.005]} r={0.088} s={[0.92, 1.08, 1.12]} id="skull" />
        <Blob p={[0, 1.56, 0.04]} r={0.045} s={[1.2, 0.6, 1]} id="skull" />
      </Tag>
      <Tag id="spine">
        {vertebrae.map((p, i) => (
          <mesh key={i} position={p}>
            <cylinderGeometry args={[0.016, 0.016, 0.016, 10]} />
            <Mat id="spine" />
          </mesh>
        ))}
        <Blob p={[0, 0.94, -0.06]} r={0.035} s={[1, 1.4, 0.6]} id="spine" />
      </Tag>
      <Tag id="ribs">
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[0, 1.4 - i * 0.022, -0.02]} rotation={[Math.PI / 2 + 0.25, 0, 0]} scale={[1, 0.75, 1]}>
            <torusGeometry args={[0.12 + Math.sin((i / 11) * Math.PI) * 0.02, 0.006, 6, 30, Math.PI * (i < 7 ? 1.75 : 1.4)]} />
            <Mat id="ribs" />
          </mesh>
        ))}
        <mesh position={[0, 1.31, 0.095]}>
          <boxGeometry args={[0.03, 0.17, 0.01]} />
          <Mat id="ribs" />
        </mesh>
      </Tag>
      <Tag id="clavicle">{both((s) => <Rod key={s} a={[0.02 * s, 1.45, 0.07]} b={[0.17 * s, 1.47, 0.0]} r={0.009} id="clavicle" />)}</Tag>
      <Tag id="pelvis">
        <mesh position={[0, 0.93, -0.01]} rotation={[Math.PI / 2.3, 0, 0]} scale={[1.3, 1, 0.7]}>
          <torusGeometry args={[0.09, 0.025, 10, 30]} />
          <Mat id="pelvis" />
        </mesh>
      </Tag>
      <Tag id="humerus">{both((s) => <Rod key={s} a={[0.2 * s, 1.41, 0]} b={[0.26 * s, 1.13, 0]} r={0.014} id="humerus" />)}</Tag>
      <Tag id="forearm">
        {both((s) => (
          <group key={s}>
            <Rod a={[0.255 * s, 1.11, 0.01]} b={[0.29 * s, 0.86, 0.03]} r={0.009} id="forearm" />
            <Rod a={[0.27 * s, 1.11, -0.01]} b={[0.305 * s, 0.86, 0.0]} r={0.009} id="forearm" />
          </group>
        ))}
      </Tag>
      <Tag id="femur">{both((s) => <Rod key={s} a={[0.1 * s, 0.87, 0]} b={[0.1 * s, 0.49, 0.01]} r={0.017} id="femur" />)}</Tag>
      <Tag id="leg">
        {both((s) => (
          <group key={s}>
            <Rod a={[0.095 * s, 0.47, 0.01]} b={[0.097 * s, 0.07, 0]} r={0.013} id="leg" />
            <Rod a={[0.12 * s, 0.46, -0.01]} b={[0.118 * s, 0.07, -0.01]} r={0.007} id="leg" />
          </group>
        ))}
      </Tag>
    </>
  );
}

function Muscles() {
  return (
    <>
      <Tag id="deltoid">{both((s) => <Blob key={s} p={[0.205 * s, 1.41, 0]} r={0.05} s={[0.9, 1.1, 1]} id="deltoid" />)}</Tag>
      <Tag id="pectoralis">{both((s) => <Blob key={s} p={[0.07 * s, 1.34, 0.075]} r={0.075} s={[1.1, 0.7, 0.35]} id="pectoralis" />)}</Tag>
      <Tag id="biceps">{both((s) => <Blob key={s} p={[0.235 * s, 1.27, 0.025]} r={0.03} s={[0.9, 2.6, 0.9]} rot={[0, 0, 0.2 * s]} id="biceps" />)}</Tag>
      <Tag id="abdominals">
        <Blob p={[0, 1.07, 0.09]} r={0.09} s={[0.75, 1.5, 0.3]} id="abdominals" />
      </Tag>
      <Tag id="diaphragm">
        <mesh position={[0, 1.13, 0]} scale={[1, 0.5, 0.75]}>
          <sphereGeometry args={[0.14, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Mat id="diaphragm" opacity={0.85} />
        </mesh>
      </Tag>
      <Tag id="quadriceps">{both((s) => <Blob key={s} p={[0.1 * s, 0.68, 0.035]} r={0.05} s={[1, 3.4, 0.9]} id="quadriceps" />)}</Tag>
      <Tag id="gastrocnemius">{both((s) => <Blob key={s} p={[0.1 * s, 0.33, -0.03]} r={0.038} s={[1, 2.8, 1]} id="gastrocnemius" />)}</Tag>
    </>
  );
}

function Nervous() {
  return (
    <>
      <Tag id="brain">
        {both((s) => (
          <Blob key={s} p={[0.035 * s, 1.655, -0.005]} r={0.072} s={[0.55, 0.85, 1.1]} id="brain" />
        ))}
        <Blob p={[0, 1.6, -0.06]} r={0.035} s={[1.4, 0.7, 0.9]} id="brain" color="#e0b84a" />
      </Tag>
      <Tag id="spinal-cord">
        <Tube id="spinal-cord" r={0.0075} pts={[[0, 1.57, -0.04], [0, 1.4, -0.07], [0, 1.2, -0.075], [0, 1.03, -0.065]]} />
      </Tag>
      <Tag id="nerves">
        {both((s) => (
          <group key={s}>
            <Tube id="nerves" r={0.003} pts={[[0, 1.45, -0.06], [0.12 * s, 1.43, -0.02], [0.24 * s, 1.25, 0.01], [0.29 * s, 0.95, 0.03], [0.31 * s, 0.8, 0.03]]} />
            <Tube id="nerves" r={0.0045} pts={[[0, 1.0, -0.06], [0.07 * s, 0.9, -0.05], [0.1 * s, 0.7, -0.04], [0.1 * s, 0.48, -0.02], [0.1 * s, 0.1, -0.02]]} />
          </group>
        ))}
      </Tag>
    </>
  );
}

function Cardio() {
  return (
    <>
      <Tag id="heart">
        <Blob p={[0.02, 1.27, 0.05]} r={0.045} s={[1, 1.15, 0.85]} rot={[0, 0, -0.5]} id="heart" />
      </Tag>
      <Tag id="aorta">
        <Tube id="aorta" r={0.009} pts={[[0.02, 1.3, 0.05], [0.02, 1.37, 0.04], [-0.01, 1.38, 0.0], [-0.005, 1.3, -0.04], [0, 1.1, -0.045], [0, 0.98, -0.03]]} />
        {both((s) => <Tube key={s} id="aorta" r={0.006} pts={[[0, 0.98, -0.03], [0.05 * s, 0.9, 0], [0.09 * s, 0.82, 0.02]]} />)}
      </Tag>
      <Tag id="vena-cava">
        <Tube id="vena-cava" color="#3a6fd6" r={0.009} pts={[[-0.02, 1.42, 0.03], [-0.02, 1.3, 0.04], [-0.025, 1.15, -0.01], [-0.02, 0.98, -0.02]]} />
      </Tag>
      <Tag id="arteries">
        {both((s) => (
          <group key={s}>
            <Tube id="arteries" r={0.004} pts={[[0.01 * s, 1.38, 0.02], [0.03 * s, 1.5, 0.03], [0.04 * s, 1.6, 0.02]]} />
            <Tube id="arteries" r={0.004} pts={[[0, 1.38, 0.0], [0.15 * s, 1.42, 0.0], [0.25 * s, 1.2, 0.02], [0.3 * s, 0.86, 0.04]]} />
            <Tube id="arteries" r={0.005} pts={[[0.09 * s, 0.82, 0.02], [0.1 * s, 0.6, 0.02], [0.1 * s, 0.45, -0.02], [0.1 * s, 0.08, 0.02]]} />
          </group>
        ))}
      </Tag>
      <Tag id="veins">
        {both((s) => (
          <group key={s}>
            <Tube id="veins" color="#3a6fd6" r={0.004} pts={[[-0.02 + 0.01 * s, 1.42, 0.03], [0.05 * s, 1.52, 0.03], [0.055 * s, 1.6, 0.02]]} />
            <Tube id="veins" color="#3a6fd6" r={0.004} pts={[[-0.02, 1.4, 0.02], [0.16 * s, 1.43, 0.02], [0.27 * s, 1.2, 0.04], [0.31 * s, 0.86, 0.05]]} />
            <Tube id="veins" color="#3a6fd6" r={0.005} pts={[[-0.02, 0.98, -0.02], [0.08 * s, 0.82, 0.03], [0.11 * s, 0.6, 0.03], [0.11 * s, 0.08, 0.03]]} />
          </group>
        ))}
      </Tag>
    </>
  );
}

function Respiratory() {
  return (
    <>
      <Tag id="trachea">
        <Tube id="trachea" r={0.009} pts={[[0, 1.52, 0.04], [0, 1.44, 0.035], [0, 1.37, 0.025]]} />
      </Tag>
      <Tag id="bronchi">{both((s) => <Tube key={s} id="bronchi" r={0.006} pts={[[0, 1.37, 0.025], [0.035 * s, 1.34, 0.02], [0.06 * s, 1.31, 0.02]]} />)}</Tag>
      <Tag id="lungs">
        <Blob p={[-0.075, 1.3, 0.015]} r={0.07} s={[1, 1.65, 1]} id="lungs" opacity={0.92} />
        <Blob p={[0.08, 1.3, 0.015]} r={0.064} s={[0.95, 1.6, 1]} id="lungs" opacity={0.92} />
      </Tag>
    </>
  );
}

function Digestive() {
  const small = useMemo(() => {
    const pts: V3[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const a = t * Math.PI * 9;
      pts.push([Math.cos(a) * 0.06 * (0.4 + 0.6 * Math.sin(t * Math.PI)), 1.04 - t * 0.12, 0.05 + Math.sin(a) * 0.03]);
    }
    return pts;
  }, []);
  return (
    <>
      <Tag id="esophagus">
        <Tube id="esophagus" r={0.006} pts={[[0, 1.52, 0.015], [0, 1.35, -0.015], [0.02, 1.2, 0.0], [0.05, 1.13, 0.03]]} />
      </Tag>
      <Tag id="stomach">
        <Blob p={[0.07, 1.1, 0.045]} r={0.05} s={[1.3, 0.85, 0.75]} rot={[0, 0, -0.6]} id="stomach" />
      </Tag>
      <Tag id="liver">
        <Blob p={[-0.06, 1.135, 0.045]} r={0.08} s={[1.45, 0.65, 0.9]} rot={[0, 0, 0.25]} id="liver" color="#8c3b2a" />
      </Tag>
      <Tag id="gallbladder">
        <Blob p={[-0.045, 1.085, 0.095]} r={0.014} s={[0.8, 1.4, 0.8]} id="gallbladder" color="#3e8a46" />
      </Tag>
      <Tag id="pancreas">
        <Blob p={[0.02, 1.06, 0.01]} r={0.025} s={[3, 0.6, 0.7]} rot={[0, 0, 0.15]} id="pancreas" color="#e8b26a" />
      </Tag>
      <Tag id="small-intestine">
        <Tube id="small-intestine" r={0.011} pts={small} color="#e9a07a" />
      </Tag>
      <Tag id="large-intestine">
        <Tube
          id="large-intestine"
          r={0.016}
          color="#c97b4a"
          pts={[
            [-0.1, 0.92, 0.05],
            [-0.11, 1.0, 0.05],
            [-0.09, 1.05, 0.06],
            [0, 1.06, 0.07],
            [0.1, 1.05, 0.06],
            [0.11, 0.98, 0.05],
            [0.08, 0.9, 0.05],
            [0.02, 0.88, 0.03],
          ]}
        />
      </Tag>
    </>
  );
}

function Urinary() {
  return (
    <>
      <Tag id="kidneys">{both((s) => <Blob key={s} p={[0.07 * s, 1.04 + (s < 0 ? -0.01 : 0), -0.055]} r={0.03} s={[0.75, 1.3, 0.55]} rot={[0, 0, -0.25 * s]} id="kidneys" />)}</Tag>
      <Tag id="ureters">{both((s) => <Tube key={s} id="ureters" r={0.003} pts={[[0.06 * s, 1.01, -0.05], [0.05 * s, 0.95, -0.02], [0.02 * s, 0.89, 0.05]]} />)}</Tag>
      <Tag id="bladder">
        <Blob p={[0, 0.875, 0.06]} r={0.032} s={[1.1, 0.9, 1]} id="bladder" color="#e3b14a" />
      </Tag>
    </>
  );
}

function Reproductive({ variant }: { variant: "female" | "male" }) {
  return variant === "female" ? (
    <>
      <Tag id="uterus">
        <Blob p={[0, 0.9, 0.025]} r={0.028} s={[1, 1.3, 0.7]} rot={[0.4, 0, 0]} id="uterus" />
      </Tag>
      <Tag id="ovaries">{both((s) => <Blob key={s} p={[0.055 * s, 0.915, 0.02]} r={0.011} s={[1.4, 1, 1]} id="ovaries" />)}</Tag>
    </>
  ) : (
    <>
      <Tag id="prostate">
        <Blob p={[0, 0.85, 0.04]} r={0.014} id="prostate" />
      </Tag>
      <Tag id="testes">{both((s) => <Blob key={s} p={[0.018 * s, 0.79, 0.075]} r={0.014} s={[0.8, 1.2, 0.8]} id="testes" />)}</Tag>
    </>
  );
}

/* ------------------------------ brain explorer ------------------------------ */

export interface BrainProps {
  q: QualityPreset;
  selected: string | null;
  onSelect: (id: string | null) => void;
  hideLeft: boolean;
  xray: boolean;
  labels: boolean;
  section: number;
  resetSignal: number;
  dark: boolean;
}

export function BrainScene(props: BrainProps) {
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }} camera={{ position: [3.2, 1.2, 2.6], fov: 40 }} onPointerMissed={() => props.onSelect(null)}>
      <color attach="background" args={[props.dark ? "#0b1220" : "#eef2f6"]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 5, 4]} intensity={1.4} />
      <directionalLight position={[-4, -1, -3]} intensity={0.5} color="#a8c8ff" />
      <Brain {...props} />
      <LabEffects q={props.q} aoRadius={0.5} dark={props.dark} />
    </LabCanvas>
  );
}

const LOBES: { id: string; phi: [number, number]; theta: [number, number] }[] = [
  { id: "frontal", phi: [0.35, Math.PI / 2], theta: [0, 2.3] },
  { id: "parietal", phi: [-0.6, 0.35], theta: [0, 1.15] },
  { id: "temporal", phi: [-0.6, 0.35], theta: [1.15, 2.4] },
  { id: "occipital", phi: [-Math.PI / 2, -0.6], theta: [0, 2.3] },
];

const BRAIN_LABELS: Record<string, V3> = {
  frontal: [0, 0.75, 1.05], parietal: [0, 1.05, -0.1], temporal: [1.0, -0.2, 0.2], occipital: [0, 0.4, -1.15], cerebellum: [0, -0.4, -1.25], brainstem: [0, -1.25, -0.35], "corpus-callosum": [0, 0.42, 0], thalamus: [0.3, 0.0, -0.05], hypothalamus: [0, -0.3, 0.35], pituitary: [0, -0.62, 0.45], hippocampus: [0.55, -0.45, -0.1],
};

function Brain({ selected, onSelect, hideLeft, xray, labels, section, resetSignal }: BrainProps) {
  const controls = useClipAndFocus(section, selected ? (BRAIN_LABELS[selected] ?? null) : null, [0, 0, 0], resetSignal, 1.1, 3.2);
  const hemi = (side: 1 | -1) =>
    LOBES.map((l) => {
      const [a, b] = side === 1 ? [Math.PI - l.phi[1], Math.PI - l.phi[0]] : l.phi;
      return (
        <Tag key={`${l.id}${side}`} id={l.id}>
          <mesh position={[0.07 * side, 0.2, 0]} scale={[0.72, 0.78, 1.05]}>
            <sphereGeometry args={[1, 48, 36, a, b - a, l.theta[0], l.theta[1] - l.theta[0]]} />
            <Mat id={l.id} opacity={xray ? 0.3 : 0.96} />
          </mesh>
        </Tag>
      );
    });
  return (
    <ACtx.Provider value={{ selected, xray }}>
      <OrbitControls ref={controls} makeDefault enableDamping minDistance={1.2} maxDistance={8} />
      <group onClick={(e) => pick(e, onSelect, () => false)}>
        {hemi(-1)}
        {!hideLeft && hemi(1)}
        <Tag id="cerebellum">
          <mesh position={[0, -0.45, -0.72]} scale={[1.05, 0.48, 0.55]}>
            <sphereGeometry args={[0.6, 40, 28]} />
            <Mat id="cerebellum" />
          </mesh>
          {[0.18, 0.3, 0.42].map((r) => (
            <mesh key={r} position={[0, -0.45, -0.72]} rotation={[0, Math.PI / 2, 0]} scale={[0.55, 0.5, 1.05]}>
              <torusGeometry args={[r + 0.12, 0.012, 6, 40]} />
              <Mat id="cerebellum" color="#a688e8" />
            </mesh>
          ))}
        </Tag>
        <Tag id="brainstem">
          <mesh position={[0, -0.75, -0.3]} rotation={[0.25, 0, 0]}>
            <cylinderGeometry args={[0.2, 0.12, 0.9, 24]} />
            <Mat id="brainstem" />
          </mesh>
          <mesh position={[0, -0.55, -0.22]} scale={[1, 0.8, 1]}>
            <sphereGeometry args={[0.22, 24, 18]} />
            <Mat id="brainstem" />
          </mesh>
        </Tag>
        <Tag id="corpus-callosum">
          <mesh position={[0, 0.12, -0.05]} rotation={[0, Math.PI / 2, 0]} scale={[1.2, 0.7, 1]}>
            <torusGeometry args={[0.5, 0.06, 10, 40, Math.PI]} />
            <Mat id="corpus-callosum" />
          </mesh>
        </Tag>
        <Tag id="thalamus">{both((s) => <Blob key={s} p={[0.12 * s, -0.02, -0.05]} r={0.14} s={[0.8, 0.7, 1.1]} id="thalamus" />)}</Tag>
        <Tag id="hypothalamus">
          <Blob p={[0, -0.25, 0.15]} r={0.09} s={[1, 0.7, 1]} id="hypothalamus" />
        </Tag>
        <Tag id="pituitary">
          <Blob p={[0, -0.5, 0.25]} r={0.06} id="pituitary" />
          <Rod a={[0, -0.3, 0.18]} b={[0, -0.47, 0.24]} r={0.015} id="pituitary" />
        </Tag>
        <Tag id="hippocampus">{both((s) => <Tube key={s} id="hippocampus" r={0.05} pts={[[0.35 * s, -0.35, 0.25], [0.42 * s, -0.3, 0.0], [0.38 * s, -0.2, -0.25], [0.28 * s, 0.0, -0.35]]} />)}</Tag>
      </group>
      {labels &&
        BRAIN_PARTS.map((b) => (
          <TextSprite key={b.id} text={b.uz.split(" (")[0]} position={BRAIN_LABELS[b.id]} height={selected === b.id ? 0.14 : 0.1} />
        ))}
    </ACtx.Provider>
  );
}
