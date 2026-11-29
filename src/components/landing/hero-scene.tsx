"use client";

/*
 * Homepage hero: a real molecule (caffeine, PubChem3D conformer) next to a B-DNA fragment with real
 * proportions (10.5 bp per turn). Lightweight on purpose: no post-processing, capped DPR, no shadows.
 * Rendering pauses when the hero is off-screen; reduced-motion users get a still image.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { bounds, parseSdf } from "@/lib/lab/chem/structure";
import { CAFFEINE_SDF } from "./hero-molecule";

const BASE: Record<string, string> = { A: "#e5534b", T: "#f2b84b", G: "#2fb67c", C: "#3b82f6" };

export default function HeroScene() {
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [still, setStill] = useState(false);
  useEffect(() => {
    // one-time client-only probes
    /* eslint-disable react-hooks/set-state-in-effect */
    setStill(matchMedia("(prefers-reduced-motion: reduce)").matches);
    /* eslint-enable react-hooks/set-state-in-effect */
    const el = host.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={host} className="h-full w-full" aria-label="Kofein molekulasi va DNK qo‘sh spiralining 3D modeli" role="img">
      <Canvas frameloop={visible && !still ? "always" : "demand"} dpr={[1, 1.5]} camera={{ position: [0, 0.4, 9.5], fov: 34 }} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.55} />
        <hemisphereLight args={["#ffffff", "#9fb3c8", 0.65]} />
        <directionalLight position={[4, 6, 5]} intensity={1.6} />
        <directionalLight position={[-5, -2, 3]} intensity={0.45} color="#9fd8ff" />
        <FitCamera />
        <Molecule still={still} />
        <Helix still={still} />
      </Canvas>
    </div>
  );
}

/** Narrow (portrait) canvases see less horizontally: back the camera off so both models fit. */
function FitCamera() {
  const camera = useThree((st) => st.camera);
  const aspect = useThree((st) => st.size.width / Math.max(1, st.size.height));
  useEffect(() => {
    placeCamera(camera, 9.5 * Math.max(1, 1.45 / aspect));
  }, [aspect, camera]);
  return null;
}

function placeCamera(camera: THREE.Camera, z: number) {
  camera.position.set(0, 0.4, z);
  camera.lookAt(0.3, 0, 0);
}

function Molecule({ still }: { still: boolean }) {
  const s = useMemo(() => parseSdf(CAFFEINE_SDF), []);
  const { center } = useMemo(() => bounds(s), [s]);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!g.current || still) return;
    g.current.rotation.y += dt * 0.25;
    g.current.rotation.x = Math.sin(performance.now() / 4000) * 0.25;
  });
  const bonds = useMemo(
    () =>
      s.bonds.flatMap((b) => {
        const A = new THREE.Vector3(s.atoms[b.a].x - center[0], s.atoms[b.a].y - center[1], s.atoms[b.a].z - center[2]);
        const B = new THREE.Vector3(s.atoms[b.b].x - center[0], s.atoms[b.b].y - center[1], s.atoms[b.b].z - center[2]);
        const d = B.clone().sub(A);
        const len = d.length();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
        const side = new THREE.Vector3(0, 0, 1).cross(d).normalize().multiplyScalar(0.11);
        const offs = b.order === 2 ? [-1, 1] : [0];
        return offs.map((o) => ({ pos: A.clone().add(B).multiplyScalar(0.5).addScaledVector(side, o), q, len, thin: b.order === 2, key: `${b.a}-${b.b}-${o}` }));
      }),
    [s, center],
  );
  return (
    <group ref={g} position={[-1.55, 0.15, 0]} rotation={[0.35, 0.4, 0]} scale={0.78}>
      {s.atoms.map((a) => (
        <mesh key={a.i} position={[a.x - center[0], a.y - center[1], a.z - center[2]]}>
          <sphereGeometry args={[a.el === "H" ? 0.22 : 0.36, 28, 20]} />
          <meshPhysicalMaterial color={BY_SYMBOL[a.el]?.color ?? "#ccc"} roughness={0.28} clearcoat={0.7} clearcoatRoughness={0.2} />
        </mesh>
      ))}
      {bonds.map((b) => (
        <mesh key={b.key} position={b.pos} quaternion={b.q}>
          <cylinderGeometry args={[b.thin ? 0.07 : 0.1, b.thin ? 0.07 : 0.1, b.len, 14]} />
          <meshPhysicalMaterial color="#c9d3de" roughness={0.35} clearcoat={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Helix({ still }: { still: boolean }) {
  const g = useRef<THREE.Group>(null);
  const seq = "ATGCGTACCGATTGCAGTCA";
  const data = useMemo(() => {
    const R = 0.75;
    const rise = 0.255; // 0.34 nm per bp at the same scale as the 2 nm diameter
    const turn = (2 * Math.PI) / 10.5;
    const off = (155 * Math.PI) / 180;
    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];
    const pairs: { a: THREE.Vector3; b: THREE.Vector3; base: string }[] = [];
    for (let i = 0; i < seq.length; i++) {
      const y = (i - seq.length / 2) * rise;
      const t = i * turn;
      const A = new THREE.Vector3(Math.cos(t) * R, y, Math.sin(t) * R);
      const B = new THREE.Vector3(Math.cos(t + off) * R, y, Math.sin(t + off) * R);
      ptsA.push(A);
      ptsB.push(B);
      pairs.push({ a: A, b: B, base: seq[i] });
    }
    return {
      a: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 120, 0.075, 10),
      b: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 120, 0.075, 10),
      pairs,
    };
  }, []);
  useEffect(
    () => () => {
      data.a.dispose();
      data.b.dispose();
    },
    [data],
  );
  useFrame((_, dt) => {
    if (g.current && !still) g.current.rotation.y -= dt * 0.35;
  });
  const comp: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
  return (
    <group position={[2.35, -0.1, -0.6]} rotation={[0, 0, 0.22]}>
      <group ref={g}>
        <mesh geometry={data.a}>
          <meshPhysicalMaterial color="#0e1a2b" roughness={0.3} clearcoat={0.6} />
        </mesh>
        <mesh geometry={data.b}>
          <meshPhysicalMaterial color="#5b7a99" roughness={0.3} clearcoat={0.6} />
        </mesh>
        {data.pairs.map((p, i) => {
          const d = p.b.clone().sub(p.a);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
          const len = d.length() / 2;
          return ([0, 1] as const).map((k) => (
            <mesh key={`${i}${k}`} position={p.a.clone().lerp(p.b, k ? 0.75 : 0.25)} quaternion={q}>
              <cylinderGeometry args={[0.045, 0.045, len, 8]} />
              <meshStandardMaterial color={BASE[k ? comp[p.base] : p.base]} roughness={0.4} />
            </mesh>
          ));
        })}
      </group>
    </group>
  );
}
