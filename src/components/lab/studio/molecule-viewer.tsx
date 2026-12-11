"use client";

/*
 * MolecularRenderingService — ATLAS viewer for retrieved structures.
 *  - every atom and bond of the structure is drawn (instanced: thousands of atoms stay interactive)
 *  - modes: ball-and-stick, space-filling (vdW radii), stick, wireframe, backbone trace (macromolecules)
 *  - bond orders: double/triple bonds as parallel cylinders in the ring/neighbour plane, aromatic
 *    bonds dashed-style second cylinder
 *  - picking uses three-mesh-bvh accelerated raycasting on the shared instance geometry
 *  - auto-framing: the camera distance is computed from the bounding sphere so nothing is cropped
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { LabCanvas } from "../lab-canvas";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from "three-mesh-bvh";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { adjacency, bounds, type Structure } from "@/lib/lab/chem/structure";
import { TextSprite } from "../apparatus";
import { LabEffects } from "../effects";
import { LabEnvironment } from "../lighting";
import type { QualityPreset } from "../lab-runtime";

// three-mesh-bvh: BVH-accelerated raycasts (falls back to the default when a geometry has no tree)
THREE.Mesh.prototype.raycast = acceleratedRaycast;
(THREE.BufferGeometry.prototype as unknown as { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree = computeBoundsTree;
(THREE.BufferGeometry.prototype as unknown as { disposeBoundsTree: typeof disposeBoundsTree }).disposeBoundsTree = disposeBoundsTree;

export type ViewMode = "ball" | "space" | "stick" | "wire" | "trace";
export type ColorBy = "element" | "chain";

export interface Pick {
  atom?: number;
  bond?: number;
}

export interface MoleculeViewerProps {
  structure: Structure;
  mode: ViewMode;
  colorBy: ColorBy;
  labels: boolean;
  q: QualityPreset;
  dark: boolean;
  pick: Pick;
  onPick: (p: Pick) => void;
  frameSignal: number;
  spin?: boolean;
}

const CHAIN_COLORS = ["#2f7fd1", "#e0702c", "#2aa876", "#c2417a", "#8a63d2", "#c9a227", "#1fa3b5", "#d14545"];

export default function MoleculeViewer(props: MoleculeViewerProps) {
  return (
    <LabCanvas q={props.q} frameloop="demand" flat={props.q.effects > 0} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }} camera={{ position: [0, 0, 20], fov: 35, near: 0.05, far: 4000 }}>
      <color attach="background" args={[props.dark ? "#0a1018" : "#f1f4f7"]} />
      <LabEnvironment preset="studio" q={props.q} />
      <Scene {...props} />
      {props.structure.atoms.length < 3000 && <LabEffects q={props.q} aoRadius={0.8} dark={props.dark} />}
    </LabCanvas>
  );
}

function atomColor(s: Structure, i: number, colorBy: ColorBy, chains: Map<string, number>) {
  const a = s.atoms[i];
  if (colorBy === "chain" && a.chain && !a.hetero) return CHAIN_COLORS[(chains.get(a.chain) ?? 0) % CHAIN_COLORS.length];
  return BY_SYMBOL[a.el]?.color ?? "#ff1493";
}

function atomRadius(el: string, mode: ViewMode, macro: boolean) {
  const e = BY_SYMBOL[el];
  if (mode === "space") return e?.vdwRadius ?? 1.8;
  if (mode === "stick") return 0.16;
  if (mode === "wire") return 0.09;
  if (mode === "trace") return 0.32;
  return (macro ? 0.22 : 0.18) + 0.2 * (e?.covalentRadius ?? 1);
}

/** three-mesh-bvh: stop at the nearest triangle per instance (setter kept outside the component). */
function enableFirstHitOnly(r: THREE.Raycaster) {
  (r as THREE.Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
}

function placeCamera(camera: THREE.PerspectiveCamera, d: number) {
  camera.position.set(0, 0, d);
  camera.near = Math.max(0.05, d / 400);
  camera.far = d * 10;
  camera.updateProjectionMatrix();
}

function Scene({ structure: s, mode, colorBy, labels, q, pick, onPick, frameSignal, spin }: MoleculeViewerProps) {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const invalidate = useThree((st) => st.invalidate);
  const raycaster = useThree((st) => st.raycaster);
  const macro = s.kind === "macro";
  const { center, radius } = useMemo(() => bounds(s), [s]);
  const chains = useMemo(() => new Map([...new Set(s.atoms.map((a) => a.chain ?? "A"))].map((c, i) => [c, i])), [s]);

  useEffect(() => {
    enableFirstHitOnly(raycaster);
  }, [raycaster]);

  // auto-frame: distance so that the bounding sphere fits the smaller of the two view angles
  useEffect(() => {
    const vfov = (camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const d = (Math.max(radius, 1.5) / Math.sin(Math.min(vfov, hfov) / 2)) * 1.05;
    placeCamera(camera, d);
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
    }
    invalidate();
  }, [s, radius, camera, controls, frameSignal, invalidate]);

  // which atoms are drawn as spheres in this mode
  const traceAtoms = useMemo(() => (mode === "trace" ? s.atoms.filter((a) => a.hetero && a.el !== "H").map((a) => a.i) : null), [s, mode]);
  const shownAtoms = useMemo(() => traceAtoms ?? s.atoms.map((a) => a.i), [s, traceAtoms]);

  // bond slots: one cylinder per bond half (coloured by its atom), ×order in ball/stick mode
  const adj = useMemo(() => adjacency(s), [s]);
  const slots = useMemo(() => {
    if (mode === "space" || mode === "wire" || mode === "trace") return [];
    const out: { bond: number; half: 0 | 1; offset: number; thin: boolean }[] = [];
    s.bonds.forEach((b, bi) => {
      const multi = mode === "ball" && !macro ? b.order : 1;
      const offs = multi === 2 ? [-1, 1] : multi === 3 ? [-1.6, 0, 1.6] : [0];
      for (const o of offs) for (const half of [0, 1] as const) out.push({ bond: bi, half, offset: o, thin: multi > 1 });
      if (mode === "ball" && !macro && b.aromatic && b.order === 1) for (const half of [0, 1] as const) out.push({ bond: bi, half, offset: 1.4, thin: true });
    });
    return out;
  }, [s, mode, macro]);

  const atomGeo = useMemo(() => {
    const seg = s.atoms.length > 2500 ? 10 : s.atoms.length > 600 ? 14 : Math.max(18, q.segments);
    const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
    (g as unknown as { computeBoundsTree: () => void }).computeBoundsTree();
    return g;
  }, [s.atoms.length, q.segments]);
  const bondGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, 1, s.atoms.length > 600 ? 8 : 14, 1, true);
    g.translate(0, 0.5, 0);
    (g as unknown as { computeBoundsTree: () => void }).computeBoundsTree();
    return g;
  }, [s.atoms.length]);
  useEffect(() => () => atomGeo.dispose(), [atomGeo]);
  useEffect(() => () => bondGeo.dispose(), [bondGeo]);

  const atomRef = useRef<THREE.InstancedMesh>(null);
  const bondRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = atomRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    shownAtoms.forEach((ai, k) => {
      const a = s.atoms[ai];
      const r = atomRadius(a.el, mode, macro) * (a.el === "H" && mode === "ball" ? 0.8 : 1);
      o.position.set(a.x - center[0], a.y - center[1], a.z - center[2]);
      o.scale.setScalar(r);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.set(atomColor(s, ai, colorBy, chains)));
    });
    m.count = shownAtoms.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [s, shownAtoms, mode, colorBy, center, macro, chains, invalidate]);

  useLayoutEffect(() => {
    const m = bondRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const side = new THREE.Vector3();
    const r0 = mode === "stick" ? 0.16 : macro ? 0.12 : 0.11;
    slots.forEach((sl, k) => {
      const b = s.bonds[sl.bond];
      const a1 = s.atoms[b.a];
      const a2 = s.atoms[b.b];
      A.set(a1.x - center[0], a1.y - center[1], a1.z - center[2]);
      B.set(a2.x - center[0], a2.y - center[1], a2.z - center[2]);
      dir.subVectors(B, A);
      const len = dir.length();
      dir.normalize();
      if (sl.offset) {
        // offset direction: in the plane of a neighbouring atom so double bonds lie in the π plane
        const nb = adj[b.a].find((x) => x !== b.b) ?? adj[b.b].find((x) => x !== b.a);
        if (nb !== undefined) {
          const n = s.atoms[nb];
          side.set(n.x - center[0], n.y - center[1], n.z - center[2]).sub(A);
          side.sub(dir.clone().multiplyScalar(side.dot(dir)));
        } else side.set(0, 0, 1).cross(dir);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(dir);
        side.normalize().multiplyScalar(sl.offset * 0.13);
      } else side.set(0, 0, 0);
      const start = sl.half === 0 ? A : A.clone().addScaledVector(dir, len / 2);
      o.position.copy(start).add(side);
      o.quaternion.setFromUnitVectors(up, dir);
      const rr = sl.thin ? r0 * 0.62 : r0;
      o.scale.set(rr, len / 2, rr);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.set(atomColor(s, sl.half === 0 ? b.a : b.b, colorBy, chains)));
    });
    m.count = slots.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [s, slots, mode, colorBy, center, adj, macro, chains, invalidate]);

  const clickAtom = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4 || e.instanceId === undefined) return;
    const ai = shownAtoms[e.instanceId];
    if (ai !== undefined) onPick({ atom: ai });
  };
  const clickBond = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4 || e.instanceId === undefined) return;
    const sl = slots[e.instanceId];
    if (sl) onPick({ bond: sl.bond });
  };

  const sel = pick.atom !== undefined ? s.atoms[pick.atom] : null;
  const selBond = pick.bond !== undefined ? s.bonds[pick.bond] : null;
  const showLabels = labels && s.atoms.length <= 160;

  return (
    <>
      <OrbitControls makeDefault enableDamping={false} autoRotate={!!spin} autoRotateSpeed={1.2} minDistance={0.5} maxDistance={Math.max(60, radius * 12)} />
      {spin && <Spinner />}
      <instancedMesh key={`a-${shownAtoms.length}-${mode}`} ref={atomRef} args={[atomGeo, undefined, Math.max(1, shownAtoms.length)]} onClick={clickAtom}>
        <meshPhysicalMaterial roughness={mode === "space" ? 0.45 : 0.28} metalness={0} clearcoat={mode === "space" ? 0.2 : 0.6} clearcoatRoughness={0.25} />
      </instancedMesh>
      {slots.length > 0 && (
        <instancedMesh key={`b-${slots.length}-${mode}`} ref={bondRef} args={[bondGeo, undefined, slots.length]} onClick={clickBond}>
          <meshPhysicalMaterial roughness={0.35} clearcoat={0.4} />
        </instancedMesh>
      )}
      {mode === "wire" && <Wire s={s} center={center} colorBy={colorBy} chains={chains} />}
      {mode === "trace" && <Trace s={s} center={center} colorBy={colorBy} chains={chains} />}
      {sel && (
        <mesh position={[sel.x - center[0], sel.y - center[1], sel.z - center[2]]}>
          <sphereGeometry args={[atomRadius(sel.el, mode === "trace" ? "ball" : mode, macro) * 1.35 + 0.08, 24, 18]} />
          <meshBasicMaterial color="#ffb020" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}
      {selBond && <BondHalo s={s} b={selBond} center={center} />}
      {showLabels &&
        s.atoms.map((a) =>
          a.el === "H" ? null : (
            <TextSprite key={a.i} text={`${a.el}${a.i + 1}${a.charge ? (a.charge > 0 ? "+" : "−") : ""}`} position={[a.x - center[0], a.y - center[1] + atomRadius(a.el, mode, macro) + 0.22, a.z - center[2]]} height={0.32} mono />
          ),
        )}
    </>
  );
}

/** Keeps a demand-driven canvas rendering while auto-rotate is on. */
function Spinner() {
  const invalidate = useThree((st) => st.invalidate);
  useEffect(() => {
    let id = 0;
    const loop = () => {
      invalidate();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [invalidate]);
  return null;
}

function BondHalo({ s, b, center }: { s: Structure; b: Structure["bonds"][number]; center: [number, number, number] }) {
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(s.atoms[b.a].x - center[0], s.atoms[b.a].y - center[1], s.atoms[b.a].z - center[2]);
    const B = new THREE.Vector3(s.atoms[b.b].x - center[0], s.atoms[b.b].y - center[1], s.atoms[b.b].z - center[2]);
    const d = new THREE.Vector3().subVectors(B, A);
    return { pos: A.clone().add(B).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), len: d.length() };
  }, [s, b, center]);
  return (
    <mesh position={pos} quaternion={quat}>
      <cylinderGeometry args={[0.3, 0.3, len, 18, 1, true]} />
      <meshBasicMaterial color="#ffb020" transparent opacity={0.35} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Wire({ s, center, colorBy, chains }: { s: Structure; center: [number, number, number]; colorBy: ColorBy; chains: Map<string, number> }) {
  const geo = useMemo(() => {
    const pos = new Float32Array(s.bonds.length * 12);
    const col = new Float32Array(s.bonds.length * 12);
    const c = new THREE.Color();
    s.bonds.forEach((b, k) => {
      const A = s.atoms[b.a];
      const B = s.atoms[b.b];
      const M = [(A.x + B.x) / 2 - center[0], (A.y + B.y) / 2 - center[1], (A.z + B.z) / 2 - center[2]];
      const pa = [A.x - center[0], A.y - center[1], A.z - center[2]];
      const pb = [B.x - center[0], B.y - center[1], B.z - center[2]];
      pos.set([...pa, ...M, ...M, ...pb], k * 12);
      c.set(atomColor(s, b.a, colorBy, chains));
      const ca = [c.r, c.g, c.b];
      c.set(atomColor(s, b.b, colorBy, chains));
      const cb = [c.r, c.g, c.b];
      col.set([...ca, ...ca, ...cb, ...cb], k * 12);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, [s, center, colorBy, chains]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial vertexColors toneMapped={false} />
    </lineSegments>
  );
}

/** Backbone trace: smooth tube through Cα (proteins) or P (nucleic acids), split at chain breaks. */
function Trace({ s, center, colorBy, chains }: { s: Structure; center: [number, number, number]; colorBy: ColorBy; chains: Map<string, number> }) {
  const tubes = useMemo(() => {
    const segs: { pts: THREE.Vector3[]; color: string }[] = [];
    let cur: THREE.Vector3[] = [];
    let curChain = "";
    let curColor = "#888";
    let last: THREE.Vector3 | null = null;
    const flush = () => {
      if (cur.length >= 2) segs.push({ pts: cur, color: curColor });
      cur = [];
    };
    for (const a of s.atoms) {
      if (a.hetero) continue;
      const isCa = a.name === "CA" && a.el === "C";
      const isP = a.name === "P" && a.el === "P";
      if (!isCa && !isP) continue;
      const v = new THREE.Vector3(a.x - center[0], a.y - center[1], a.z - center[2]);
      const gap = isP ? 8 : 4.3;
      if (a.chain !== curChain || (last && last.distanceTo(v) > gap)) {
        flush();
        curChain = a.chain ?? "";
        curColor = colorBy === "chain" ? CHAIN_COLORS[(chains.get(curChain) ?? 0) % CHAIN_COLORS.length] : isP ? "#e0702c" : "#2f7fd1";
      }
      cur.push(v);
      last = v;
    }
    flush();
    return segs.map((sg) => {
      const curve = new THREE.CatmullRomCurve3(sg.pts, false, "centripetal");
      return { geo: new THREE.TubeGeometry(curve, Math.min(4000, sg.pts.length * 6), 0.42, 10, false), color: sg.color };
    });
  }, [s, center, colorBy, chains]);
  useEffect(() => () => tubes.forEach((t) => t.geo.dispose()), [tubes]);
  return (
    <>
      {tubes.map((t, i) => (
        <mesh key={i} geometry={t.geo}>
          <meshPhysicalMaterial color={t.color} roughness={0.35} clearcoat={0.5} />
        </mesh>
      ))}
    </>
  );
}
