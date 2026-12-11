"use client";

/*
 * 3D scenes for the physics lab. Every moving part is driven by the model output and the shared
 * clock (real seconds for real-time experiments), so what you see is the computed motion.
 * Units: metres (mechanics); optics bench uses 1 unit = 1 cm × 0.01.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { LabCanvas, useInterruptFlight } from "../lab-canvas";
import { ContactShadows, OrbitControls, Sky } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { ExpResult } from "@/lib/lab/bio/experiments";
import { GlassMaterial, LabSceneContext, TextSprite, type SceneCtx } from "../apparatus";
import { LabEffects } from "../effects";
import { AutoQuality } from "../auto-quality";
import { focusGoal, type RoomBounds } from "../discovery";
import { LabEnvironment } from "../lighting";
import { PHYS_EQUIPMENT, PHYS_EQUIPMENT_BY_ID } from "@/lib/lab/phys/equipment";
import PhysRoom from "./phys-room";
import { useCanvasTexture } from "../room-kit";
import type { LabClock, QualityPreset } from "../lab-runtime";

/** Rapier (WebAssembly physics engine) — its own chunk, fetched only for the engine experiments. */
const RapierScene = lazy(() => import("./rapier-scenes"));

export interface PhysSceneProps {
  scene: string;
  result: ExpResult;
  params: Record<string, number>;
  clock: LabClock;
  q: QualityPreset;
  dark: boolean;
}

const CAM: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  pendulum: { pos: [0.9, 1.0, 2.2], target: [0, 0.75, 0] },
  spring: { pos: [0.6, 0.7, 1.4], target: [0, 0.55, 0] },
  incline: { pos: [0.4, 1.0, 2.6], target: [0, 0.4, 0] },
  projectile: { pos: [9, 5, 16], target: [9, 3, 0] },
  collision: { pos: [0.2, 0.7, 1.9], target: [0, 0.1, 0] },
  buoyancy: { pos: [0.5, 0.6, 1.1], target: [0, 0.35, 0] },
  circuit: { pos: [0, 0.55, 0.6], target: [0, 0.02, 0] },
  rc: { pos: [0, 0.5, 0.55], target: [0, 0.02, 0] },
  refraction: { pos: [0, 0.6, 0.5], target: [0, 0.02, 0] },
  lens: { pos: [0, 0.2, 0.62], target: [0, 0.1, 0] },
  gas: { pos: [0.4, 0.5, 0.9], target: [0, 0.3, 0] },
  waves: { pos: [0.4, 0.5, 1.6], target: [0.5, 0.3, 0] },
  rolling: { pos: [0.2, 1.05, 2.7], target: [0, 0.2, 0] },
  bounce: { pos: [0.2, 0.75, 1.9], target: [0, 0.5, 0] },
};

/** walls at x = ±3.4, back wall z = −1.1, ceiling 2.0, floor −0.9 */
const PHYS_BOUNDS: RoomBounds = { x: [-3.25, 3.25], y: [-0.75, 1.85], z: [-0.95, 4.4] };

export default function PhysScene(props: PhysSceneProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [home, setHome] = useState(0);
  const ctx: SceneCtx = { q: props.q, selected, select: setSelected, offsets: {}, reduced: false };
  const cam = CAM[props.scene] ?? CAM.pendulum;
  const indoor = props.scene !== "projectile";
  const info = selected ? PHYS_EQUIPMENT_BY_ID[selected] : null;
  return (
    <div className="relative h-full w-full">
      <LabCanvas q={props.q}
        flat={props.q.effects > 0}
        shadows={props.q.shadows}
        gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }}
        camera={{ position: cam.pos, fov: 40, near: 0.01, far: 400 }}
        onPointerMissed={() => setSelected(null)}
      >
        <LabSceneContext.Provider value={ctx}>
          <color attach="background" args={[props.dark ? "#0b1220" : indoor ? "#e4e8ec" : "#cfe3f5"]} />
          {indoor ? (
            <>
              <fog attach="fog" args={[props.dark ? "#0b1220" : "#e4e8ec", 8, 18]} />
              <LabEnvironment preset="phys" q={props.q} shadows shadowExtent={2} />
              <PhysRoom />
            </>
          ) : (
            <>
              <hemisphereLight args={["#ffffff", "#7a8f6a", 0.8]} />
              <directionalLight position={[8, 14, 10]} intensity={1.7} castShadow={props.q.shadows} shadow-mapSize={[props.q.shadowSize, props.q.shadowSize]} shadow-camera-left={-12} shadow-camera-right={30} shadow-camera-top={15} shadow-camera-bottom={-10} shadow-bias={-0.0004} />
            </>
          )}
          <Controls scene={props.scene} selected={selected} home={home} indoor={indoor} />
          <Scene {...props} />
          <LabEffects q={props.q} aoRadius={props.scene === "projectile" ? 1 : 0.06} dark={props.dark} />
        <AutoQuality q={props.q} />
        </LabSceneContext.Provider>
      </LabCanvas>
      {info && (
        <div className="absolute bottom-2 left-2 right-16 z-[6] max-h-[42%] overflow-auto rounded-xl border border-hair bg-card/95 p-2.5 text-xs leading-snug shadow-lg backdrop-blur-sm sm:right-auto sm:max-w-[300px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold">{info.uz}</p>
              <p className="text-xs text-muted">{info.en}</p>
            </div>
            <button className="text-xs text-muted" onClick={() => setSelected(null)} aria-label="Yopish">
              ✕
            </button>
          </div>
          <p className="mt-2">{info.use}</p>
          {info.how && <p className="mt-1.5 text-ink-2">{info.how}</p>}
          {info.units && <p className="mt-1.5 text-xs text-muted">O‘lchov / birlik: {info.units}</p>}
          {info.experiments && <p className="mt-1 text-xs text-muted">Tajribalar: {info.experiments.join(", ")}</p>}
          {info.safety && <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">⚠ {info.safety}</p>}
          <button
            className="btn btn-ghost btn-sm mt-2"
            onClick={() => {
              setSelected(null);
              setHome((n) => n + 1);
            }}
          >
            ⌂ Tajribaga qaytish
          </button>
        </div>
      )}
      {indoor && (
        <select
          className="field absolute right-2 top-2 z-[6] !w-auto max-w-[60%] !py-1 text-xs"
          value={selected ?? ""}
          onChange={(e) => (e.target.value ? setSelected(e.target.value) : (setSelected(null), setHome((n) => n + 1)))}
          aria-label="Xona asboblari"
        >
          <option value="">🔭 Xona asboblari…</option>
          {PHYS_EQUIPMENT.map((e) => (
            <option key={e.id} value={e.id}>
              {e.uz}
            </option>
          ))}
        </select>
      )}
      {indoor && !info && <p className="pointer-events-none absolute bottom-2 left-3 right-16 text-[11px] text-muted">Xonadagi asboblarni bosing yoki yuqoridagi ro‘yxatdan tanlang — kamera yaqinlashadi va ma’lumot chiqadi.</p>}
    </div>
  );
}

function Controls({ scene, selected, home, indoor }: { scene: string; selected: string | null; home: number; indoor: boolean }) {
  const ref = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const sceneObj = useThree((s) => s.scene);
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useInterruptFlight(ref, goal);
  // portrait phones see less horizontally: back the camera off along its view line
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const view = (scene: string) => {
    const c = CAM[scene] ?? CAM.pendulum;
    const k = Math.min(2.2, Math.max(1, 1.25 / aspect));
    const target = new THREE.Vector3(...c.target);
    return { pos: new THREE.Vector3(...c.pos).sub(target).multiplyScalar(k).add(target), target };
  };
  useEffect(() => {
    const v = view(scene);
    camera.position.copy(v.pos);
    ref.current?.target.copy(v.target);
    ref.current?.update();
    // re-frame when the experiment changes, not on every resize (keeps the user's own view)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, camera]);
  // back to the experiment's own view
  useEffect(() => {
    if (!home) return;
    goal.current = view(scene);
    // only when the user asks to go back
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home]);
  // discovery mode: fly to the selected room fixture
  useEffect(() => {
    if (!selected || !indoor) return;
    const g = focusGoal(sceneObj, camera as THREE.PerspectiveCamera, selected, PHYS_BOUNDS);
    if (g) goal.current = g;
  }, [selected, indoor, sceneObj, camera]);
  useFrame(() => {
    const g = goal.current;
    const c = ref.current;
    if (!g || !c) return;
    camera.position.lerp(g.pos, 0.08);
    c.target.lerp(g.target, 0.08);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.002) goal.current = null;
  });
  return <OrbitControls ref={ref} makeDefault enableDamping maxPolarAngle={1.55} maxDistance={indoor ? 6 : 80} />;
}

function Scene(props: PhysSceneProps) {
  switch (props.scene) {
    case "pendulum":
      return <Pendulum {...props} />;
    case "spring":
      return <Spring {...props} />;
    case "incline":
      return <Incline {...props} />;
    case "projectile":
      return <Projectile {...props} />;
    case "collision":
      return <Collision {...props} />;
    case "buoyancy":
      return <Buoyancy {...props} />;
    case "circuit":
      return <Circuit {...props} />;
    case "rc":
      return <RC {...props} />;
    case "refraction":
      return <Refraction {...props} />;
    case "lens":
      return <Lens {...props} />;
    case "gas":
      return <Gas {...props} />;
    case "waves":
      return <Waves {...props} />;
    case "rolling":
    case "bounce":
      return (
        <group>
          <Table />
          <Suspense fallback={<TextSprite text="Fizika dvigateli yuklanmoqda…" position={[0, 0.3, 0]} height={0.05} />}>
            <RapierScene {...props} />
          </Suspense>
        </group>
      );
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ shared */

const steel = <meshStandardMaterial color="#9aa1aa" metalness={0.85} roughness={0.3} />;
const dark = <meshStandardMaterial color="#2b2f36" metalness={0.4} roughness={0.5} />;

function Table({ w = 2.4, d = 1.2 }: { w?: number; d?: number }) {
  return (
    <group>
      <mesh receiveShadow position={[0, -0.02, 0]}>
        <boxGeometry args={[w, 0.04, d]} />
        <meshPhysicalMaterial color="#2c3138" roughness={0.38} clearcoat={0.4} clearcoatRoughness={0.35} />
      </mesh>
      <mesh position={[0, -0.47, 0]}>
        <boxGeometry args={[w - 0.04, 0.86, d - 0.06]} />
        <meshStandardMaterial color="#d9dde2" roughness={0.8} />
      </mesh>
    </group>
  );
}

function StandPole({ h, x = 0, z = -0.1 }: { h: number; x?: number; z?: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh castShadow receiveShadow position={[0, 0.01, 0]}>
        <boxGeometry args={[0.3, 0.02, 0.2]} />
        {dark}
      </mesh>
      <mesh castShadow position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.008, h, 12]} />
        {steel}
      </mesh>
    </group>
  );
}

/** Interpolates a sampled state table [t, ...] at time t. */
function sampleRow(s: number[][], t: number) {
  if (!s.length) return [0];
  if (t <= s[0][0]) return s[0];
  const last = s[s.length - 1];
  if (t >= last[0]) return last;
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  const a = s[lo];
  const b = s[hi];
  const k = (t - a[0]) / (b[0] - a[0] || 1);
  return a.map((v, i) => v + (b[i] - v) * k);
}

/** Text sprite whose content changes over time (re-rendered only on change). */
function LiveText({ clock, text, position, height = 0.04 }: { clock: LabClock; text: (t: number) => string; position: [number, number, number]; height?: number }) {
  const [shown, setShown] = useState(() => text(0));
  // ≤ 10 updates/s: every new text redraws a canvas texture and re-uploads it to the GPU
  const last = useRef(0);
  useFrame(({ clock: c }) => {
    if (c.elapsedTime - last.current < 0.1) return;
    last.current = c.elapsedTime;
    const s = text(clock.t);
    if (s !== shown) setShown(s);
  });
  return <TextSprite text={shown} position={position} height={height} mono />;
}

const f1 = (x: number, d = 1) => x.toFixed(d).replace(".", ",");

function Stopwatch({ clock, position }: { clock: LabClock; position: [number, number, number] }) {
  return <LiveText clock={clock} text={(t) => `⏱ ${f1(t, 2)} s`} position={position} height={0.045} />;
}

function Arrow({ from, dir, length, color }: { from: THREE.Vector3; dir: THREE.Vector3; length: number; color: string }) {
  const obj = useMemo(() => new THREE.ArrowHelper(dir.clone().normalize(), from, Math.max(0.001, length), color, Math.min(0.06, length * 0.3), Math.min(0.035, length * 0.18)), [from, dir, length, color]);
  useEffect(() => () => obj.dispose(), [obj]);
  return <primitive object={obj} />;
}

/* ------------------------------------------------------------------ 1. pendulum */
function Pendulum({ result, clock }: PhysSceneProps) {
  const v = result.viz as { s: number[][]; L: number };
  const pivot = new THREE.Vector3(0, v.L + 0.2, 0);
  const bob = useRef<THREE.Mesh>(null);
  const string = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const [, th] = sampleRow(v.s, clock.t);
    const p = new THREE.Vector3(Math.sin(th) * v.L, -Math.cos(th) * v.L, 0).add(pivot);
    bob.current?.position.copy(p);
    if (string.current) {
      string.current.position.copy(pivot.clone().add(p).multiplyScalar(0.5));
      string.current.rotation.z = th;
    }
  });
  return (
    <group>
      <Table />
      <StandPole h={v.L + 0.3} z={0} x={-0.25} />
      <mesh castShadow position={[-0.125, v.L + 0.2, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.007, 0.007, 0.26, 10]} />
        {steel}
      </mesh>
      <mesh ref={string}>
        <cylinderGeometry args={[0.0012, 0.0012, v.L, 6]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      <mesh ref={bob} castShadow>
        <sphereGeometry args={[0.035, 32, 24]} />
        <meshStandardMaterial color="#b8860b" metalness={0.9} roughness={0.25} />
      </mesh>
      {/* protractor */}
      <mesh position={[0, v.L + 0.2, -0.01]} rotation={[0, 0, Math.PI]}>
        <ringGeometry args={[0.12, 0.16, 48, 1, 0, Math.PI]} />
        <meshStandardMaterial color="#f8fafc" transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
      <LiveText clock={clock} text={(t) => `θ = ${f1((sampleRow(v.s, t)[1] * 180) / Math.PI)}°`} position={[0.35, v.L + 0.25, 0]} />
      <Stopwatch clock={clock} position={[0.35, v.L + 0.15, 0]} />
      <ContactShadows position={[0, 0.001, 0]} opacity={0.35} scale={2} blur={2} far={1.5} />
    </group>
  );
}

/* ------------------------------------------------------------------ 2. spring */
function Spring({ result, clock, params }: PhysSceneProps) {
  const v = result.viz as { s: number[][]; x0: number; m: number };
  const top = 1.0;
  const rest = 0.35;
  const coil = useRef<THREE.Mesh>(null);
  const mass = useRef<THREE.Group>(null);
  const helix = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 400; i++) {
      const t = i / 400;
      pts.push(new THREE.Vector3(Math.cos(t * Math.PI * 2 * 22) * 0.025, -t, Math.sin(t * Math.PI * 2 * 22) * 0.025));
    }
    return new THREE.CatmullRomCurve3(pts);
  }, []);
  useFrame(() => {
    const [, x] = sampleRow(v.s, clock.t);
    const len = rest + x;
    if (coil.current) coil.current.scale.y = len;
    mass.current?.position.set(0, top - len, 0);
  });
  const h = 0.04 + Math.cbrt(v.m) * 0.04;
  return (
    <group>
      <Table />
      <StandPole h={1.15} x={-0.2} z={0} />
      <mesh castShadow position={[-0.1, top, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.007, 0.007, 0.22, 10]} />
        {steel}
      </mesh>
      <group position={[0, top, 0]}>
        <mesh ref={coil}>
          <tubeGeometry args={[helix, 400, 0.0025, 6, false]} />
          {steel}
        </mesh>
      </group>
      <group ref={mass}>
        <mesh castShadow position={[0, -h / 2, 0]}>
          <cylinderGeometry args={[0.035, 0.035, h, 32]} />
          <meshStandardMaterial color="#b08d57" metalness={0.8} roughness={0.3} />
        </mesh>
        <TextSprite text={`${f1(params.m, 2)} kg`} position={[0.08, -h / 2, 0.04]} height={0.03} />
      </group>
      {/* ruler */}
      <mesh position={[0.12, top - rest, -0.02]}>
        <boxGeometry args={[0.04, 0.7, 0.005]} />
        <meshStandardMaterial color="#fef3c7" />
      </mesh>
      {Array.from({ length: 15 }, (_, i) => (
        <mesh key={i} position={[0.11, top - rest + 0.35 - i * 0.05, -0.016]}>
          <boxGeometry args={[i % 2 ? 0.01 : 0.02, 0.002, 0.001]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
      ))}
      <LiveText clock={clock} text={(t) => `x = ${f1(sampleRow(v.s, t)[1] * 100)} cm`} position={[0.3, 0.95, 0]} />
      <Stopwatch clock={clock} position={[0.3, 0.88, 0]} />
    </group>
  );
}

/* ------------------------------------------------------------------ 3. incline */
function Incline({ result, clock }: PhysSceneProps) {
  const v = result.viz as { acc: number; angle: number; stays: boolean };
  const a = (v.angle * Math.PI) / 180;
  const L = 2;
  const wedge = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(-L * Math.cos(a) / 2, 0);
    sh.lineTo(L * Math.cos(a) / 2, 0);
    sh.lineTo(-L * Math.cos(a) / 2, L * Math.sin(a));
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false });
  }, [a]);
  useEffect(() => () => wedge.dispose(), [wedge]);
  const block = useRef<THREE.Group>(null);
  const top = new THREE.Vector3(-L * Math.cos(a) / 2, L * Math.sin(a), 0);
  const down = new THREE.Vector3(Math.cos(a), -Math.sin(a), 0);
  const normal = new THREE.Vector3(Math.sin(a), Math.cos(a), 0);
  useFrame(() => {
    const t = clock.t;
    const s = Math.min(L - 0.12, 0.5 * v.acc * t * t);
    const p = top.clone().addScaledVector(down, s + 0.08).addScaledVector(normal, 0.05);
    block.current?.position.set(p.x, p.y, 0.15);
  });
  return (
    <group>
      <Table w={3} />
      <mesh geometry={wedge} castShadow receiveShadow position={[0, 0, 0]}>
        <meshStandardMaterial color="#c8a26a" roughness={0.6} />
      </mesh>
      <group ref={block} rotation={[0, 0, -a]}>
        <mesh castShadow>
          <boxGeometry args={[0.14, 0.1, 0.12]} />
          <meshStandardMaterial color="#2563eb" roughness={0.5} />
        </mesh>
        <Arrow from={new THREE.Vector3(0, 0, 0.07)} dir={new THREE.Vector3(0, -1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), a)} length={0.25} color="#ef4444" />
        <Arrow from={new THREE.Vector3(0, 0.05, 0.07)} dir={new THREE.Vector3(0, 1, 0)} length={0.25 * Math.cos(a)} color="#22c55e" />
        {!v.stays && <Arrow from={new THREE.Vector3(-0.07, 0, 0.07)} dir={new THREE.Vector3(-1, 0, 0)} length={0.15} color="#f59e0b" />}
      </group>
      <TextSprite text="mg (qizil) · N (yashil) · F_ishq (sariq)" position={[0, L * Math.sin(a) + 0.25, 0.15]} height={0.05} />
      <TextSprite text={`α = ${f1(v.angle)}°`} position={[L * Math.cos(a) / 2 - 0.25, 0.06, 0.32]} height={0.05} />
      <LiveText clock={clock} text={(t) => (v.stays ? "Brusok joyida" : `s = ${f1(Math.min(L, 0.5 * v.acc * t * t), 2)} m · v = ${f1(v.acc * t, 2)} m/s`)} position={[0.6, L * Math.sin(a) + 0.15, 0.15]} height={0.05} />
      <Stopwatch clock={clock} position={[0.6, L * Math.sin(a) + 0.05, 0.15]} />
    </group>
  );
}

/* ------------------------------------------------------------------ 4. projectile */
function Projectile({ result, clock, params }: PhysSceneProps) {
  const v = result.viz as { s: number[][]; range: number; maxH: number };
  const ball = useRef<THREE.Mesh>(null);
  const trail = useMemo(() => new THREE.BufferGeometry(), []);
  const vacuum = (result.charts[0].series[1]?.points ?? []) as [number, number][];
  useEffect(() => () => trail.dispose(), [trail]);
  const k = 18 / Math.max(10, v.range, v.maxH * 1.6, ...vacuum.map((p) => p[0]));
  const a = (params.angle * Math.PI) / 180;
  useFrame(() => {
    const row = sampleRow(v.s, clock.t);
    ball.current?.position.set(row[1] * k, row[2] * k + 0.15, 0);
    const pts = v.s.filter((r) => r[0] <= clock.t).map((r) => new THREE.Vector3(r[1] * k, r[2] * k + 0.15, 0));
    trail.setFromPoints(pts.length > 1 ? pts : [new THREE.Vector3(), new THREE.Vector3()]);
  });
  const ticks = Array.from({ length: 11 }, (_, i) => i);
  // mown stripes, 2 m wide (texture repeats every 4 m)
  const grass = useCanvasTexture("field-grass", 256, 256, (g, w, h) => {
    g.fillStyle = "#5f9e45";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#6cab50";
    g.fillRect(0, 0, w / 2, h);
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = i % 2 ? "rgba(40,80,30,0.18)" : "rgba(150,200,110,0.15)";
      g.fillRect((i * 37) % w, (i * 91) % h, 1, 3);
    }
  }, [40, 22.5]);
  return (
    <group>
      {/* physically based daylight sky (Preetham model) and a mown sports field */}
      <Sky distance={4000} sunPosition={[40, 25, 30]} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.8} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9, 0, 0]} receiveShadow>
        <planeGeometry args={[160, 90]} />
        <meshStandardMaterial map={grass ?? undefined} color="#ffffff" roughness={0.95} />
      </mesh>
      <mesh position={[0, (params.h0 * k) / 2, 0]} castShadow>
        <boxGeometry args={[0.6, Math.max(0.01, params.h0 * k), 0.6]} />
        <meshStandardMaterial color="#9ca3af" />
      </mesh>
      <mesh position={[0, params.h0 * k + 0.15, 0]} rotation={[0, 0, a - Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.12, 0.16, 0.9, 20]} />
        <meshStandardMaterial color="#374151" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh ref={ball} castShadow>
        <sphereGeometry args={[0.18, 24, 18]} />
        <meshStandardMaterial color={params.ball === 4 ? "#1f2937" : params.ball === 3 ? "#fb923c" : "#f8fafc"} roughness={0.4} />
      </mesh>
      <line>
        <primitive object={trail} attach="geometry" />
        <lineBasicMaterial color="#ef4444" />
      </line>
      {vacuum.length > 0 && (
        <line>
          <bufferGeometry onUpdate={(g) => g.setFromPoints(vacuum.map(([x, y]) => new THREE.Vector3(x * k, y * k + 0.15, 0)))} />
          <lineDashedMaterial color="#64748b" dashSize={0.3} gapSize={0.2} />
        </line>
      )}
      {ticks.map((i) => {
        const x = ((Math.max(v.range, ...vacuum.map((p) => p[0])) || 10) * i) / 10;
        return (
          <group key={i}>
            <mesh position={[x * k, 0.01, 0.6]}>
              <boxGeometry args={[0.05, 0.02, 0.4]} />
              <meshBasicMaterial color="#f8fafc" />
            </mesh>
            {i % 2 === 0 && <TextSprite text={`${f1(x, 0)} m`} position={[x * k, 0.3, 1]} height={0.35} />}
          </group>
        );
      })}
      <TextSprite text={`Uzoqlik: ${f1(v.range, 1)} m`} position={[v.range * k, 1.2, 0]} height={0.45} />
      <LiveText clock={clock} text={(t) => { const r = sampleRow(v.s, t); return `x = ${f1(r[1])} m · y = ${f1(r[2])} m · v = ${f1(Math.hypot(r[3], r[4]))} m/s`; }} position={[9, v.maxH * k + 2.4, 0]} height={0.45} />
    </group>
  );
}

/* ------------------------------------------------------------------ 5. collisions */
function Collision({ result, clock }: PhysSceneProps) {
  const v = result.viz as { tc: number; v1: number; v2: number; v1f: number; v2f: number; m1: number; m2: number; gap: number };
  const c1 = useRef<THREE.Group>(null);
  const c2 = useRef<THREE.Group>(null);
  const w1 = 0.08 + v.m1 * 0.04;
  const w2 = 0.08 + v.m2 * 0.04;
  const x1_0 = -0.6;
  const x2_0 = x1_0 + v.gap;
  const pos = (t: number) => {
    if (!Number.isFinite(v.tc) || t < v.tc) return [x1_0 + v.v1 * t, x2_0 + v.v2 * t];
    const a = x1_0 + v.v1 * v.tc;
    const b = x2_0 + v.v2 * v.tc;
    return [a + v.v1f * (t - v.tc), b + v.v2f * (t - v.tc)];
  };
  useFrame(() => {
    const [a, b] = pos(clock.t);
    c1.current?.position.set(Math.max(-1.1, Math.min(1.1, a - w1 / 2)), 0.09, 0);
    c2.current?.position.set(Math.max(-1.1, Math.min(1.1, b + w2 / 2)), 0.09, 0);
  });
  return (
    <group>
      <Table w={2.8} />
      <mesh castShadow receiveShadow position={[0, 0.04, 0]}>
        <boxGeometry args={[2.4, 0.06, 0.08]} />
        <meshStandardMaterial color="#c0c6cf" metalness={0.8} roughness={0.25} />
      </mesh>
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.08, 0]}>
          <boxGeometry args={[0.03, 0.08, 0.14]} />
          {dark}
        </mesh>
      ))}
      {[
        [c1, w1, "#2563eb", "1"],
        [c2, w2, "#dc2626", "2"],
      ].map(([ref, w, col, n]) => (
        <group key={n as string} ref={ref as React.RefObject<THREE.Group>}>
          <mesh castShadow>
            <boxGeometry args={[w as number, 0.05, 0.12]} />
            <meshStandardMaterial color={col as string} roughness={0.4} />
          </mesh>
          <TextSprite text={n === "1" ? `${f1(v.m1, 2)} kg` : `${f1(v.m2, 2)} kg`} position={[0, 0.07, 0]} height={0.035} />
        </group>
      ))}
      <LiveText clock={clock} text={(t) => { const after = Number.isFinite(v.tc) && t >= v.tc; return `v₁ = ${f1(after ? v.v1f : v.v1, 2)} m/s · v₂ = ${f1(after ? v.v2f : v.v2, 2)} m/s`; }} position={[0, 0.35, 0]} height={0.05} />
      <Stopwatch clock={clock} position={[0, 0.28, 0]} />
    </group>
  );
}

/* ------------------------------------------------------------------ 6. buoyancy */
function Buoyancy({ result, clock, params }: PhysSceneProps) {
  const v = result.viz as { floats: boolean; fraction: number; side: number; W: number; liq: number };
  const cube = useRef<THREE.Group>(null);
  const hook = useRef<THREE.Mesh>(null);
  const liquidTop = 0.22;
  const s = v.side;
  const liqColor = params.liq > 10000 ? "#c0c6cf" : params.liq === 900 ? "#e8c547" : params.liq === 789 ? "#e0f2fe" : "#7cc4f0";
  const sub = (t: number) => Math.max(0, Math.min(1, (t - 2) / 4));
  useFrame(() => {
    const k = sub(clock.t);
    const depth = Math.min(k, v.floats ? v.fraction : 1);
    const bottomY = liquidTop + 0.12 - (0.12 + s) * k;
    const floorY = liquidTop - s * depth;
    const y = v.floats ? Math.max(bottomY, floorY) : bottomY;
    cube.current?.position.set(0, y + s / 2, 0);
    if (hook.current) {
      const len = 0.62 - (y + s);
      hook.current.scale.y = Math.max(0.01, len);
      hook.current.position.y = y + s + len / 2;
    }
  });
  const reading = (t: number) => {
    const k = sub(t);
    const frac = Math.min(1, ((liquidTop + 0.12 - (0.12 + s) * k) < liquidTop ? (liquidTop - (liquidTop + 0.12 - (0.12 + s) * k)) / s : 0));
    const f = Math.min(frac, v.floats ? v.fraction : 1);
    return Math.max(0, v.W - params.liq * params.vol * 1e-6 * f * params.g);
  };
  return (
    <group>
      <Table />
      <StandPole h={0.8} x={-0.2} z={0} />
      <mesh castShadow position={[-0.1, 0.74, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.007, 0.007, 0.22, 10]} />
        {steel}
      </mesh>
      {/* dynamometer */}
      <mesh castShadow position={[0, 0.68, 0]}>
        <boxGeometry args={[0.04, 0.12, 0.02]} />
        <meshStandardMaterial color="#f59e0b" />
      </mesh>
      <LiveText clock={clock} text={(t) => `${f1(reading(t), 3)} N`} position={[0.09, 0.68, 0.02]} height={0.03} />
      <mesh ref={hook}>
        <cylinderGeometry args={[0.001, 0.001, 1, 6]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      <group ref={cube}>
        <mesh castShadow>
          <boxGeometry args={[s, s, s]} />
          <meshStandardMaterial color={params.rho < 1000 ? "#c8a26a" : params.rho > 15000 ? "#ffd166" : params.rho > 5000 ? "#6b7280" : "#c7ccd3"} metalness={params.rho > 2000 ? 0.85 : 0.05} roughness={0.35} />
        </mesh>
      </group>
      {/* beaker with liquid */}
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.3, 48, 1, true]} />
        <GlassMaterial />
      </mesh>
      <mesh position={[0, liquidTop / 2 + 0.002, 0]}>
        <cylinderGeometry args={[0.125, 0.125, liquidTop, 48]} />
        <meshPhysicalMaterial color={liqColor} transparent opacity={params.liq > 10000 ? 0.95 : 0.45} metalness={params.liq > 10000 ? 0.9 : 0} roughness={0.1} depthWrite={false} />
      </mesh>
      <TextSprite text={v.floats ? "Jism suzadi" : "Jism cho‘kadi"} position={[0.3, 0.45, 0]} height={0.04} />
      <Stopwatch clock={clock} position={[0.3, 0.38, 0]} />
    </group>
  );
}

/* ------------------------------------------------------------------ 7. DC circuit */
function Wire({ pts, current, clock, color = "#b45309" }: { pts: THREE.Vector3[]; current: number; clock: LabClock; color?: string }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.05), [pts]);
  const dots = useRef<THREE.InstancedMesh>(null);
  const n = 16;
  useFrame(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const u = (i / n + clock.t * 0.25 * Math.min(4, current)) % 1;
      const p = curve.getPointAt(u);
      dots.current?.setMatrixAt(i, m.makeTranslation(p.x, p.y + 0.004, p.z));
    }
    if (dots.current) dots.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <mesh>
        <tubeGeometry args={[curve, 64, 0.003, 6, false]} />
        <meshStandardMaterial color={color} metalness={0.7} roughness={0.35} />
      </mesh>
      {current > 0.001 && (
        <instancedMesh ref={dots} args={[undefined, undefined, n]}>
          <sphereGeometry args={[0.0035, 8, 6]} />
          <meshBasicMaterial color="#60a5fa" toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
}

function Bulb({ at, power, label }: { at: [number, number, number]; power: number; label: string }) {
  const b = Math.min(1, power / 3);
  const glow = useMemo(() => new THREE.Color("#ffd27a").multiplyScalar(0.4 + 4 * b), [b]);
  return (
    <group position={at}>
      <mesh position={[0, 0.012, 0]}>
        <cylinderGeometry args={[0.012, 0.014, 0.024, 16]} />
        {steel}
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <sphereGeometry args={[0.03, 24, 18]} />
        <meshStandardMaterial color="#fff7e0" transparent opacity={0.35} emissive={glow} emissiveIntensity={1} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 0.05, 0]} color="#ffcf70" intensity={b * 0.6} distance={0.6} />
      <TextSprite text={label} position={[0, 0.11, 0]} height={0.022} />
    </group>
  );
}

function Meter({ at, text, kind }: { at: [number, number, number]; text: string; kind: "A" | "V" }) {
  return (
    <group position={at}>
      <mesh castShadow position={[0, 0.02, 0]}>
        <boxGeometry args={[0.08, 0.04, 0.06]} />
        <meshStandardMaterial color={kind === "A" ? "#1d4ed8" : "#b91c1c"} />
      </mesh>
      <TextSprite text={`${kind}: ${text}`} position={[0, 0.07, 0]} height={0.022} mono />
    </group>
  );
}

function Circuit({ result, clock }: PhysSceneProps) {
  const v = result.viz as { I: number; U: number; I1: number; I2: number; U1: number; U2: number; P1: number; P2: number; par: boolean };
  const P = (x: number, z: number) => new THREE.Vector3(x, 0.004, z);
  return (
    <group>
      <Table w={1.2} d={0.8} />
      <mesh receiveShadow position={[0, 0.003, 0]}>
        <boxGeometry args={[0.8, 0.006, 0.5]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
      {/* battery */}
      <group position={[-0.3, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.02, 0.02, 0.09, 24]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.021, 0.021, 0.02, 24]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
      </group>
      <TextSprite text="Manba (+ / −)" position={[-0.3, 0.07, 0]} height={0.022} />
      <Meter at={[-0.05, 0, -0.17]} text={`${f1(v.I, 3)} A`} kind="A" />
      <Meter at={[-0.3, 0, 0.17]} text={`${f1(v.U, 2)} V`} kind="V" />
      {v.par ? (
        <>
          <Bulb at={[0.22, 0, -0.08]} power={v.P1} label={`L₁: ${f1(v.P1, 2)} W`} />
          <Bulb at={[0.22, 0, 0.1]} power={v.P2} label={`L₂: ${f1(v.P2, 2)} W`} />
          <Wire pts={[P(-0.26, 0), P(-0.26, -0.17), P(0.1, -0.17), P(0.22, -0.17), P(0.22, -0.08)]} current={v.I} clock={clock} />
          <Wire pts={[P(0.1, -0.17), P(0.1, 0.1), P(0.22, 0.1)]} current={v.I2} clock={clock} />
          <Wire pts={[P(0.22, -0.06), P(0.32, -0.06), P(0.32, 0.12), P(0.32, 0.22), P(-0.34, 0.22), P(-0.34, 0)]} current={v.I} clock={clock} />
        </>
      ) : (
        <>
          <Bulb at={[0.1, 0, -0.17]} power={v.P1} label={`L₁: ${f1(v.P1, 2)} W`} />
          <Bulb at={[0.28, 0, 0]} power={v.P2} label={`L₂: ${f1(v.P2, 2)} W`} />
          <Wire pts={[P(-0.26, 0), P(-0.26, -0.17), P(0.1, -0.17), P(0.28, -0.17), P(0.28, 0)]} current={v.I} clock={clock} />
          <Wire pts={[P(0.28, 0.02), P(0.28, 0.22), P(-0.34, 0.22), P(-0.34, 0)]} current={v.I} clock={clock} />
        </>
      )}
      <TextSprite text="Ko‘k nuqtalar — tok yo‘nalishi (shartli), tezligi tokka mutanosib" position={[0, 0.2, -0.3]} height={0.022} />
    </group>
  );
}

/* ------------------------------------------------------------------ 8. RC */
function RC({ result, clock }: PhysSceneProps) {
  const v = result.viz as { pts: number[][]; emf: number; charging: boolean };
  const plusRef = useRef<THREE.Group>(null);
  const minusRef = useRef<THREE.Group>(null);
  useFrame(() => {
    const vc = sampleRow(v.pts, clock.t)[1] / v.emf;
    plusRef.current?.scale.set(1, Math.max(0.02, vc), 1);
    minusRef.current?.scale.set(1, Math.max(0.02, vc), 1);
  });
  const P = (x: number, z: number) => new THREE.Vector3(x, 0.004, z);
  return (
    <group>
      <Table w={1.2} d={0.8} />
      <mesh receiveShadow position={[0, 0.003, 0]}>
        <boxGeometry args={[0.7, 0.006, 0.45]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
      <group position={[-0.25, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.02, 0.02, 0.09, 24]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
      </group>
      {/* resistor with colour bands */}
      <group position={[0, 0.012, -0.15]} rotation={[0, 0, Math.PI / 2]}>
        <mesh>
          <cylinderGeometry args={[0.008, 0.008, 0.06, 16]} />
          <meshStandardMaterial color="#d6c6a5" />
        </mesh>
        {["#a52a2a", "#000000", "#ff8c00", "#d4af37"].map((c, i) => (
          <mesh key={c} position={[0, -0.018 + i * 0.012, 0]}>
            <cylinderGeometry args={[0.0085, 0.0085, 0.004, 16]} />
            <meshStandardMaterial color={c} />
          </mesh>
        ))}
      </group>
      {/* capacitor plates */}
      <group position={[0.22, 0, 0]}>
        {[-0.012, 0.012].map((x, i) => (
          <mesh key={x} castShadow position={[x, 0.05, 0]}>
            <boxGeometry args={[0.004, 0.08, 0.08]} />
            <meshStandardMaterial color={i ? "#dc2626" : "#2563eb"} metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
        <group ref={plusRef} position={[0.022, 0.01, 0]}>
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[0.004, 0.08, 0.06]} />
            <meshBasicMaterial color="#ef4444" toneMapped={false} transparent opacity={0.5} />
          </mesh>
        </group>
        <group ref={minusRef} position={[-0.022, 0.01, 0]}>
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[0.004, 0.08, 0.06]} />
            <meshBasicMaterial color="#3b82f6" toneMapped={false} transparent opacity={0.5} />
          </mesh>
        </group>
      </group>
      <Wire pts={[P(-0.21, 0), P(-0.21, -0.15), P(0.22, -0.15), P(0.22, -0.04)]} current={0.5} clock={clock} />
      <Wire pts={[P(0.22, 0.04), P(0.22, 0.15), P(-0.29, 0.15), P(-0.29, 0)]} current={0.5} clock={clock} />
      <LiveText clock={clock} text={(t) => { const r = sampleRow(v.pts, t); return `U_C = ${f1(r[1], 2)} V · I = ${f1(r[2], 3)} mA`; }} position={[0, 0.18, 0]} height={0.03} />
      <Stopwatch clock={clock} position={[0, 0.14, 0]} />
    </group>
  );
}

/* ------------------------------------------------------------------ 9. refraction */
function Beam({ from, to, color = "#ff2a2a", intensity = 1 }: { from: THREE.Vector3; to: THREE.Vector3; color?: string; intensity?: number }) {
  const d = to.clone().sub(from);
  const c = useMemo(() => new THREE.Color(color).multiplyScalar(1 + 3 * intensity), [color, intensity]);
  return (
    <mesh position={from.clone().add(to).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())}>
      <cylinderGeometry args={[0.0015, 0.0015, d.length(), 8]} />
      <meshBasicMaterial color={c} transparent opacity={Math.max(0.15, intensity)} toneMapped={false} />
    </mesh>
  );
}

function Refraction({ result, params }: PhysSceneProps) {
  const v = result.viz as { t: number | null; R: number; i: number };
  const r = 0.15;
  const i = (v.i * Math.PI) / 180;
  const O = new THREE.Vector3(0, 0.02, 0);
  const inc = new THREE.Vector3(-Math.sin(i), 0, -Math.cos(i)).multiplyScalar(r * 1.6).add(O);
  const refl = new THREE.Vector3(Math.sin(i), 0, -Math.cos(i)).multiplyScalar(r).add(O);
  const t = v.t !== null ? (v.t * Math.PI) / 180 : null;
  const refr = t !== null ? new THREE.Vector3(Math.sin(t), 0, Math.cos(t)).multiplyScalar(r).add(O) : null;
  const tint = (n: number) => (n > 2 ? "#e0f7ff" : n > 1.6 ? "#cfe8ff" : n > 1.4 ? "#d8f0ff" : n > 1.2 ? "#a8d8f5" : "#ffffff");
  return (
    <group>
      <Table w={1} d={0.8} />
      {/* protractor disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <circleGeometry args={[0.2, 64]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      {Array.from({ length: 36 }, (_, k) => (
        <mesh key={k} position={[Math.sin((k * Math.PI) / 18) * 0.19, 0.003, Math.cos((k * Math.PI) / 18) * 0.19]} rotation={[0, (k * Math.PI) / 18, 0]}>
          <boxGeometry args={[0.001, 0.001, k % 3 ? 0.01 : 0.02]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
      ))}
      <mesh position={[0, 0.003, 0]}>
        <boxGeometry args={[0.001, 0.001, 0.4]} />
        <meshBasicMaterial color="#64748b" />
      </mesh>
      {/* medium 2 block: semicircle on +z side */}
      <mesh position={[0, 0.02, 0]} rotation={[0, Math.PI / 2, 0]}>
        <cylinderGeometry args={[r, r, 0.03, 48, 1, false, 0, Math.PI]} />
        <GlassMaterial tint={tint(params.n2)} />
      </mesh>
      {params.n1 > 1.01 && (
        <mesh position={[0, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <cylinderGeometry args={[r, r, 0.03, 48, 1, false, 0, Math.PI]} />
          <GlassMaterial tint={tint(params.n1)} />
        </mesh>
      )}
      {/* laser */}
      <mesh position={inc.clone().addScaledVector(inc.clone().sub(O).normalize(), 0.04)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), O.clone().sub(inc).normalize())}>
        <cylinderGeometry args={[0.012, 0.012, 0.08, 16]} />
        {dark}
      </mesh>
      <Beam from={inc} to={O} />
      <Beam from={O} to={refl} intensity={v.R} />
      {refr && <Beam from={O} to={refr} intensity={1 - v.R} />}
      <TextSprite text={`α = ${f1(v.i)}°`} position={[inc.x, 0.06, inc.z]} height={0.018} />
      {refr && <TextSprite text={`β = ${f1(v.t ?? 0)}°`} position={[refr.x, 0.06, refr.z]} height={0.018} />}
      <TextSprite text={`Qaytgan: ${f1(v.R * 100)} %`} position={[refl.x, 0.06, refl.z]} height={0.018} />
      {!refr && <TextSprite text="To‘la ichki qaytish!" position={[0, 0.1, 0.1]} height={0.022} />}
      <TextSprite text={`n₁ = ${params.n1} (yuqori) · n₂ = ${params.n2} (blok)`} position={[0, 0.12, -0.15]} height={0.018} />
    </group>
  );
}

/* ------------------------------------------------------------------ 10. lens */
function Candle({ at, h, flip = false, ghost = false }: { at: [number, number, number]; h: number; flip?: boolean; ghost?: boolean }) {
  const s = flip ? -1 : 1;
  const op = ghost ? 0.35 : 1;
  return (
    <group position={at} scale={[1, s, 1]}>
      <mesh position={[0, (h * 0.8) / 2, 0]}>
        <cylinderGeometry args={[h * 0.12, h * 0.12, h * 0.8, 20]} />
        <meshStandardMaterial color="#f5f5f4" transparent opacity={op} />
      </mesh>
      <mesh position={[0, h * 0.9, 0]}>
        <coneGeometry args={[h * 0.06, h * 0.2, 12]} />
        <meshBasicMaterial color={new THREE.Color("#ffb347").multiplyScalar(ghost ? 1 : 3)} toneMapped={false} transparent opacity={op} />
      </mesh>
    </group>
  );
}

function Lens({ result }: PhysSceneProps) {
  const v = result.viz as { di: number; m: number; hi: number; real: boolean; F: number; d: number; h: number; atFocus: boolean };
  const k = 0.01; // 1 cm → 0.01 m
  const y0 = 0.1;
  const objX = -v.d * k;
  const imgX = Number.isFinite(v.di) && !v.atFocus ? v.di * k : null;
  const tip = new THREE.Vector3(objX, y0 + v.h * k, 0);
  const lensC = new THREE.Vector3(0, y0, 0);
  const imgTip = imgX !== null ? new THREE.Vector3(imgX, y0 + v.hi * k, 0) : null;
  return (
    <group>
      <Table w={1.8} d={0.6} />
      <mesh position={[0, 0.02, 0]} castShadow>
        <boxGeometry args={[1.6, 0.02, 0.05]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.7} roughness={0.3} />
      </mesh>
      {Array.from({ length: 17 }, (_, i) => (
        <mesh key={i} position={[-0.8 + i * 0.1, 0.031, 0.026]}>
          <boxGeometry args={[0.002, 0.001, 0.01]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
      ))}
      {/* converging: biconvex (thick centre); diverging: biconcave approximated by a thin rim disc */}
      <mesh position={[0, y0, 0]} scale={v.F > 0 ? [0.012, 0.05, 0.05] : [0.004, 0.05, 0.05]}>
        <sphereGeometry args={[1, 40, 30]} />
        <GlassMaterial tint="#e6f6ff" />
      </mesh>
      {v.F < 0 && (
        <mesh position={[0, y0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.048, 0.006, 12, 40]} />
          <GlassMaterial tint="#e6f6ff" />
        </mesh>
      )}
      <mesh position={[0, y0 / 2 + 0.015, 0]}>
        <cylinderGeometry args={[0.004, 0.004, y0 - 0.03, 8]} />
        {steel}
      </mesh>
      <mesh position={[objX, (y0 + 0.03) / 2, 0]}>
        <cylinderGeometry args={[0.004, 0.004, y0 - 0.03, 8]} />
        {steel}
      </mesh>
      <Candle at={[objX, y0, 0]} h={v.h * k} />
      {imgX !== null && v.real && (
        <>
          <mesh position={[imgX + 0.005, y0, 0]}>
            <boxGeometry args={[0.004, 0.14, 0.12]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <Candle at={[imgX, y0, 0]} h={Math.abs(v.hi) * k} flip={v.m < 0} />
        </>
      )}
      {imgX !== null && !v.real && <Candle at={[imgX, y0, 0]} h={Math.abs(v.hi) * k} ghost />}
      {[v.F * k, -v.F * k].map((x) => (
        <mesh key={x} position={[x, y0, 0]}>
          <sphereGeometry args={[0.004, 10, 8]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
      ))}
      {/* principal rays */}
      {imgTip && (
        <>
          <Beam from={tip} to={new THREE.Vector3(0, tip.y, 0)} color="#f59e0b" intensity={0.5} />
          <Beam from={new THREE.Vector3(0, tip.y, 0)} to={v.real ? imgTip : new THREE.Vector3(0, tip.y, 0).addScaledVector((v.F > 0 ? new THREE.Vector3(v.F * k, y0 - tip.y, 0) : new THREE.Vector3(-v.F * k, tip.y - y0, 0)).normalize(), 0.6)} color="#f59e0b" intensity={0.5} />
          <Beam from={tip} to={v.real ? imgTip : lensC.clone().addScaledVector(lensC.clone().sub(tip).normalize(), 0.6)} color="#22c55e" intensity={0.5} />
        </>
      )}
      <TextSprite text={`F = ${v.F} cm`} position={[v.F * k, y0 + 0.08, 0]} height={0.025} />
      <TextSprite text={imgX === null ? "Tasvir cheksizlikda" : v.real ? `Ekran: f = ${f1(v.di)} cm · Γ = ${f1(v.m, 2)}` : `Mavhum tasvir (f = ${f1(v.di)} cm) — linza orqali ko‘rinadi`} position={[0.2, 0.3, 0]} height={0.028} />
    </group>
  );
}

/* ------------------------------------------------------------------ 11. gas */
function Gas({ result, clock, q }: PhysSceneProps) {
  const v = result.viz as { path: [number, number][]; T1: number; T2: number; V1: number; V2: number; kind: number };
  const n = Math.round(80 * q.particles) + 20;
  const mols = useRef<THREE.InstancedMesh>(null);
  const piston = useRef<THREE.Group>(null);
  const R = 0.08;
  const Hmax = 0.5;
  const vmax = Math.max(v.V1, v.V2);
  const seeds = useMemo(() => Array.from({ length: n }, (_, i) => [Math.sin(i * 12.9898) * 43758.5453 % 1, Math.sin(i * 78.233) * 12345.678 % 1, Math.sin(i * 39.425) * 9876.543 % 1].map((x) => Math.abs(x))), [n]);
  const state = (t: number) => {
    const k = Math.max(0, Math.min(1, (t - 1) / 4));
    const idx = Math.round(k * (v.path.length - 1));
    const [VL, PkPa] = v.path[idx];
    const T = v.T1 + (v.T2 - v.T1) * k;
    return { V: VL / 1000, P: PkPa, T };
  };
  useFrame(() => {
    const st = state(clock.t);
    const h = (st.V / vmax) * Hmax;
    piston.current?.position.set(0, 0.03 + h, 0);
    const speed = Math.sqrt(st.T / 300);
    const m = new THREE.Matrix4();
    seeds.forEach(([a, b, c], i) => {
      const ph = (u: number) => {
        const x = (u % 2 + 2) % 2;
        return x < 1 ? x : 2 - x; // triangle wave = elastic wall bounces
      };
      const tt = clock.t * speed * 0.8;
      const ang = a * Math.PI * 2 + tt * (0.5 + c);
      const rr = R * 0.85 * Math.sqrt(ph(b * 3 + tt * 1.3));
      const y = 0.035 + h * ph(c * 5 + tt * (0.9 + a));
      mols.current?.setMatrixAt(i, m.makeTranslation(Math.cos(ang) * rr, y, Math.sin(ang) * rr));
    });
    if (mols.current) mols.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <Table w={1.2} d={0.8} />
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[R + 0.004, R + 0.004, 0.56, 48, 1, true]} />
        <GlassMaterial />
      </mesh>
      <mesh position={[0, 0.015, 0]} castShadow>
        <cylinderGeometry args={[R + 0.02, R + 0.02, 0.03, 48]} />
        {dark}
      </mesh>
      <group ref={piston}>
        <mesh castShadow>
          <cylinderGeometry args={[R, R, 0.02, 48]} />
          {steel}
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.3, 12]} />
          {steel}
        </mesh>
      </group>
      <instancedMesh ref={mols} args={[undefined, undefined, n]}>
        <sphereGeometry args={[0.005, 8, 6]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.3} />
      </instancedMesh>
      <LiveText clock={clock} text={(t) => { const s = state(t); return `P = ${f1(s.P)} kPa · V = ${f1(s.V * 1000, 2)} L · T = ${f1(s.T)} K`; }} position={[0, 0.7, 0]} height={0.035} />
      <TextSprite text="Molekulalar tezligi √T ga mutanosib" position={[0, 0.64, 0]} height={0.025} />
    </group>
  );
}

/* ------------------------------------------------------------------ 12. standing waves */
function markDirty(a: THREE.BufferAttribute) {
  a.needsUpdate = true;
}

function Waves({ result, clock, params }: PhysSceneProps) {
  const v = result.viz as { n: number; f: number; L: number };
  const N = 160;
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(Array.from({ length: N }, () => new THREE.Vector3())), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const y0 = 0.3;
  const A = 0.04;
  useFrame(() => {
    // stroboscopic view: the real frequency is shown in the label, the motion is slowed to 1.2 Hz
    const w = 2 * Math.PI * 1.2 * clock.t;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * v.L;
      pos.setXYZ(i, x, y0 + A * Math.sin((v.n * Math.PI * x) / v.L) * Math.cos(w), 0);
    }
    markDirty(pos);
  });
  return (
    <group>
      <Table w={Math.max(2.4, v.L + 0.8)} />
      <mesh position={[-0.04, y0 / 2, 0]} castShadow>
        <boxGeometry args={[0.08, y0, 0.08]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      <TextSprite text={`Generator: ${f1(v.f, 1)} Hz`} position={[-0.04, y0 + 0.08, 0]} height={0.035} />
      <mesh position={[v.L, y0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.02, 24]} />
        {steel}
      </mesh>
      <mesh position={[v.L + 0.025, y0 - 0.12, 0]}>
        <cylinderGeometry args={[0.0008, 0.0008, 0.24, 6]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      <mesh position={[v.L + 0.025, y0 - 0.27, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.06, 20]} />
        <meshStandardMaterial color="#b08d57" metalness={0.8} roughness={0.3} />
      </mesh>
      <TextSprite text={`T = ${params.T} N`} position={[v.L + 0.1, y0 - 0.27, 0]} height={0.03} />
      <line>
        <primitive object={geo} attach="geometry" />
        <lineBasicMaterial color="#ef4444" />
      </line>
      {Array.from({ length: v.n + 1 }, (_, i) => (
        <mesh key={i} position={[(i * v.L) / v.n, y0, 0]}>
          <sphereGeometry args={[0.006, 10, 8]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
      ))}
      <TextSprite text={`${v.n}-garmonika · ${v.n + 1} tugun · ${v.n} do‘nglik (stroboskopik sekinlashtirilgan ko‘rinish)`} position={[v.L / 2, y0 + 0.16, 0]} height={0.035} />
    </group>
  );
}
