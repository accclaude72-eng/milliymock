"use client";

import { LabEffects } from "./effects";
/*
 * Molecular viewer + reaction animation. All atoms are one InstancedMesh and all bonds another, so
 * even large equations stay at two draw calls. Positions are a pure function of the clock.
 */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { LabCanvas } from "./lab-canvas";
import { OrbitControls } from "@react-three/drei";
import { TextSprite } from "./apparatus";
import { prettyFormula } from "@/lib/lab/formula";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Analysis } from "@/lib/lab/analyze";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { buildReactionModel, speciesColor, type ReactionModel } from "./molecule-model";
import { smoothstep, type LabClock, type QualityPreset } from "./lab-runtime";

export type MolMode = "ball" | "space" | "particle";

export interface PickedAtom {
  index: number;
  el: string;
  charge: number;
  species: number;
  degree: number;
}

export interface MoleculeProps {
  analysis: Analysis;
  clock: LabClock;
  q: QualityPreset;
  mode: MolMode;
  resetSignal: number;
  onPick: (a: PickedAtom | null) => void;
  picked: number | null;
  dark: boolean;
  onCanvas?: (c: HTMLCanvasElement) => void;
}

export default function MoleculeScene(props: MoleculeProps) {
  const model = useMemo(() => buildReactionModel(props.analysis), [props.analysis]);
  const dist = model.extent * 1.9 + 3;
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0}
      gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }}
      camera={{ position: [0, 0, dist], fov: 40, near: 0.1, far: 500 }}
      onCreated={({ gl }) => props.onCanvas?.(gl.domElement)}
      onPointerMissed={() => props.onPick(null)}
    >
      <color attach="background" args={[props.dark ? "#0b1220" : "#f3f5f8"]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[5, 8, 10]} intensity={1.6} />
      <directionalLight position={[-6, -3, 4]} intensity={0.5} color="#9ec5ff" />
      <Atoms {...props} model={model} dist={dist} />
      <LabEffects q={props.q} aoRadius={1.2} dark={props.dark} />
    </LabCanvas>
  );
}

function Atoms({ analysis, clock, q, mode, resetSignal, onPick, picked, model, dist }: MoleculeProps & { model: ReactionModel; dist: number }) {
  const atomMesh = useRef<THREE.InstancedMesh>(null);
  const bondMesh = useRef<THREE.InstancedMesh>(null);
  const molMesh = useRef<THREE.InstancedMesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const controls = useRef<OrbitControlsImpl>(null);
  const phaseRef = useRef<0 | 1 | 2>(0);

  useEffect(() => {
    controls.current?.saveState();
  }, []);
  useEffect(() => {
    if (resetSignal) controls.current?.reset();
  }, [resetSignal]);

  const segs = model.atoms.length > 160 ? Math.max(10, q.segments - 10) : q.segments; // simple LOD
  const bondSlots = useMemo(() => model.bonds.reduce((s, b) => s + Math.min(b.order, 3), 0), [model]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), dir: new THREE.Vector3(), side: new THREE.Vector3() }), []);
  const positions = useMemo(() => model.atoms.map(() => new THREE.Vector3()), [model]);

  // per-instance colours once
  useEffect(() => {
    const c = new THREE.Color();
    model.atoms.forEach((a, i) => atomMesh.current?.setColorAt(i, c.set(BY_SYMBOL[a.el]?.color ?? "#ff1493")));
    if (atomMesh.current?.instanceColor) atomMesh.current.instanceColor.needsUpdate = true;
    model.molecules.forEach((m, i) => molMesh.current?.setColorAt(i, c.set(speciesColor(analysis.species[m.species]))));
    if (molMesh.current?.instanceColor) molMesh.current.instanceColor.needsUpdate = true;
  }, [model, analysis, mode]);

  const radius = (el: string) => {
    const e = BY_SYMBOL[el];
    if (mode === "space") return (e?.vdwRadius ?? 1.8) * 0.9;
    return Math.min(0.62, 0.2 + 0.28 * (e?.covalentRadius ?? 1));
  };

  useFrame(() => {
    const t = clock.t;
    const [r0, r1] = analysis.experiment?.reaction ?? [0, 1];
    const p = Math.max(0, Math.min(1, (t - r0) / Math.max(0.001, r1 - r0)));
    const ph: 0 | 1 | 2 = p <= 0.02 ? 0 : p >= 0.98 ? 2 : 1;
    phaseRef.current = ph;
    const vib = smoothstep(0.02, 0.25, p) * (1 - smoothstep(0.3, 0.42, p));
    const move = smoothstep(0.35, 0.8, p);
    const showAtoms = mode !== "particle";

    model.atoms.forEach((a, i) => {
      const pos = positions[i];
      pos.set(a.start[0], a.start[1], a.start[2]).lerp(tmp.a.set(a.end[0], a.end[1], a.end[2]), move);
      const arc = Math.sin(Math.PI * move) * (1.2 + (i % 3) * 0.4);
      pos.z += arc;
      if (vib > 0) {
        pos.x += Math.sin(t * 31 + i * 1.7) * 0.08 * vib;
        pos.y += Math.cos(t * 27 + i * 2.3) * 0.08 * vib;
      }
      let s = showAtoms ? radius(a.el) : 0.0001;
      if (a.fade === "out") s *= 1 - smoothstep(0.3, 0.6, p);
      if (a.fade === "in") s *= smoothstep(0.5, 0.8, p);
      if (picked === i) s *= 1.15;
      tmp.m.compose(pos, tmp.q.identity(), tmp.s.setScalar(Math.max(s, 0.0001)));
      atomMesh.current?.setMatrixAt(i, tmp.m);
    });
    if (atomMesh.current) atomMesh.current.instanceMatrix.needsUpdate = true;

    // bonds: cylinders between current atom positions
    let k = 0;
    const showBonds = mode === "ball";
    for (const b of model.bonds) {
      const grow = b.kind === "keep" ? 1 : b.kind === "break" ? 1 - smoothstep(0.25, 0.45, p) : smoothstep(0.72, 0.92, p);
      const pa = positions[b.a];
      const pb = positions[b.b];
      tmp.dir.subVectors(pb, pa);
      const len = tmp.dir.length();
      tmp.dir.normalize();
      tmp.q.setFromUnitVectors(tmp.up, tmp.dir);
      tmp.side.set(1, 0, 0).applyQuaternion(tmp.q);
      const n = Math.min(b.order, 3);
      for (let j = 0; j < n; j++) {
        const off = (j - (n - 1) / 2) * 0.14;
        tmp.p.addVectors(pa, pb).multiplyScalar(0.5).addScaledVector(tmp.side, off);
        const r = showBonds && grow > 0.001 && len < 4.5 ? (n > 1 ? 0.055 : 0.085) * grow : 0.00001;
        tmp.m.compose(tmp.p, tmp.q, tmp.s.set(r / 0.1, len, r / 0.1));
        bondMesh.current?.setMatrixAt(k++, tmp.m);
      }
    }
    if (bondMesh.current) bondMesh.current.instanceMatrix.needsUpdate = true;

    // particle mode: one sphere per molecule, reactants shrink, products grow
    model.molecules.forEach((m, i) => {
      const vis = mode !== "particle" ? 0 : m.side === "reactant" ? 1 - smoothstep(0.35, 0.6, p) : smoothstep(0.55, 0.85, p);
      const r = (0.55 + 0.3 * Math.cbrt(m.atoms.length)) * vis;
      tmp.m.compose(tmp.p.set(...m.center), tmp.q.identity(), tmp.s.setScalar(Math.max(r, 0.0001)));
      molMesh.current?.setMatrixAt(i, tmp.m);
    });
    if (molMesh.current) molMesh.current.instanceMatrix.needsUpdate = true;

    if (halo.current) {
      halo.current.visible = picked !== null && mode !== "particle";
      if (picked !== null && positions[picked]) {
        halo.current.position.copy(positions[picked]);
        halo.current.scale.setScalar(radius(model.atoms[picked].el) * 1.45);
      }
    }
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const i = e.instanceId;
    if (i === undefined) return;
    const a = model.atoms[i];
    const after = phaseRef.current === 2 && a.to;
    onPick({ index: i, el: a.el, charge: a.charge, species: after ? a.to!.species : a.from.species, degree: after ? a.degreeTo : a.degreeFrom });
  };

  return (
    <>
      <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.1} minDistance={2} maxDistance={dist * 3} />
      <instancedMesh key={`a${segs}-${model.atoms.length}`} ref={atomMesh} args={[undefined, undefined, model.atoms.length]} onClick={click} frustumCulled={false}>
        <sphereGeometry args={[1, segs, Math.round(segs * 0.75)]} />
        <meshStandardMaterial roughness={0.35} metalness={0.05} />
      </instancedMesh>
      <instancedMesh key={`b${bondSlots}`} ref={bondMesh} args={[undefined, undefined, Math.max(1, bondSlots)]} frustumCulled={false}>
        <cylinderGeometry args={[0.1, 0.1, 1, 10]} />
        <meshStandardMaterial color="#b9bec7" roughness={0.4} />
      </instancedMesh>
      <instancedMesh key={`m${model.molecules.length}`} ref={molMesh} args={[undefined, undefined, model.molecules.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 24, 18]} />
        <meshStandardMaterial roughness={0.3} transparent opacity={0.92} />
      </instancedMesh>
      <mesh ref={halo} visible={false}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshBasicMaterial color="#ffb020" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      {model.molecules.map((m, i) => (
        <LabelSlot key={i} side={m.side} phase={phaseRef} text={prettyFormula(analysis.species[m.species].formula.text) + (m.side === "product" && analysis.species[m.species].state === "g" ? " ↑ gaz" : "")} position={[m.center[0], m.center[1] - m.radius - 0.45, m.center[2] + 0.5]} />
      ))}
    </>
  );
}

function LabelSlot({ side, phase, text, position }: { side: "reactant" | "product"; phase: React.RefObject<0 | 1 | 2>; text: string; position: [number, number, number] }) {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = (phase.current === 0 && side === "reactant") || (phase.current === 2 && side === "product");
  });
  return <TextSprite text={text} height={0.75} position={position} spriteRef={ref} mono />;
}
