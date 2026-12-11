"use client";

/*
 * Molecular Studio 3D viewport. Atoms/bonds are instanced; clicks on empty space place an atom on
 * the plane through the orbit target facing the camera. Visual standard: CPK colours (Jmol),
 * radii from covalent (ball-and-stick, stick) and van der Waals (space-filling) radii.
 */

import { useEffect, useMemo, useRef } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { LabCanvas } from "../lab-canvas";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { type SMol, type Vec } from "@/lib/lab/molstudio";
import { TextSprite } from "../apparatus";
import { LabEffects } from "../effects";
import { LabEnvironment } from "../lighting";
import type { QualityPreset } from "../lab-runtime";

export type StudioView = "ball" | "space" | "stick" | "wire";

export interface StudioCanvasProps {
  mol: SMol;
  view: StudioView;
  q: QualityPreset;
  dark: boolean;
  labels: boolean;
  selected: number[];
  problems: Set<number>;
  onAtom: (id: number, e: ThreeEvent<MouseEvent>) => void;
  onEmpty: (p: Vec) => void;
  onBond?: (a: number, b: number) => void;
  resetSignal?: number;
  interactive?: boolean;
}

export default function StudioCanvas(props: StudioCanvasProps) {
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }} camera={{ position: [0, 0, 9], fov: 40 }}>
      <color attach="background" args={[props.dark ? "#0b1220" : "#eef1f5"]} />
      <LabEnvironment preset="studio" q={props.q} />
      <Scene {...props} />
      <LabEffects q={props.q} aoRadius={0.6} dark={props.dark} />
    </LabCanvas>
  );
}

function radius(el: string, view: StudioView) {
  const e = BY_SYMBOL[el];
  if (view === "space") return (e?.vdwRadius ?? 1.8) * 0.95;
  if (view === "stick") return 0.13;
  if (view === "wire") return 0.05;
  return Math.min(0.55, 0.2 + 0.26 * (e?.covalentRadius ?? 1));
}

function Scene({ mol, view, labels, selected, problems, onAtom, onEmpty, onBond, resetSignal, interactive = true }: StudioCanvasProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const atomRef = useRef<THREE.InstancedMesh>(null);
  const bondRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (resetSignal) {
      camera.position.set(0, 0, 9);
      controls.current?.target.set(0, 0, 0);
      controls.current?.update();
    }
  }, [resetSignal, camera]);

  const byId = useMemo(() => new Map(mol.atoms.map((a) => [a.id, a])), [mol]);
  const bondSlots = useMemo(
    () =>
      mol.bonds.flatMap((b) => {
        const n = view === "space" ? 0 : view === "wire" || view === "stick" ? 1 : b.order === 1.5 ? 2 : b.order;
        return Array.from({ length: n }, (_, k) => ({ b, k, n }));
      }),
    [mol, view],
  );

  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    mol.atoms.forEach((a, i) => {
      const r = radius(a.el, view) * (selected.includes(a.id) ? 1.15 : 1);
      m.compose(new THREE.Vector3(...a.pos), q, s.setScalar(r));
      atomRef.current?.setMatrixAt(i, m);
      atomRef.current?.setColorAt(i, c.set(problems.has(a.id) ? "#ef4444" : (BY_SYMBOL[a.el]?.color ?? "#ff1493")));
    });
    if (atomRef.current) {
      atomRef.current.instanceMatrix.needsUpdate = true;
      if (atomRef.current.instanceColor) atomRef.current.instanceColor.needsUpdate = true;
      atomRef.current.computeBoundingSphere();
    }
    const up = new THREE.Vector3(0, 1, 0);
    bondSlots.forEach(({ b, k, n }, i) => {
      const A = byId.get(b.a);
      const B = byId.get(b.b);
      if (!A || !B) return;
      const pa = new THREE.Vector3(...A.pos);
      const pb = new THREE.Vector3(...B.pos);
      const d = pb.clone().sub(pa);
      const L = d.length();
      q.setFromUnitVectors(up, d.clone().normalize());
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const off = n > 1 ? (k - (n - 1) / 2) * 0.16 : 0;
      const rr = view === "wire" ? 0.02 : view === "stick" ? 0.13 : n > 1 ? 0.06 : 0.09;
      m.compose(pa.clone().add(pb).multiplyScalar(0.5).addScaledVector(side, off), q, s.set(rr / 0.1, L, rr / 0.1));
      bondRef.current?.setMatrixAt(i, m);
      bondRef.current?.setColorAt(i, c.set(b.order === 1.5 && k === 1 ? "#a78bfa" : "#b9bec7"));
    });
    if (bondRef.current) {
      bondRef.current.instanceMatrix.needsUpdate = true;
      if (bondRef.current.instanceColor) bondRef.current.instanceColor.needsUpdate = true;
      bondRef.current.computeBoundingSphere();
    }
  }, [mol, view, selected, problems, bondSlots, byId]);

  const placePlane = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive) return;
    const target = controls.current?.target ?? new THREE.Vector3();
    const n = camera.getWorldDirection(new THREE.Vector3()).negate();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, target);
    const hit = new THREE.Vector3();
    if (e.ray.intersectPlane(plane, hit)) onEmpty([hit.x, hit.y, hit.z]);
  };

  return (
    <>
      <OrbitControls ref={controls} makeDefault enableDamping minDistance={2} maxDistance={40} />
      {/* invisible catcher for clicks on empty space */}
      <mesh
        onClick={(e) => {
          if (e.delta > 4) return; // a drag that rotated the view
          e.stopPropagation();
          placePlane(e);
        }}
      >
        <sphereGeometry args={[60, 8, 6]} />
        <meshBasicMaterial side={THREE.BackSide} transparent opacity={0} depthWrite={false} />
      </mesh>
      <instancedMesh
        key={`a${mol.atoms.length}`}
        ref={atomRef}
        args={[undefined, undefined, Math.max(1, mol.atoms.length)]}
        visible={mol.atoms.length > 0}
        onClick={(e) => {
          const a = e.instanceId === undefined ? undefined : mol.atoms[e.instanceId];
          if (e.delta > 4 || !a) return; // empty workspace: let the click reach the placement catcher
          e.stopPropagation();
          onAtom(a.id, e);
        }}
      >
        <sphereGeometry args={[1, 32, 24]} />
        <meshPhysicalMaterial roughness={0.3} metalness={0} clearcoat={0.6} clearcoatRoughness={0.25} />
      </instancedMesh>
      <instancedMesh
        key={`b${bondSlots.length}`}
        ref={bondRef}
        args={[undefined, undefined, Math.max(1, bondSlots.length)]}
        visible={bondSlots.length > 0}
        onClick={(e) => {
          const slot = e.instanceId === undefined ? undefined : bondSlots[e.instanceId];
          if (!onBond || e.delta > 4 || !slot) return;
          e.stopPropagation();
          onBond(slot.b.a, slot.b.b);
        }}
      >
        <cylinderGeometry args={[0.1, 0.1, 1, 14]} />
        <meshStandardMaterial roughness={0.35} metalness={0.1} />
      </instancedMesh>
      {selected.map((id) => {
        const a = byId.get(id);
        return a ? (
          <mesh key={id} position={a.pos}>
            <sphereGeometry args={[radius(a.el, view) * 1.45, 24, 16]} />
            <meshBasicMaterial color="#ffb020" transparent opacity={0.28} depthWrite={false} />
          </mesh>
        ) : null;
      })}
      {labels && mol.atoms.length <= 80 && mol.atoms.map((a) => <TextSprite key={a.id} text={`${a.el}${a.charge ? (a.charge > 0 ? "+" : "−") : ""}${a.id}`} position={[a.pos[0], a.pos[1] + radius(a.el, view) + 0.25, a.pos[2]]} height={0.28} mono />)}
    </>
  );
}
