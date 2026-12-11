"use client";

import { LabEffects } from "../effects";
/*
 * Procedural 3D cells (animal / plant / bacterial). Schematic educational models: shapes and
 * proportions are simplified and not to scale between organelles.
 */

import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { LabCanvas } from "../lab-canvas";
import { OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { ORGANELLE_BY_ID, type CellType } from "@/lib/lab/bio/cells";
import { rng } from "@/lib/lab/bio/microscope";
import { TextSprite } from "../apparatus";
import type { QualityPreset } from "../lab-runtime";

export type CellView = "normal" | "xray";

interface Ctx {
  selected: string | null;
  hidden: Set<string>;
  view: CellView;
}
const CellCtx = createContext<Ctx>({ selected: null, hidden: new Set(), view: "normal" });

/** Organelle material: highlight when selected, translucent in x-ray mode. */
function M({ id, color, opacity = 1, side, rough = 0.55 }: { id: string; color?: string; opacity?: number; side?: THREE.Side; rough?: number }) {
  const { selected, view } = useContext(CellCtx);
  const on = selected === id;
  const o = view === "xray" ? Math.min(opacity, 0.35) : opacity;
  return (
    <meshStandardMaterial
      color={color ?? ORGANELLE_BY_ID[id]?.color ?? "#ccc"}
      emissive={on ? "#ffb020" : "#000000"}
      emissiveIntensity={on ? 0.55 : 0}
      transparent={o < 1}
      opacity={o}
      depthWrite={o >= 1}
      roughness={rough}
      side={side ?? THREE.FrontSide}
    />
  );
}

function Part({ id, children }: { id: string; children: React.ReactNode }) {
  const { hidden } = useContext(CellCtx);
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    ref.current?.traverse((o) => (o.userData.organelle = id));
  });
  return (
    <group ref={ref} visible={!hidden.has(id)}>
      {children}
    </group>
  );
}

export interface CellSceneProps {
  type: CellType;
  q: QualityPreset;
  selected: string | null;
  onSelect: (id: string | null) => void;
  hidden: Set<string>;
  view: CellView;
  section: number; // 0 = off, else clipping depth (−1..1 of the cell)
  labels: boolean;
  resetSignal: number;
  dark: boolean;
}

function setClipping(gl: THREE.WebGLRenderer, planes: THREE.Plane[]) {
  gl.clippingPlanes = planes;
}

const OUTER = new Set(["membrane", "cytoplasm", "cell-wall", "bact-wall", "capsule", "vacuole"]);

export default function CellScene(props: CellSceneProps) {
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true, localClippingEnabled: true }} camera={{ position: [0, 2.5, 9], fov: 40 }} onPointerMissed={() => props.onSelect(null)}>
      <color attach="background" args={[props.dark ? "#0b1220" : "#eef3f8"]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 8, 6]} intensity={1.6} />
      <directionalLight position={[-6, -2, -4]} intensity={0.5} color="#9ec5ff" />
      <Inner {...props} />
      <LabEffects q={props.q} aoRadius={0.5} dark={props.dark} />
    </LabCanvas>
  );
}

function Inner({ type, selected, onSelect, hidden, view, section, labels, resetSignal, q }: CellSceneProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  // frame each cell type (the plant cell is the widest model)
  useEffect(() => {
    const d = (type === "plant" ? 12.5 : type === "bacteria" ? 9.5 : 10) * Math.min(2, Math.max(1, 1.3 / aspect));
    camera.position.set(0, d * 0.28, d);
    controls.current?.target.set(0, 0, 0);
    controls.current?.update();
    controls.current?.saveState();
  }, [type, camera, aspect]);
  useEffect(() => {
    if (resetSignal) controls.current?.reset();
  }, [resetSignal]);
  // cross-section: clip everything in front of a plane parallel to the screen-facing z axis
  useEffect(() => {
    setClipping(gl, section ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), section * 3)] : []);
    return () => setClipping(gl, []);
  }, [gl, section]);

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // line segments (cytoskeleton) have a wide pick tolerance — consider them only after solid parts
    const hits = [...e.intersections.filter((i) => !(i.object as THREE.LineSegments).isLineSegments), ...e.intersections.filter((i) => (i.object as THREE.LineSegments).isLineSegments)];
    const ids = hits.map((i) => {
      let o: THREE.Object3D | null = i.object;
      while (o && !o.userData.organelle) o = o.parent;
      return o?.userData.organelle as string | undefined;
    });
    const visibleIds = ids.filter((id): id is string => !!id && !hidden.has(id));
    // prefer inner organelles; membranes/walls only when nothing else was hit
    onSelect(visibleIds.find((id) => !OUTER.has(id)) ?? visibleIds[0] ?? null);
  };

  return (
    <CellCtx.Provider value={{ selected, hidden, view }}>
      <OrbitControls ref={controls} makeDefault enableDamping minDistance={3} maxDistance={20} />
      <group onClick={click}>
        {type === "animal" && <AnimalCell q={q} />}
        {type === "plant" && <PlantCell q={q} />}
        {type === "bacteria" && <BacterialCell q={q} />}
      </group>
      {labels && <Labels type={type} />}
    </CellCtx.Provider>
  );
}

/* ---------- shared organelles ---------- */

function Nucleus({ pos, r = 1 }: { pos: [number, number, number]; r?: number }) {
  return (
    <group position={pos}>
      <Part id="nucleus">
        <mesh>
          <sphereGeometry args={[r, 40, 30]} />
          <M id="nucleus" opacity={0.85} />
        </mesh>
      </Part>
      <Part id="nucleolus">
        <mesh position={[r * 0.2, r * 0.15, r * 0.1]}>
          <sphereGeometry args={[r * 0.33, 24, 18]} />
          <M id="nucleolus" />
        </mesh>
      </Part>
    </group>
  );
}

function Mitochondria({ items }: { items: { p: [number, number, number]; r: [number, number, number] }[] }) {
  return (
    <Part id="mitochondria">
      {items.map((m, i) => (
        <group key={i} position={m.p} rotation={m.r}>
          <mesh>
            <capsuleGeometry args={[0.17, 0.55, 8, 16]} />
            <M id="mitochondria" />
          </mesh>
          {[-0.18, 0, 0.18].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.12, 0.025, 6, 16]} />
              <M id="mitochondria" color="#b4501f" />
            </mesh>
          ))}
        </group>
      ))}
    </Part>
  );
}

function Ribosomes({ points }: { points: THREE.Vector3[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    points.forEach((p, i) => ref.current?.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [points]);
  return (
    <Part id="ribosome">
      <instancedMesh ref={ref} args={[undefined, undefined, points.length]}>
        <sphereGeometry args={[0.035, 6, 5]} />
        <M id="ribosome" />
      </instancedMesh>
    </Part>
  );
}

function RoughER({ center }: { center: [number, number, number] }) {
  const sheets = [1.3, 1.5, 1.7];
  const dots = useMemo(() => {
    const r = rng(7);
    const out: THREE.Vector3[] = [];
    sheets.forEach((R, k) => {
      for (let i = 0; i < 70; i++) {
        const a = -1.1 + r() * 2.2;
        const tube = (r() - 0.5) * 0.5;
        out.push(new THREE.Vector3(center[0] + Math.cos(a) * (R + 0.08), center[1] + tube + (k - 1) * 0.05, center[2] + Math.sin(a) * (R + 0.08)));
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center[0], center[1], center[2]]);
  return (
    <>
      <Part id="rough-er">
        {sheets.map((R, k) => (
          <mesh key={R} position={center} rotation={[Math.PI / 2, 0, -1.1 + k * 0.05]}>
            <torusGeometry args={[R, 0.06, 8, 48, 2.2]} />
            <M id="rough-er" />
          </mesh>
        ))}
        {/* flattened cisternae look */}
      </Part>
      <Ribosomes points={dots} />
    </>
  );
}

function SmoothER({ seed, origin }: { seed: number; origin: [number, number, number] }) {
  const tubes = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: 4 }, () => {
      const pts = Array.from({ length: 5 }, (_, i) => new THREE.Vector3(origin[0] + i * 0.25 + (r() - 0.5) * 0.3, origin[1] + (r() - 0.5) * 0.6, origin[2] + (r() - 0.5) * 0.6));
      return new THREE.CatmullRomCurve3(pts);
    });
  }, [seed, origin]);
  return (
    <Part id="smooth-er">
      {tubes.map((c, i) => (
        <mesh key={i}>
          <tubeGeometry args={[c, 40, 0.05, 8, false]} />
          <M id="smooth-er" />
        </mesh>
      ))}
    </Part>
  );
}

function Golgi({ pos, rot = 0 }: { pos: [number, number, number]; rot?: number }) {
  return (
    <Part id="golgi">
      <group position={pos} rotation={[0, rot, 0]}>
        {[0, 1, 2, 3, 4].map((k) => (
          <mesh key={k} position={[0, k * 0.11, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.35]}>
            <torusGeometry args={[0.55 - k * 0.04, 0.05, 8, 30, 2.4]} />
            <M id="golgi" />
          </mesh>
        ))}
        {[0, 1, 2].map((k) => (
          <mesh key={`v${k}`} position={[0.62, 0.1 + k * 0.15, 0.2]}>
            <sphereGeometry args={[0.07, 12, 10]} />
            <M id="golgi" />
          </mesh>
        ))}
      </group>
    </Part>
  );
}

function Cytoskeleton({ radius }: { radius: number }) {
  const geo = useMemo(() => {
    const r = rng(11);
    const pts: number[] = [];
    for (let i = 0; i < 60; i++) {
      const a = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(radius * (0.2 + r() * 0.7));
      const b = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(radius * (0.2 + r() * 0.7));
      pts.push(a.x, a.y * 0.8, a.z, b.x, b.y * 0.8, b.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [radius]);
  useEffect(() => () => geo.dispose(), [geo]);
  const { selected } = useContext(CellCtx);
  return (
    <Part id="cytoskeleton">
      <lineSegments geometry={geo}>
        <lineBasicMaterial color={selected === "cytoskeleton" ? "#ffb020" : ORGANELLE_BY_ID.cytoskeleton.color} transparent opacity={0.6} />
      </lineSegments>
    </Part>
  );
}

function scatter(seed: number, n: number, rx: number, ry: number, rz: number, avoid?: (v: THREE.Vector3) => boolean) {
  const r = rng(seed);
  const out: THREE.Vector3[] = [];
  let guard = 0;
  while (out.length < n && guard++ < n * 40) {
    const v = new THREE.Vector3((r() * 2 - 1) * rx, (r() * 2 - 1) * ry, (r() * 2 - 1) * rz);
    if ((v.x / rx) ** 2 + (v.y / ry) ** 2 + (v.z / rz) ** 2 > 1) continue;
    if (avoid?.(v)) continue;
    out.push(v);
  }
  return out;
}

/* ---------- cells ---------- */

function AnimalCell({ q }: { q: QualityPreset }) {
  const nuc: [number, number, number] = [-0.4, 0.1, 0];
  const avoidNuc = (v: THREE.Vector3) => v.distanceTo(new THREE.Vector3(...nuc)) < 1.9;
  const mito = useMemo(() => {
    const r = rng(3);
    return scatter(5, 8, 2.8, 2.0, 2.2, avoidNuc).map((p) => ({ p: [p.x, p.y, p.z] as [number, number, number], r: [r() * 3, r() * 3, r() * 3] as [number, number, number] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ribos = useMemo(() => scatter(9, Math.round(260 * q.particles) + 40, 3.1, 2.3, 2.6, avoidNuc), [q.particles]); // eslint-disable-line react-hooks/exhaustive-deps
  const lyso = useMemo(() => scatter(13, 6, 2.6, 1.9, 2.1, avoidNuc), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group>
      <Part id="membrane">
        <mesh scale={[1.25, 0.95, 1.05]}>
          <sphereGeometry args={[3.2, 64, 48]} />
          <M id="membrane" opacity={0.22} side={THREE.DoubleSide} rough={0.2} />
        </mesh>
      </Part>
      <Part id="cytoplasm">
        <mesh scale={[1.25, 0.95, 1.05]}>
          <sphereGeometry args={[3.1, 48, 36]} />
          <M id="cytoplasm" opacity={0.08} side={THREE.BackSide} />
        </mesh>
      </Part>
      <Nucleus pos={nuc} r={1.05} />
      <RoughER center={nuc} />
      <SmoothER seed={21} origin={[1.0, -1.0, 0.6]} />
      <Golgi pos={[1.6, 0.2, -0.6]} rot={0.6} />
      <Mitochondria items={mito} />
      <Ribosomes points={ribos} />
      <Part id="lysosome">
        {lyso.map((p, i) => (
          <mesh key={i} position={p}>
            <sphereGeometry args={[0.16, 16, 12]} />
            <M id="lysosome" />
          </mesh>
        ))}
      </Part>
      <Part id="centrioles">
        <group position={[0.9, 1.1, 0.6]}>
          <mesh rotation={[0, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.09, 0.35, 9]} />
            <M id="centrioles" />
          </mesh>
          <mesh position={[0.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.09, 0.09, 0.35, 9]} />
            <M id="centrioles" />
          </mesh>
        </group>
      </Part>
      <Cytoskeleton radius={3} />
    </group>
  );
}

function PlantCell({ q }: { q: QualityPreset }) {
  const nuc: [number, number, number] = [-2.3, 0.6, 0.7];
  const chloro = useMemo(() => {
    const r = rng(31);
    const out: { p: THREE.Vector3; rot: [number, number, number] }[] = [];
    for (let i = 0; i < 16; i++) {
      const face = i % 4;
      const p = new THREE.Vector3((r() - 0.5) * 6, face < 2 ? (face ? 1.65 : -1.65) : (r() - 0.5) * 3, face >= 2 ? (face === 2 ? 1.65 : -1.65) : (r() - 0.5) * 3);
      out.push({ p, rot: [r() * 3, r() * 3, r() * 3] });
    }
    return out;
  }, []);
  const mito = useMemo(() => scatter(41, 5, 3.4, 1.7, 1.7, (v) => Math.abs(v.y) < 1.2 && Math.abs(v.z) < 1.2).map((p) => ({ p: [p.x, p.y, p.z] as [number, number, number], r: [1, 0.5, 0.2] as [number, number, number] })), []);
  const ribos = useMemo(() => scatter(43, Math.round(160 * q.particles) + 30, 3.5, 1.9, 1.9, (v) => Math.abs(v.y) < 1.25 && Math.abs(v.z) < 1.25 && Math.abs(v.x) < 2.6), [q.particles]);
  return (
    <group>
      <Part id="cell-wall">
        <RoundedBox args={[8.2, 4.6, 4.6]} radius={0.35} smoothness={4}>
          <M id="cell-wall" opacity={0.28} side={THREE.DoubleSide} rough={0.8} />
        </RoundedBox>
      </Part>
      <Part id="membrane">
        <RoundedBox args={[7.8, 4.2, 4.2]} radius={0.3} smoothness={4}>
          <M id="membrane" opacity={0.16} side={THREE.DoubleSide} />
        </RoundedBox>
      </Part>
      <Part id="cytoplasm">
        <RoundedBox args={[7.7, 4.1, 4.1]} radius={0.3} smoothness={3}>
          <M id="cytoplasm" opacity={0.06} side={THREE.BackSide} />
        </RoundedBox>
      </Part>
      <Part id="vacuole">
        <mesh position={[0.6, 0, 0]} scale={[2.6, 1.25, 1.25]}>
          <sphereGeometry args={[1, 48, 32]} />
          <M id="vacuole" opacity={0.45} />
        </mesh>
      </Part>
      <Nucleus pos={nuc} r={0.75} />
      <Part id="chloroplast">
        {chloro.map((c, i) => (
          <group key={i} position={c.p} rotation={c.rot}>
            <mesh scale={[1, 0.45, 0.6]}>
              <sphereGeometry args={[0.42, 20, 14]} />
              <M id="chloroplast" opacity={0.85} />
            </mesh>
            {[-0.2, 0, 0.2].map((x) => (
              <mesh key={x} position={[x, 0, 0]}>
                <cylinderGeometry args={[0.07, 0.07, 0.14, 10]} />
                <M id="chloroplast" color="#1f6b2a" />
              </mesh>
            ))}
          </group>
        ))}
      </Part>
      <Mitochondria items={mito} />
      <Golgi pos={[-2.6, -1.0, -0.6]} rot={0.3} />
      <SmoothER seed={47} origin={[-3.2, -0.6, 1.0]} />
      <Part id="rough-er">
        <mesh position={nuc} rotation={[Math.PI / 2, 0, 0.4]}>
          <torusGeometry args={[1.05, 0.05, 8, 40, 2.2]} />
          <M id="rough-er" />
        </mesh>
      </Part>
      <Ribosomes points={ribos} />
      <Cytoskeleton radius={1.8} />
    </group>
  );
}

function BacterialCell({ q }: { q: QualityPreset }) {
  const nucleoid = useMemo(() => {
    const r = rng(51);
    const pts = Array.from({ length: 24 }, () => new THREE.Vector3((r() - 0.5) * 2.4, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8));
    return new THREE.CatmullRomCurve3(pts, true);
  }, []);
  const flagellum = useMemo(() => {
    const pts = Array.from({ length: 60 }, (_, i) => new THREE.Vector3(2.4 + i * 0.07, Math.sin(i * 0.5) * 0.25, Math.cos(i * 0.5) * 0.25));
    return new THREE.CatmullRomCurve3(pts);
  }, []);
  const pili = useMemo(() => {
    const r = rng(53);
    return Array.from({ length: 26 }, () => {
      const a = r() * Math.PI * 2;
      const x = (r() - 0.5) * 3;
      return { p: new THREE.Vector3(x, Math.cos(a) * 1.15, Math.sin(a) * 1.15), a };
    });
  }, []);
  const ribos = useMemo(() => scatter(55, Math.round(160 * q.particles) + 30, 2.2, 0.85, 0.85), [q.particles]);
  const flag = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (flag.current) flag.current.rotation.x += dt * 3;
  });
  return (
    <group>
      <Part id="capsule">
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[1.45, 3.2, 12, 40]} />
          <M id="capsule" opacity={0.15} side={THREE.DoubleSide} />
        </mesh>
      </Part>
      <Part id="bact-wall">
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[1.2, 3.2, 12, 40]} />
          <M id="bact-wall" opacity={0.3} side={THREE.DoubleSide} />
        </mesh>
      </Part>
      <Part id="membrane">
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[1.1, 3.2, 12, 40]} />
          <M id="membrane" opacity={0.2} side={THREE.DoubleSide} />
        </mesh>
      </Part>
      <Part id="cytoplasm">
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[1.05, 3.2, 8, 24]} />
          <M id="cytoplasm" opacity={0.06} side={THREE.BackSide} />
        </mesh>
      </Part>
      <Part id="nucleoid">
        <mesh>
          <tubeGeometry args={[nucleoid, 200, 0.035, 6, true]} />
          <M id="nucleoid" />
        </mesh>
      </Part>
      <Part id="plasmid">
        {[
          [1.4, 0.4, 0.3],
          [-1.5, -0.3, -0.4],
          [0.6, -0.5, 0.5],
        ].map((p, i) => (
          <mesh key={i} position={p as [number, number, number]} rotation={[i, i * 0.7, 0]}>
            <torusGeometry args={[0.14, 0.03, 8, 24]} />
            <M id="plasmid" />
          </mesh>
        ))}
      </Part>
      <Ribosomes points={ribos} />
      <Part id="flagellum">
        <group ref={flag}>
          <mesh>
            <tubeGeometry args={[flagellum, 120, 0.035, 6, false]} />
            <M id="flagellum" />
          </mesh>
        </group>
      </Part>
      <Part id="pili">
        {pili.map((p, i) => (
          <mesh key={i} position={p.p.clone().multiplyScalar(1.2)} rotation={[p.a, 0, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.35, 4]} />
            <M id="pili" />
          </mesh>
        ))}
      </Part>
    </group>
  );
}

const LABEL_POS: Record<CellType, [string, [number, number, number]][]> = {
  animal: [
    ["nucleus", [-0.4, 1.4, 0.6]],
    ["mitochondria", [2.2, -0.8, 1.6]],
    ["golgi", [1.7, 1.0, -0.6]],
    ["rough-er", [-1.8, -1.0, 1.2]],
    ["lysosome", [-2.2, 1.3, -1.2]],
    ["membrane", [0, 3.3, 0]],
    ["centrioles", [0.9, 1.6, 0.6]],
  ],
  plant: [
    ["cell-wall", [0, 2.7, 0]],
    ["vacuole", [0.6, 1.5, 0]],
    ["nucleus", [-2.3, 1.6, 0.7]],
    ["chloroplast", [2.6, -1.4, 2.0]],
    ["golgi", [-2.6, -0.5, -0.6]],
  ],
  bacteria: [
    ["capsule", [0, 1.7, 0]],
    ["nucleoid", [0, 0.6, 0.9]],
    ["flagellum", [4.2, 0.6, 0]],
    ["plasmid", [1.4, 0.9, 0.3]],
    ["pili", [-1.2, -1.7, 0]],
  ],
};

function Labels({ type }: { type: CellType }) {
  const { hidden } = useContext(CellCtx);
  return (
    <>
      {LABEL_POS[type]
        .filter(([id]) => !hidden.has(id))
        .map(([id, p]) => (
          <TextSprite key={id} text={ORGANELLE_BY_ID[id].uz.split(" (")[0]} position={p} height={0.32} />
        ))}
    </>
  );
}
