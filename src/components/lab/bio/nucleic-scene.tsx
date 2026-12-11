"use client";

/*
 * 3D nucleic-acid explorer. Units: 1 scene unit = 1 nm. Helices are generated from the measured
 * helix parameters (rise, twist, diameter, base-pair displacement) along any curved axis, so the
 * same builder draws straight A/B/Z helices, nucleosome superhelices and RNA stems.
 * Large assemblies (ribosome, spliceosome, Cas9 …) are schematic protein/RNA "blobs".
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { LabCanvas } from "../lab-canvas";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { AMINO, HELIX_FORMS, MT_GENES, MT_LENGTH, RNA_PAIR, translate, type HelixForm, type V3 } from "@/lib/lab/bio/nucleic";
import { rng } from "@/lib/lab/bio/microscope";
import { TextSprite } from "../apparatus";
import { LabEffects } from "../effects";
import type { LabClock, QualityPreset } from "../lab-runtime";

const BASE_COL: Record<string, string> = { A: "#e74c3c", T: "#f1c40f", U: "#e67e22", G: "#2ecc71", C: "#3498db", N: "#9ca3af" };
const DNA_PAIR: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
const KIND_COL = { nonpolar: "#f4a261", polar: "#2a9d8f", acidic: "#e63946", basic: "#457b9d", stop: "#999" } as const;

export interface NucleicProps {
  type: string;
  q: QualityPreset;
  clock: LabClock;
  seq: string; // DNA coding strand (A,T,G,C)
  labels: boolean;
  dark: boolean;
  resetSignal: number;
}

const CAMERA: Record<string, [number, number, number]> = {
  "b-dna": [10, 2, 12], "a-dna": [10, 2, 12], "z-dna": [10, 2, 12], "ss-dna": [0, 4, 22], circular: [0, 26, 22], plasmid: [0, 14, 14], mtdna: [0, 18, 16], nucleosome: [0, 8, 18], chromatin: [0, 10, 40], chromosome: [0, 0, 26], g4: [5, 4, 8],
  mrna: [0, 6, 30], "pre-mrna": [0, 6, 34], trna: [3, 2, 14], rrna: [0, 8, 46], snrna: [0, 10, 40], snorna: [0, 6, 22], mirna: [0, 6, 22], sirna: [0, 3, 14], pirna: [0, 6, 16], lncrna: [0, 8, 34], ribozyme: [0, 4, 16], grna: [0, 8, 30],
  replication: [0, 8, 32], transcription: [0, 8, 32], translation: [0, 10, 40],
};

export default function NucleicScene(props: NucleicProps) {
  const cam = CAMERA[props.type] ?? [0, 4, 20];
  return (
    <LabCanvas q={props.q} flat={props.q.effects > 0} gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true }} camera={{ position: cam, fov: 40, near: 0.05, far: 500 }}>
      <color attach="background" args={[props.dark ? "#0b1220" : "#f3f5f8"]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[8, 12, 10]} intensity={1.6} />
      <directionalLight position={[-10, -4, -6]} intensity={0.45} color="#9ec5ff" />
      <Rig {...props} cam={cam} />
      <LabEffects q={props.q} aoRadius={0.8} dark={props.dark} />
    </LabCanvas>
  );
}

function Rig(props: NucleicProps & { cam: [number, number, number] }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(...props.cam);
    controls.current?.target.set(0, 0, 0);
    controls.current?.update();
    controls.current?.saveState();
  }, [props.type, camera]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (props.resetSignal) controls.current?.reset();
  }, [props.resetSignal]);
  return (
    <>
      <OrbitControls ref={controls} makeDefault enableDamping minDistance={2} maxDistance={140} />
      <Model {...props} />
    </>
  );
}

/* ------------------------------------------------------------------ primitives */

const v3 = (p: V3) => new THREE.Vector3(...p);

function Label({ text, at, size = 0.7, show = true }: { text: string; at: V3; size?: number; show?: boolean }) {
  if (!show) return null;
  return <TextSprite text={text} position={at} height={size} />;
}

/** Instanced spheres (single material, optional per-instance colours). */
function Beads({ points, radius, color, colors, opacity = 1 }: { points: THREE.Vector3[]; radius: number; color?: string; colors?: string[]; opacity?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    points.forEach((p, i) => {
      ref.current?.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
      if (colors) ref.current?.setColorAt(i, c.set(colors[i] ?? "#ccc"));
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    }
  }, [points, colors]);
  if (!points.length) return null;
  return (
    <instancedMesh key={points.length} ref={ref} args={[undefined, undefined, points.length]} frustumCulled={false}>
      <sphereGeometry args={[radius, 12, 9]} />
      <meshStandardMaterial color={colors ? "#ffffff" : color} roughness={0.45} transparent={opacity < 1} opacity={opacity} />
    </instancedMesh>
  );
}

/** Instanced rods between pairs of points. */
function Rods({ pairs, radius, colors }: { pairs: [THREE.Vector3, THREE.Vector3][]; radius: number; colors: string[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    pairs.forEach(([a, b], i) => {
      const d = b.clone().sub(a);
      const L = d.length();
      q.setFromUnitVectors(up, d.normalize());
      m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, Math.max(L, 0.001), 1));
      ref.current?.setMatrixAt(i, m);
      ref.current?.setColorAt(i, c.set(colors[i] ?? "#ccc"));
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    }
  }, [pairs, colors]);
  if (!pairs.length) return null;
  return (
    <instancedMesh key={pairs.length} ref={ref} args={[undefined, undefined, pairs.length]} frustumCulled={false}>
      <cylinderGeometry args={[radius, radius, 1, 8]} />
      <meshStandardMaterial roughness={0.5} />
    </instancedMesh>
  );
}

function Tube({ points, radius, color, closed = false, opacity = 1 }: { points: THREE.Vector3[]; radius: number; color: string; closed?: boolean; opacity?: number }) {
  const curve = useMemo(() => (points.length > 1 ? new THREE.CatmullRomCurve3(points, closed) : null), [points, closed]);
  if (!curve) return null;
  return (
    <mesh>
      <tubeGeometry args={[curve, Math.max(32, points.length * 4), radius, 8, closed]} />
      <meshStandardMaterial color={color} roughness={0.4} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
}

/**
 * Double helix following an arbitrary axis path. Strand 1 carries `seq`, strand 2 its complement.
 * `form` sets rise, twist, radius and the base-pair displacement (A/B/Z/RNA).
 */
function Duplex({ axis, form, seq, closed = false, colors = ["#5b6b82", "#8a9ab0"], pairsOnly = false, rna = false }: { axis: V3[]; form: HelixForm; seq?: string; closed?: boolean; colors?: [string, string]; pairsOnly?: boolean; rna?: boolean }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(axis.map(v3), closed);
    const L = curve.getLength();
    const n = Math.max(2, Math.floor(L / form.rise));
    const frames = curve.computeFrenetFrames(n, closed);
    const r = form.diameter / 2 - 0.1;
    const sign = form.hand === "chap" ? -1 : 1;
    const twist = (2 * Math.PI) / form.bpTurn;
    const off = (form.strandOffset * Math.PI) / 180;
    const s1: THREE.Vector3[] = [];
    const s2: THREE.Vector3[] = [];
    const rods: [THREE.Vector3, THREE.Vector3][] = [];
    const cols: string[] = [];
    let ang = 0;
    const pair = rna ? RNA_PAIR : DNA_PAIR;
    for (let i = 0; i < n; i++) {
      const u = closed ? i / n : i / (n - 1);
      const p = curve.getPointAt(Math.min(1, u));
      const N = frames.normals[Math.min(i, frames.normals.length - 1)];
      const B = frames.binormals[Math.min(i, frames.binormals.length - 1)];
      const zig = form.id === "Z" ? (i % 2 ? 0.12 : -0.12) : 0;
      const at = (a: number, rr: number) => p.clone().addScaledVector(N, Math.cos(a) * rr).addScaledVector(B, Math.sin(a) * rr);
      const p1 = at(ang, r + zig);
      const p2 = at(ang + sign * off, r - zig);
      const mid = at(ang + (sign * off) / 2 + Math.PI, form.displacement);
      s1.push(p1);
      s2.push(p2);
      const b1 = seq ? (seq[i % seq.length] ?? "N") : "ATGC"[i % 4];
      const b2 = pair[b1] ?? "N";
      rods.push([p1, mid], [p2, mid]);
      cols.push(BASE_COL[b1] ?? "#999", BASE_COL[b2] ?? "#999");
      ang += sign * (form.id === "Z" ? (i % 2 ? twist * 1.7 : twist * 0.3) : twist);
    }
    return { s1, s2, rods, cols };
  }, [axis, form, seq, closed, rna]);
  return (
    <group>
      {!pairsOnly && <Tube points={geo.s1} radius={0.12} color={colors[0]} closed={closed} />}
      {!pairsOnly && <Tube points={geo.s2} radius={0.12} color={colors[1]} closed={closed} />}
      <Beads points={geo.s1} radius={0.17} color={colors[0]} />
      <Beads points={geo.s2} radius={0.17} color={colors[1]} />
      <Rods pairs={geo.rods} radius={0.09} colors={geo.cols} />
    </group>
  );
}

/** Single strand with base stubs (ssDNA / RNA). */
function Strand({ axis, seq, color = "#d97706", spacing = 0.6, closed = false }: { axis: V3[]; seq: string; color?: string; spacing?: number; closed?: boolean }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(axis.map(v3), closed);
    const n = Math.max(2, Math.floor(curve.getLength() / spacing));
    const frames = curve.computeFrenetFrames(n, closed);
    const pts: THREE.Vector3[] = [];
    const rods: [THREE.Vector3, THREE.Vector3][] = [];
    const cols: string[] = [];
    for (let i = 0; i < n; i++) {
      const p = curve.getPointAt(closed ? i / n : i / (n - 1));
      const N = frames.normals[Math.min(i, frames.normals.length - 1)];
      const B = frames.binormals[Math.min(i, frames.binormals.length - 1)];
      const a = i * 0.9;
      const dir = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      pts.push(p);
      rods.push([p, p.clone().addScaledVector(dir, 0.55)]);
      const b = seq[i % Math.max(1, seq.length)] ?? "N";
      cols.push(BASE_COL[b] ?? "#999");
    }
    return { pts, rods, cols };
  }, [axis, seq, spacing, closed]);
  return (
    <group>
      <Tube points={geo.pts} radius={0.11} color={color} closed={closed} />
      <Beads points={geo.pts} radius={0.16} color={color} />
      <Rods pairs={geo.rods} radius={0.08} colors={geo.cols} />
    </group>
  );
}

/** Schematic macromolecule: cluster of spheres filling an ellipsoid. */
function Blob({ center, radii, color, seed = 1, n = 90, opacity = 1 }: { center: V3; radii: V3; color: string; seed?: number; n?: number; opacity?: number }) {
  const pts = useMemo(() => {
    const r = rng(seed);
    const out: THREE.Vector3[] = [];
    let guard = 0;
    while (out.length < n && guard++ < n * 30) {
      const x = r() * 2 - 1;
      const y = r() * 2 - 1;
      const z = r() * 2 - 1;
      if (x * x + y * y + z * z > 1) continue;
      out.push(new THREE.Vector3(center[0] + x * radii[0], center[1] + y * radii[1], center[2] + z * radii[2]));
    }
    return out;
  }, [center, radii, seed, n]);
  const rad = (Math.min(...radii) * 0.42) / Math.cbrt(n / 60);
  return <Beads points={pts} radius={Math.max(0.35, rad)} color={color} opacity={opacity} />;
}

/** Hairpin: duplex stem + loop, built from the RNA A-form. */
function Hairpin({ base, dir, stemBp, loopNt, seq = "GCAUGCAUCG", color = "#d97706" }: { base: V3; dir: V3; stemBp: number; loopNt: number; seq?: string; color?: string }) {
  const d = new THREE.Vector3(...dir).normalize();
  const L = stemBp * HELIX_FORMS.RNA.rise;
  const top = v3(base).addScaledVector(d, L);
  const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
  const loopR = Math.max(0.9, (loopNt * 0.6) / (2 * Math.PI));
  const loop: V3[] = [];
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI - (k / 12) * Math.PI; // semicircle from one strand end to the other
    const p = top.clone().addScaledVector(side, Math.cos(a) * loopR).addScaledVector(d, Math.sin(a) * loopR);
    loop.push(p.toArray() as V3);
  }
  return (
    <group>
      <Duplex axis={[base, top.toArray() as V3]} form={HELIX_FORMS.RNA} seq={seq} rna colors={[color, "#f0a35e"]} />
      <Strand axis={loop} seq={seq.slice(0, loopNt)} color={color} spacing={0.55} />
    </group>
  );
}

/* ------------------------------------------------------------------ models */

function Model({ type, seq, labels, clock }: NucleicProps) {
  const L = labels;
  const dnaSeq = seq || "ATGCGTACGTTAGC";
  switch (type) {
    case "b-dna":
    case "a-dna":
    case "z-dna": {
      const form = HELIX_FORMS[type === "b-dna" ? "B" : type === "a-dna" ? "A" : "Z"];
      const s = type === "z-dna" ? "CGCGCGCGCGCGCGCGCGCGCGCG" : dnaSeq.repeat(Math.ceil(24 / dnaSeq.length)).slice(0, 24);
      const h = 24 * form.rise;
      return (
        <group>
          <Duplex axis={[[0, -h / 2, 0], [0, h / 2, 0]]} form={form} seq={s} />
          <mesh>
            <cylinderGeometry args={[0.03, 0.03, h + 1, 6]} />
            <meshBasicMaterial color="#94a3b8" />
          </mesh>
          <Label show={L} text={`${form.uz}: ${form.hand} spiral`} at={[0, h / 2 + 1.4, 0]} />
          <Label show={L} text={`1 o‘ram = ${form.bpTurn} juft, ${form.pitch.toFixed(2).replace(".", ",")} nm`} at={[form.diameter + 1.6, 0, 0]} size={0.5} />
          <Label show={L} text={`Ø ${form.diameter.toString().replace(".", ",")} nm`} at={[0, -h / 2 - 1.2, 0]} size={0.55} />
          <Label show={L} text="5′" at={[1.4, -h / 2, 0]} size={0.5} />
          <Label show={L} text="3′" at={[1.4, h / 2, 0]} size={0.5} />
        </group>
      );
    }
    case "ss-dna": {
      const pts: V3[] = Array.from({ length: 14 }, (_, i) => [i * 2 - 13, Math.sin(i * 0.9) * 2.5, Math.cos(i * 1.3) * 1.5]);
      return (
        <group>
          <Strand axis={pts} seq={dnaSeq} color="#64748b" />
          {[3, 7, 11].map((i) => (
            <Blob key={i} center={[i * 2 - 13, Math.sin(i * 0.9) * 2.5 + 1.2, Math.cos(i * 1.3) * 1.5]} radii={[1.3, 1, 1]} color="#93c5fd" seed={i} n={40} opacity={0.85} />
          ))}
          <Label show={L} text="SSB oqsillari bir zanjirli DNKni himoya qiladi" at={[0, 5, 0]} />
        </group>
      );
    }
    case "circular":
    case "plasmid":
    case "mtdna": {
      const R = type === "circular" ? 14 : type === "plasmid" ? 7 : 10;
      const petals = type === "circular" ? 6 : 0;
      const ring: V3[] = Array.from({ length: 96 }, (_, i) => {
        const t = (i / 96) * Math.PI * 2;
        const rr = R * (1 + (petals ? 0.28 * Math.cos(petals * t) : 0));
        return [Math.cos(t) * rr, petals ? Math.sin(petals * t * 0.5) * 2.2 : 0, Math.sin(t) * rr];
      });
      const arc = (a0: number, a1: number, r: number, y = 0): V3[] => Array.from({ length: 24 }, (_, i) => {
        const t = a0 + ((a1 - a0) * i) / 23;
        return [Math.cos(t) * r, y, Math.sin(t) * r];
      });
      const genes =
        type === "mtdna"
          ? MT_GENES.map((g) => {
              const a0 = (g.start / MT_LENGTH) * Math.PI * 2;
              let a1 = (g.end / MT_LENGTH) * Math.PI * 2;
              if (a1 < a0) a1 += Math.PI * 2;
              return { name: g.name, a0, a1, color: g.kind === "rRNA" ? "#f59e0b" : g.kind === "control" ? "#a855f7" : "#10b981" };
            })
          : type === "plasmid"
            ? [
                { name: "ori", a0: 0.2, a1: 0.9, color: "#a855f7" },
                { name: "ampR (antibiotikka chidamlilik)", a0: 1.6, a1: 3.0, color: "#ef4444" },
                { name: "promotor", a0: 3.5, a1: 3.8, color: "#f59e0b" },
                { name: "maqsadli gen", a0: 3.8, a1: 5.4, color: "#10b981" },
              ]
            : [
                { name: "oriC", a0: 0, a1: 0.15, color: "#a855f7" },
                { name: "ter", a0: Math.PI, a1: Math.PI + 0.15, color: "#ef4444" },
              ];
      return (
        <group>
          <Duplex axis={ring} form={HELIX_FORMS.B} seq={dnaSeq} closed />
          {petals === 0 &&
            genes.map((g) => (
              <group key={g.name}>
                <Tube points={arc(g.a0, g.a1, R + 1.6).map(v3)} radius={0.45} color={g.color} />
                <Label show={L} text={g.name} at={[Math.cos((g.a0 + g.a1) / 2) * (R + 3.8), 0.6, Math.sin((g.a0 + g.a1) / 2) * (R + 3.8)]} size={0.7} />
              </group>
            ))}
          {petals > 0 && (
            <>
              <Blob center={[R * 1.28, 0, 0]} radii={[1.2, 1.2, 1.2]} color="#a855f7" seed={3} n={40} />
              <Label show={L} text="oriC — replikatsiya boshlanadi" at={[R * 1.28, 2.6, 0]} />
              <Label show={L} text="Superburalgan halqalar (nukleoid)" at={[0, 6, 0]} />
            </>
          )}
          <Label show={L} text={type === "mtdna" ? "Inson mtDNK · 16 569 juft asos · 37 gen" : type === "plasmid" ? "Plazmida (halqasimon ikki zanjirli DNK)" : "Bakteriya xromosomasi"} at={[0, R * 0.9 + 3, 0]} size={0.9} />
        </group>
      );
    }
    case "nucleosome":
      return <Nucleosome labels={L} seq={dnaSeq} at={[0, 0, 0]} withLinker />;
    case "chromatin":
      return (
        <group>
          {Array.from({ length: 8 }, (_, k) => {
            const a = k * 1.1;
            const c: V3 = [Math.cos(a) * 9, k * 4 - 14, Math.sin(a) * 9];
            return <Nucleosome key={k} labels={false} seq={dnaSeq} at={c} rot={a} />;
          })}
          <Tube points={Array.from({ length: 8 }, (_, k) => v3([Math.cos(k * 1.1) * 9, k * 4 - 14, Math.sin(k * 1.1) * 9]))} radius={0.9} color="#64748b" opacity={0.85} />
          <Label show={L} text="Nukleosomalar zanjiri zich tolaga yig‘iladi" at={[0, 20, 0]} size={1.3} />
        </group>
      );
    case "chromosome":
      return <Chromosome labels={L} />;
    case "g4":
      return <Quadruplex labels={L} />;
    case "mrna":
      return <MRNA labels={L} seq={dnaSeq} />;
    case "pre-mrna":
      return <PreMRNA labels={L} />;
    case "trna":
      return <TRNA labels={L} at={[0, 0, 0]} />;
    case "rrna":
      return <Ribosome labels={L} />;
    case "snrna":
      return (
        <group>
          <PreMRNA labels={false} />
          {[
            ["U1", -6, "#60a5fa"],
            ["U2", 2, "#34d399"],
            ["U4/U6·U5", 8, "#f472b6"],
          ].map(([n, x, c], i) => (
            <group key={n as string}>
              <Blob center={[x as number, 3.5, 0]} radii={[2.6, 2.2, 2.2]} color={c as string} seed={i + 5} n={70} opacity={0.9} />
              <Hairpin base={[(x as number) - 1, 6, 0]} dir={[0, 1, 0]} stemBp={7} loopNt={6} />
              <Label show={L} text={`${n} snRNP`} at={[x as number, 11, 0]} />
            </group>
          ))}
          <Label show={L} text="Splaysosoma intronni taniydi va kesadi" at={[0, 15, 0]} size={1.1} />
        </group>
      );
    case "snorna":
      return (
        <group>
          <Strand axis={[[-12, -2, 0], [12, -2, 0]]} seq="GCCAUCGGAUCCAGUCAAGG" color="#f59e0b" />
          <Duplex axis={[[-2, -1, 0], [2.5, -1, 0]]} form={HELIX_FORMS.RNA} seq="CUGGAUCCG" rna colors={["#22d3ee", "#f59e0b"]} />
          <Hairpin base={[-3, 0, 0]} dir={[-0.5, 1, 0]} stemBp={8} loopNt={8} color="#22d3ee" />
          <Blob center={[1, 3.5, 0]} radii={[2.6, 2, 2]} color="#c084fc" seed={9} n={70} opacity={0.85} />
          <mesh position={[0.4, -3.2, 0]}>
            <sphereGeometry args={[0.45, 16, 12]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.4} />
          </mesh>
          <Label show={L} text="snoRNK (C/D quti) — rRNKga juftlashgan qismi" at={[-4, 6, 0]} />
          <Label show={L} text="Fibrillarin metiltransferaza" at={[3, 7, 0]} size={0.6} />
          <Label show={L} text="2′-O-metil guruh qo‘shiladi" at={[0.4, -4.6, 0]} size={0.6} />
          <Label show={L} text="rRNK (nishon)" at={[-10, -3.4, 0]} size={0.6} />
        </group>
      );
    case "mirna":
      return (
        <group>
          <Hairpin base={[-8, -3, 0]} dir={[0, 1, 0]} stemBp={22} loopNt={10} seq="UGAGGUAGUAGGUUGUAUAGUU" color="#ec4899" />
          <mesh position={[-8, -3 + 22 * HELIX_FORMS.RNA.rise, 0]}>
            <torusGeometry args={[1.8, 0.07, 6, 30]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
          <Label show={L} text="pre-miRNK soch-to‘g‘nog‘ichi (≈ 70 nt)" at={[-8, 11, 0]} />
          <Label show={L} text="✂ Dicer shu yerdan kesadi" at={[-4.6, -3 + 22 * HELIX_FORMS.RNA.rise, 0]} size={0.6} />
          <Blob center={[6, 2, 0]} radii={[3, 2.4, 2.4]} color="#a78bfa" seed={12} n={80} opacity={0.75} />
          <Strand axis={[[2, -4, 0], [14, -4, 0]]} seq="ACUAUACAACCUACUACCUCA" color="#f59e0b" />
          <Duplex axis={[[4, -3.1, 0], [8, -3.1, 0]]} form={HELIX_FORMS.RNA} seq="UACCUCA" rna colors={["#ec4899", "#f59e0b"]} />
          <Label show={L} text="RISC (Argonaute) + yetuk miRNK (≈ 22 nt)" at={[6, 6, 0]} size={0.65} />
          <Label show={L} text="Urug‘ sohasi (2–8 nt) mRNK 3′-UTRiga juftlashadi" at={[8, -6, 0]} size={0.6} />
        </group>
      );
    case "sirna": {
      const n = 19;
      const h = n * HELIX_FORMS.RNA.rise;
      return (
        <group>
          <Duplex axis={[[-h / 2, 0, 0], [h / 2, 0, 0]]} form={HELIX_FORMS.RNA} seq="GCAAGCUGACCCUGAAGUU" rna colors={["#10b981", "#ef4444"]} />
          <Strand axis={[[h / 2 + 0.3, 1.0, 0], [h / 2 + 1.5, 1.4, 0]]} seq="UU" color="#10b981" spacing={0.55} />
          <Strand axis={[[-h / 2 - 0.3, -1.0, 0], [-h / 2 - 1.5, -1.4, 0]]} seq="UU" color="#ef4444" spacing={0.55} />
          <Label show={L} text="Yo‘naltiruvchi zanjir (RISC ga yuklanadi)" at={[0, 3, 0]} size={0.6} />
          <Label show={L} text="Yo‘lovchi zanjir (parchalanadi)" at={[0, -3, 0]} size={0.6} />
          <Label show={L} text="2 nt 3′-osilma" at={[h / 2 + 2.5, 2.2, 0]} size={0.5} />
          <Label show={L} text="2 nt 3′-osilma" at={[-h / 2 - 2.5, -2.2, 0]} size={0.5} />
        </group>
      );
    }
    case "pirna":
      return (
        <group>
          <Blob center={[0, 0, 0]} radii={[4, 3, 3]} color="#818cf8" seed={21} n={110} opacity={0.6} />
          <Strand axis={[[-6, -1, 2], [-2, 1, 2.5], [2, -0.5, 2.5], [6, 1, 2]]} seq="UGCAUACUCAGCUUAGCAUCCAGUAGCU" color="#f97316" />
          <Label show={L} text="PIWI oqsili + piRNK (24–31 nt)" at={[0, 5, 0]} />
          <Label show={L} text="5′ uchi ko‘pincha U" at={[-6, -2.4, 2]} size={0.55} />
        </group>
      );
    case "lncrna":
      return (
        <group>
          <Strand axis={[[-16, 0, 0], [-10, 2, 1], [-4, -1, 0], [2, 1, 0], [8, -1, 1], [16, 0, 0]]} seq="GAUCCAGUAAGCUUGACCAUGGUC" color="#0ea5e9" />
          {[-12, -4, 4, 12].map((x, i) => (
            <Hairpin key={x} base={[x, 1, 0]} dir={[i % 2 ? 0.3 : -0.3, 1, 0]} stemBp={6 + i} loopNt={6} color="#0ea5e9" />
          ))}
          <Nucleosome labels={false} seq={dnaSeq} at={[0, -9, 0]} />
          <Nucleosome labels={false} seq={dnaSeq} at={[12, -9, 0]} rot={1} />
          <Label show={L} text="lncRNK (> 200 nt) xromatinga bog‘lanib genlarni boshqaradi" at={[0, 9, 0]} size={0.8} />
        </group>
      );
    case "ribozyme":
      return (
        <group>
          {[
            [[0, 0, 0], [-1, -0.6, 0]],
            [[0, 0, 0], [0.4, 1, 0]],
            [[0, 0, 0], [1, -0.5, 0]],
          ].map(([b, d], i) => (
            <Hairpin key={i} base={b as V3} dir={d as V3} stemBp={8 + i * 2} loopNt={i === 1 ? 6 : 0} color={["#f59e0b", "#10b981", "#3b82f6"][i]} />
          ))}
          <mesh>
            <sphereGeometry args={[0.6, 16, 12]} />
            <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={0.6} />
          </mesh>
          <Label show={L} text="✂ kesish joyi (katalitik yadro, Mg²⁺)" at={[0, -1.6, 1]} size={0.6} />
          <Label show={L} text="I spiral" at={[-4.5, -3, 0]} size={0.55} />
          <Label show={L} text="II spiral" at={[1.8, 5.5, 0]} size={0.55} />
          <Label show={L} text="III spiral" at={[5, -2.8, 0]} size={0.55} />
        </group>
      );
    case "grna":
      return (
        <group>
          <Duplex axis={[[-16, 0, 0], [-5, 0, 0]]} form={HELIX_FORMS.B} seq={dnaSeq} />
          <Duplex axis={[[5, 0, 0], [16, 0, 0]]} form={HELIX_FORMS.B} seq={dnaSeq} />
          <Duplex axis={[[-5, -0.4, 0], [5, -0.4, 0]]} form={HELIX_FORMS.A} seq="GACGCAUAAAGAUGAGACGC" colors={["#5b6b82", "#ec4899"]} />
          <Strand axis={[[-5, 1, 0], [0, 3.2, 0.5], [5, 1, 0]]} seq="ACTGACTGACTG" color="#8a9ab0" />
          <Hairpin base={[5.5, -1.5, 1]} dir={[0.4, -1, 0]} stemBp={8} loopNt={6} color="#ec4899" />
          <Blob center={[0, -0.5, 0]} radii={[8, 5, 4]} color="#94a3b8" seed={31} n={160} opacity={0.35} />
          <mesh position={[6.5, 0, 0]}>
            <boxGeometry args={[1.2, 2.6, 2.6]} />
            <meshStandardMaterial color="#ef4444" transparent opacity={0.5} />
          </mesh>
          <Label show={L} text="Cas9 oqsili (sxematik)" at={[0, 6.5, 0]} />
          <Label show={L} text="20 nt spacer + nishon DNK (RNK–DNK gibridi)" at={[0, -4.5, 0]} size={0.6} />
          <Label show={L} text="PAM (NGG)" at={[6.5, 2.4, 0]} size={0.6} />
          <Label show={L} text="Siqib chiqarilgan zanjir" at={[0, 4.4, 0.5]} size={0.55} />
        </group>
      );
    case "replication":
      return <ReplicationFork labels={L} clock={clock} seq={dnaSeq} />;
    case "transcription":
      return <Transcription labels={L} clock={clock} seq={dnaSeq} />;
    case "translation":
      return <Translation labels={L} clock={clock} seq={dnaSeq} />;
    default:
      return null;
  }
}

function Nucleosome({ labels, seq, at, rot = 0, withLinker = false }: { labels: boolean; seq: string; at: V3; rot?: number; withLinker?: boolean }) {
  // 147 bp, ≈ 1.65 left-handed superhelical turns, radius ≈ 4.2 nm, pitch ≈ 2.4 nm
  const axis = useMemo(() => {
    const pts: V3[] = [];
    const turns = 1.65;
    for (let i = 0; i <= 60; i++) {
      const t = (i / 60) * turns * Math.PI * 2;
      pts.push([Math.cos(-t) * 4.2, (i / 60) * turns * 2.4 - (turns * 2.4) / 2, Math.sin(-t) * 4.2]);
    }
    return pts;
  }, []);
  const linkers = useMemo(() => {
    const a = axis[0];
    const b = axis[axis.length - 1];
    return [
      [[a[0] + 7, a[1] - 1, a[2] - 2], a] as V3[],
      [b, [b[0] + 7, b[1] + 1, b[2] + 3]] as V3[],
    ];
  }, [axis]);
  const histones: [string, string, V3][] = [
    ["H3", "#3b82f6", [1.2, 0.9, 1.2]],
    ["H3", "#3b82f6", [-1.2, 0.9, -1.2]],
    ["H4", "#10b981", [-1.2, 0.9, 1.2]],
    ["H4", "#10b981", [1.2, 0.9, -1.2]],
    ["H2A", "#f59e0b", [1.2, -0.9, 1.2]],
    ["H2A", "#f59e0b", [-1.2, -0.9, -1.2]],
    ["H2B", "#ef4444", [-1.2, -0.9, 1.2]],
    ["H2B", "#ef4444", [1.2, -0.9, -1.2]],
  ];
  return (
    <group position={at} rotation={[0, rot, 0]}>
      {histones.map(([, c, p], i) => (
        <Blob key={i} center={[p[0] * 1.35, p[1] * 1.1, p[2] * 1.35]} radii={[1.55, 1.05, 1.55]} color={c} seed={i + 40} n={28} />
      ))}
      <Duplex axis={axis} form={HELIX_FORMS.B} seq={seq} />
      {withLinker && linkers.map((l, i) => <Duplex key={i} axis={l} form={HELIX_FORMS.B} seq={seq} />)}
      {withLinker && <Blob center={[axis[0][0] + 1.5, 0, axis[0][2] + 1]} radii={[1, 1, 1]} color="#a855f7" seed={77} n={20} />}
      {labels && (
        <>
          <TextSprite text="Gistonlar oktameri: H2A, H2B, H3, H4 (×2)" position={[0, 5.8, 0]} height={0.8} />
          <TextSprite text="147 juft asos · 1,65 chap o‘ram" position={[6.5, 2.6, 0]} height={0.6} />
          <TextSprite text="Bog‘lovchi DNK + H1" position={[8, -2.6, -1]} height={0.6} />
          {histones.slice(0, 8).filter((_, i) => i % 2 === 0).map(([n, , p]) => (
            <TextSprite key={n} text={n} position={[p[0] * 2.6, p[1] * 1.6, p[2] * 2.6]} height={0.6} />
          ))}
        </>
      )}
    </group>
  );
}

function Chromosome({ labels }: { labels: boolean }) {
  const bands = [-9, -7.5, -6, -4, -2.6, 2.4, 4, 5.6, 7.2, 8.8];
  return (
    <group>
      {[-1.6, 1.6].map((x) => (
        <group key={x} position={[x, 0, 0]} rotation={[0, 0, x > 0 ? -0.06 : 0.06]}>
          <mesh position={[0, 5.2, 0]}>
            <capsuleGeometry args={[1.5, 7, 12, 24]} />
            <meshStandardMaterial color="#8b5cf6" roughness={0.7} />
          </mesh>
          <mesh position={[0, -5.6, 0]}>
            <capsuleGeometry args={[1.5, 8, 12, 24]} />
            <meshStandardMaterial color="#8b5cf6" roughness={0.7} />
          </mesh>
          {bands.map((y) => (
            <mesh key={y} position={[0, y + (y > 0 ? 0.4 : -0.4), 0]}>
              <cylinderGeometry args={[1.53, 1.53, 0.5, 24]} />
              <meshStandardMaterial color="#4c1d95" roughness={0.8} />
            </mesh>
          ))}
          {[10.4, -11.4].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <sphereGeometry args={[1.0, 16, 12]} />
              <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={0.25} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, -0.2, 0]}>
        <sphereGeometry args={[1.5, 20, 16]} />
        <meshStandardMaterial color="#ef4444" />
      </mesh>
      {labels && (
        <>
          <TextSprite text="Opa-singil xromatidalar" position={[0, 13.5, 0]} height={1} />
          <TextSprite text="Sentromera / kinetoxor" position={[6, -0.2, 0]} height={0.8} />
          <TextSprite text="Telomera (TTAGGG)n" position={[5.4, 10.4, 0]} height={0.8} />
          <TextSprite text="Qisqa yelka (p)" position={[-6, 5, 0]} height={0.8} />
          <TextSprite text="Uzun yelka (q)" position={[-6, -6, 0]} height={0.8} />
        </>
      )}
    </group>
  );
}

function Quadruplex({ labels }: { labels: boolean }) {
  const tetrads = [-1.3, 0, 1.3];
  return (
    <group>
      {tetrads.map((y, t) => (
        <group key={y} position={[0, y, 0]} rotation={[0, t * 0.5, 0]}>
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} position={[Math.cos((k * Math.PI) / 2) * 1.2, 0, Math.sin((k * Math.PI) / 2) * 1.2]} rotation={[0, -(k * Math.PI) / 2, 0]}>
              <boxGeometry args={[1.1, 0.25, 0.9]} />
              <meshStandardMaterial color="#2ecc71" />
            </mesh>
          ))}
        </group>
      ))}
      {[-0.65, 0.65].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <sphereGeometry args={[0.38, 16, 12]} />
          <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={0.5} />
        </mesh>
      ))}
      <Tube points={[v3([2, -2, 0]), v3([2.6, -1.3, 1]), v3([2.4, 0, 1.6]), v3([1.8, 1.3, 2]), v3([2.4, 2.2, 0.5])]} radius={0.12} color="#64748b" />
      {labels && (
        <>
          <TextSprite text="G-tetradalar (Xugsten juftlashuvi)" position={[0, 2.9, 0]} height={0.45} />
          <TextSprite text="K⁺ ionlari" position={[-2.8, 0, 0]} height={0.4} />
          <TextSprite text="Telomera: (TTAGGG)n" position={[0, -2.6, 0]} height={0.4} />
        </>
      )}
    </group>
  );
}

function mrnaParts(seq: string) {
  const cds = (seq.replace(/[^ATGC]/gi, "").toUpperCase().replace(/T/g, "U") || "AUGGCUUUCGGAUAA");
  const withStart = cds.startsWith("AUG") ? cds : "AUG" + cds;
  const tr = translate(withStart);
  const codons = tr ? tr.codons.map((c) => c.codon) : ["AUG"];
  const stop = tr?.stoppedBy ?? "UAA";
  return { utr5: "GCCGCCACC", codons, stop, utr3: "AAUAAAGCUUGC", polyA: "A".repeat(18), protein: tr?.protein ?? "M" };
}

function MRNA({ labels, seq }: { labels: boolean; seq: string }) {
  const p = mrnaParts(seq);
  const all = p.utr5 + p.codons.join("") + p.stop + p.utr3 + p.polyA;
  const n = all.length;
  const step = 0.6;
  const x0 = (-n * step) / 2;
  const pts: V3[] = Array.from({ length: 12 }, (_, i) => [x0 + (i / 11) * n * step, Math.sin(i * 0.7) * 1.2, 0]);
  const at = (k: number): V3 => [x0 + k * step, Math.sin(((k / n) * 11) * 0.7) * 1.2 + 2.2, 0];
  const cdsStart = p.utr5.length;
  const stopAt = cdsStart + p.codons.length * 3;
  return (
    <group>
      <Strand axis={pts} seq={all} color="#d97706" spacing={step} />
      <mesh position={[x0 - 0.7, 0, 0]}>
        <sphereGeometry args={[0.6, 16, 12]} />
        <meshStandardMaterial color="#7c3aed" emissive="#7c3aed" emissiveIntensity={0.3} />
      </mesh>
      {labels && (
        <>
          <TextSprite text="5′-qalpoqcha (m⁷G)" position={[x0 - 1, -1.6, 0]} height={0.55} />
          <TextSprite text="5′-UTR" position={at(3)} height={0.55} />
          <TextSprite text="START AUG (Met)" position={at(cdsStart + 1)} height={0.6} />
          {p.codons.slice(1, 6).map((c, i) => (
            <TextSprite key={i} text={`${c} → ${AMINO[translate("AUG" + c)?.protein[1] ?? "*"]?.three ?? "?"}`} position={[at(cdsStart + 4 + i * 3)[0], at(cdsStart + 4 + i * 3)[1] - 4 - (i % 2) * 0.8, 0]} height={0.5} />
          ))}
          <TextSprite text={`STOP ${p.stop}`} position={at(stopAt + 1)} height={0.6} />
          <TextSprite text="3′-UTR (AAUAAA signali)" position={at(stopAt + 8)} height={0.55} />
          <TextSprite text="poli(A) dum" position={at(n - 8)} height={0.55} />
          <TextSprite text={`Oqsil: ${[...p.protein].map((a) => AMINO[a]?.three ?? a).join("-")}`} position={[0, 6, 0]} height={0.7} />
        </>
      )}
    </group>
  );
}

function PreMRNA({ labels }: { labels: boolean }) {
  const exons: [number, number, string][] = [
    [-16, -9, "Ekzon 1"],
    [-2, 3, "Ekzon 2"],
    [10, 16, "Ekzon 3"],
  ];
  const intron = (a: number, b: number): V3[] => Array.from({ length: 10 }, (_, i) => {
    const t = i / 9;
    return [a + (b - a) * t, -Math.sin(t * Math.PI) * 5, Math.sin(t * Math.PI * 2) * 1];
  });
  return (
    <group>
      {exons.map(([a, b, n], i) => (
        <group key={n}>
          <Strand axis={[[a, 0, 0], [b, 0, 0]]} seq="GCAUGG" color={["#10b981", "#3b82f6", "#f59e0b"][i]} />
          {labels && <TextSprite text={n} position={[(a + b) / 2, 1.6, 0]} height={0.7} />}
        </group>
      ))}
      <Strand axis={intron(-9, -2)} seq="GUAAGUCCUAACAG" color="#94a3b8" />
      <Strand axis={intron(3, 10)} seq="GUAUGUUACUAAAG" color="#94a3b8" />
      {labels && (
        <>
          <TextSprite text="Intron: 5′ GU … A (tarmoqlanish) … AG 3′" position={[-5.5, -6.5, 0]} height={0.6} />
          <TextSprite text="Splaysingda lariat bo‘lib chiqariladi" position={[6.5, -6.5, 0]} height={0.6} />
        </>
      )}
    </group>
  );
}

/** tRNA in its L-shape: acceptor + T arm stacked along x, D + anticodon arm along −y. */
function TRNA({ labels, at, aa = "F", small = false }: { labels: boolean; at: V3; aa?: string; small?: boolean }) {
  const s = small ? 0.5 : 1;
  const rise = HELIX_FORMS.RNA.rise;
  const acc: V3[] = [[0, 0, 0], [7 * rise, 0, 0]];
  const tArm: V3[] = [[7 * rise + 0.2, 0, 0], [12 * rise + 0.6, 0, 0]];
  const dArm: V3[] = [[0.2, -0.8, 0], [0.2, -0.8 - 4 * rise, 0]];
  const ac: V3[] = [[0.2, -0.8 - 4 * rise - 0.4, 0], [0.2, -0.8 - 9 * rise - 0.4, 0]];
  const acEnd = ac[1];
  const aaInfo = AMINO[aa];
  return (
    <group position={at} scale={s}>
      <Duplex axis={acc} form={HELIX_FORMS.RNA} seq="GCGGAUU" rna colors={["#f59e0b", "#fbbf24"]} />
      <Duplex axis={tArm} form={HELIX_FORMS.RNA} seq="CUGGG" rna colors={["#10b981", "#34d399"]} />
      <Duplex axis={dArm} form={HELIX_FORMS.RNA} seq="GCUC" rna colors={["#3b82f6", "#60a5fa"]} />
      <Duplex axis={ac} form={HELIX_FORMS.RNA} seq="CCAGA" rna colors={["#ec4899", "#f472b6"]} />
      <Strand axis={[[12 * rise + 0.6, 0, 0], [12 * rise + 1.8, 1.0, 0.4], [12 * rise + 1.8, -1, -0.4], [12 * rise + 0.6, -0.4, 0]]} seq="UUCGAAU" color="#10b981" spacing={0.5} />
      <Strand axis={[[acEnd[0], acEnd[1], 0], [acEnd[0] + 1.2, acEnd[1] - 1.2, 0.3], [acEnd[0], acEnd[1] - 2.2, 0], [acEnd[0] - 1.2, acEnd[1] - 1.2, -0.3], [acEnd[0], acEnd[1], 0]]} seq="CUGAAGA" color="#ec4899" spacing={0.5} />
      <Strand axis={[[0.2, -0.8 - 4 * rise, 0], [-1.4, -1.6, 0.6], [-1.2, -0.4, 0.2]]} seq="AGUUGG" color="#3b82f6" spacing={0.5} />
      <Strand axis={[[-0.4, 0, 0], [-1.2, 0.6, 0], [-1.8, 1.2, 0]]} seq="ACCA" color="#f59e0b" spacing={0.5} />
      <mesh position={[-2.3, 1.6, 0]}>
        <sphereGeometry args={[0.55, 16, 12]} />
        <meshStandardMaterial color={KIND_COL[aaInfo?.kind ?? "nonpolar"]} emissive={KIND_COL[aaInfo?.kind ?? "nonpolar"]} emissiveIntensity={0.3} />
      </mesh>
      {labels && (
        <>
          <TextSprite text={`Aminokislota: ${aaInfo?.uz ?? aa}`} position={[-2.6, 2.8, 0]} height={0.45} />
          <TextSprite text="Akseptor uchi 3′-CCA" position={[1.2, 1.4, 0]} height={0.45} />
          <TextSprite text="T(ΨC) shoxi" position={[5.2, 1.6, 0]} height={0.45} />
          <TextSprite text="D-shox" position={[-2.4, -1.3, 0]} height={0.45} />
          <TextSprite text="Antikodon halqa" position={[acEnd[0] + 2.4, acEnd[1] - 1.4, 0]} height={0.45} />
        </>
      )}
    </group>
  );
}

function Ribosome({ labels, x = 0 }: { labels: boolean; x?: number }) {
  return (
    <group position={[x, 0, 0]}>
      <Blob center={[0, 6, 0]} radii={[11, 7.5, 9]} color="#f59e0b" seed={51} n={260} opacity={0.82} />
      <Blob center={[0, -5, 0]} radii={[9, 4.5, 7.5]} color="#60a5fa" seed={52} n={200} opacity={0.82} />
      <Strand axis={[[-22, -0.6, 4], [22, -0.6, 4]]} seq="AUGGCUUUCGGAUAA" color="#d97706" spacing={0.6} />
      {["E", "P", "A"].map((s, i) => (
        <group key={s}>
          <mesh position={[(i - 1) * 3.6, 1.8, 4]}>
            <boxGeometry args={[2.2, 4.6, 0.6]} />
            <meshStandardMaterial color={["#a3a3a3", "#22c55e", "#ef4444"][i]} transparent opacity={0.6} />
          </mesh>
          {labels && <TextSprite text={`${s}-sayt`} position={[(i - 1) * 3.6, 4.8, 5]} height={0.8} />}
        </group>
      ))}
      {labels && (
        <>
          <TextSprite text="Katta subbirlik: 23S + 5S rRNK (70S) · 28S + 5,8S + 5S (80S)" position={[0, 15, 0]} height={1} />
          <TextSprite text="Kichik subbirlik: 16S rRNK (70S) · 18S (80S)" position={[0, -11.5, 0]} height={1} />
          <TextSprite text="mRNK" position={[-19, -2.4, 4]} height={0.8} />
          <TextSprite text="Peptidil-transferaza markazi — rRNK (ribozim)" position={[0, 10, 9]} height={0.8} />
        </>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ processes */

function useClockValue(clock: LabClock) {
  const ref = useRef(0);
  useFrame(() => {
    ref.current = clock.duration ? clock.t / clock.duration : 0;
  });
  return ref;
}

/** Re-renders at most `steps` times over the run so animated assemblies rebuild cheaply. */
function useSteppedProgress(clock: LabClock, steps: number) {
  const p = useClockValue(clock);
  const [k, setK] = useState(0);
  useFrame(() => {
    const next = Math.round(p.current * steps);
    if (next !== k) setK(next);
  });
  return k / steps;
}


function ReplicationFork({ labels, clock, seq }: { labels: boolean; clock: LabClock; seq: string }) {
  const p = useSteppedProgress(clock, 40);
  const fork = 14 - p * 22; // fork moves from right to left
  const parental: V3[] = [[fork, 0, 0], [20, 0, 0]];
  const leadEnd = fork;
  const lagFrags = Math.floor(p * 6);
  return (
    <group>
      <Duplex axis={parental} form={HELIX_FORMS.B} seq={seq} />
      <Blob center={[fork - 0.6, 0, 0]} radii={[1.8, 1.8, 1.8]} color="#a855f7" seed={61} n={40} />
      {/* separated template strands */}
      <Strand axis={[[fork, 0.6, 0], [fork - 3, 3, 0], [-22, 3.4, 0]]} seq={seq} color="#5b6b82" />
      <Strand axis={[[fork, -0.6, 0], [fork - 3, -3, 0], [-22, -3.4, 0]]} seq={seq} color="#8a9ab0" />
      {/* leading strand: continuous, follows the fork */}
      <Strand axis={[[-22, 2.3, 0], [leadEnd - 3.5, 2.3, 0]]} seq="ACGTTGCA" color="#ef4444" />
      <Blob center={[leadEnd - 3.5, 2.6, 0]} radii={[1.3, 1.3, 1.3]} color="#22c55e" seed={62} n={30} />
      {/* lagging strand: Okazaki fragments with RNA primers */}
      {Array.from({ length: lagFrags + 1 }, (_, i) => {
        const x1 = -20 + i * 5;
        const x2 = Math.min(x1 + 4.2, fork - 4);
        if (x2 <= x1 + 0.6) return null;
        return (
          <group key={i}>
            <Strand axis={[[x2, -2.3, 0], [x1, -2.3, 0]]} seq="TGCA" color="#f97316" />
            <mesh position={[x2 - 0.3, -2.3, 0]}>
              <boxGeometry args={[0.8, 0.35, 0.35]} />
              <meshStandardMaterial color="#e11d48" />
            </mesh>
          </group>
        );
      })}
      {labels && (
        <>
          <TextSprite text="Xelikaza — qo‘sh spiralni ajratadi" position={[fork, 3.2, 0]} height={0.7} />
          <TextSprite text="Yetakchi zanjir (uzluksiz, 5′→3′)" position={[-12, 4.8, 0]} height={0.7} />
          <TextSprite text="Ortda qoluvchi zanjir: Okazaki fragmentlari" position={[-12, -4.8, 0]} height={0.7} />
          <TextSprite text="Qizil — RNK praymerlar (praymaza)" position={[-12, -6.2, 0]} height={0.6} />
          <TextSprite text="DNK polimeraza III" position={[leadEnd - 3.5, 4.4, 1]} height={0.6} />
        </>
      )}
    </group>
  );
}

function Transcription({ labels, clock, seq }: { labels: boolean; clock: LabClock; seq: string }) {
  const p = useSteppedProgress(clock, 40);
  const x = -16 + p * 28;
  const rna = seq.toUpperCase().replace(/[^ATGC]/g, "").replace(/T/g, "U") || "AUGGCU";
  const made = Math.max(2, Math.floor(p * 30));
  return (
    <group>
      <Duplex axis={[[-22, 0, 0], [x - 2.6, 0, 0]]} form={HELIX_FORMS.B} seq={seq} />
      <Duplex axis={[[x + 2.6, 0, 0], [22, 0, 0]]} form={HELIX_FORMS.B} seq={seq} />
      <Strand axis={[[x - 2.6, 0.6, 0], [x, 2, 0], [x + 2.6, 0.6, 0]]} seq={seq} color="#5b6b82" />
      <Strand axis={[[x - 2.6, -0.6, 0], [x, -1.6, 0], [x + 2.6, -0.6, 0]]} seq={seq} color="#8a9ab0" />
      <Blob center={[x, 0, 0]} radii={[3.6, 3, 3]} color="#38bdf8" seed={71} n={90} opacity={0.55} />
      <Strand axis={Array.from({ length: Math.max(2, Math.min(12, Math.ceil(made / 3))) }, (_, i) => [x - 0.5 - i * 1.5, -1.2 - i * 0.9, 1.2 + Math.sin(i) * 0.6] as V3)} seq={rna} color="#d97706" />
      {labels && (
        <>
          <TextSprite text="RNK polimeraza (transkripsiya pufagi)" position={[x, 4.4, 0]} height={0.7} />
          <TextSprite text="Qolip zanjir 3′→5′ o‘qiladi" position={[-14, 2.2, 0]} height={0.6} />
          <TextSprite text="mRNK 5′→3′ sintezlanadi (T o‘rniga U)" position={[x - 6, -8, 1]} height={0.6} />
          <TextSprite text={`Yangi RNK: 5′-${rna.slice(0, Math.min(rna.length, Math.max(3, Math.floor(p * rna.length))))}…`} position={[0, -11, 0]} height={0.6} />
        </>
      )}
    </group>
  );
}

function Translation({ labels, clock, seq }: { labels: boolean; clock: LabClock; seq: string }) {
  const parts = useMemo(() => mrnaParts(seq), [seq]);
  const codons = parts.codons;
  const p = useSteppedProgress(clock, Math.max(4, codons.length * 4));
  const k = Math.min(codons.length - 1, Math.floor(p * codons.length));
  const step = 0.6;
  const codonX = (i: number) => (i - k) * 3 * step;
  const mrna = (parts.utr5 + codons.join("") + parts.stop + parts.utr3).slice(0, 80);
  const startOffset = parts.utr5.length * step;
  const chain = codons.slice(0, k + 1).map((c, i) => translate("AUG" + c)!.protein[i === 0 ? 0 : 1] ?? "M");
  return (
    <group>
      <group position={[-startOffset - k * 3 * step, 0, 0]}>
        <Strand axis={[[-1, -0.6, 4], [mrna.length * step, -0.6, 4]]} seq={mrna} color="#d97706" spacing={step} />
      </group>
      <Blob center={[0.6, 6, 0]} radii={[10, 7, 8]} color="#f59e0b" seed={81} n={200} opacity={0.5} />
      <Blob center={[0.6, -5, 0]} radii={[8, 4, 7]} color="#60a5fa" seed={82} n={160} opacity={0.5} />
      {/* P-site tRNA (carrying the chain) and A-site tRNA (incoming) */}
      <TRNA labels={false} at={[codonX(k), 4.6, 4.4]} aa={chain[chain.length - 1]} small />
      {k + 1 < codons.length && <TRNA labels={false} at={[codonX(k + 1) + 1.8, 4.6, 4.4]} aa={translate("AUG" + codons[k + 1])!.protein[1]} small />}
      {chain.map((aa, i) => (
        <group key={i}>
          <mesh position={[codonX(k) - 1.2 - (chain.length - 1 - i) * 0.2, 7.5 + (chain.length - 1 - i) * 1.05, 4 - (chain.length - 1 - i) * 0.3]}>
            <sphereGeometry args={[0.5, 14, 10]} />
            <meshStandardMaterial color={KIND_COL[AMINO[aa]?.kind ?? "nonpolar"]} />
          </mesh>
          {labels && i >= chain.length - 6 && <TextSprite text={AMINO[aa]?.three ?? aa} position={[codonX(k) + 0.4 - (chain.length - 1 - i) * 0.2, 7.5 + (chain.length - 1 - i) * 1.05, 4.8]} height={0.5} />}
        </group>
      ))}
      {labels && (
        <>
          <TextSprite text={`P-sayt: ${codons[k]} (antikodon ${[...codons[k]].reverse().map((b) => RNA_PAIR[b]).join("")})`} position={[codonX(k), -2.6, 6]} height={0.6} />
          {k + 1 < codons.length && <TextSprite text={`A-sayt: ${codons[k + 1]}`} position={[codonX(k + 1) + 1.8, -3.6, 6]} height={0.6} />}
          <TextSprite text={`Polipeptid: ${chain.map((a) => AMINO[a]?.three ?? a).join("-")}`} position={[0, 17, 0]} height={0.8} />
          <TextSprite text={k === codons.length - 1 ? `Keyingi kodon ${parts.stop} — STOP: oqsil ajraladi` : "Ribosoma 5′→3′ bo‘ylab 1 kodonga siljiydi"} position={[0, -11, 0]} height={0.7} />
        </>
      )}
    </group>
  );
}
