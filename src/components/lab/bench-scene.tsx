"use client";

import { LabEffects } from "./effects";
/*
 * 3D chemistry bench. The experiment rig is a pure function of the simulation clock (clock.t), so
 * pausing, scrubbing and slow motion are exact and repeatable. Visual effects come only from the
 * analysis (substance data), never from random decoration.
 */

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls, RoundedBox } from "@react-three/drei";
import { LabEnvironment } from "./lighting";
import { CAMERA_VIEWS, type CameraView } from "./bench-scene-views";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Analysis, LabEffect, Species } from "@/lib/lab/analyze";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { prettyFormula } from "@/lib/lab/formula";
import { defaultAmount, fmtSig, type Amount, type QuantityResult } from "@/lib/lab/quantities";
import {
  BeakerGlass,
  Burner,
  Chamber,
  DigitalScale,
  Dropper,
  EvaporatingDish,
  FlaskGlass,
  flaskRadiusAt,
  GasJar,
  GlassRod,
  Gloves,
  Goggles,
  GraduatedCylinder,
  LabSceneContext,
  liquidLook,
  MagneticStirrer,
  Pipette,
  ReagentBottle,
  ReagentShelf,
  Selectable,
  SpiritLamp,
  Stand,
  Thermometer,
  Tongs,
  TubeGlass,
  TubeRack,
  VolumetricFlask,
  WasteBin,
  type SceneCtx,
  Flame,
  TextSprite,
} from "./apparatus";
import { clamp01, smoothstep, type LabClock, type QualityPreset } from "./lab-runtime";

export interface BenchProps {
  analysis: Analysis | null;
  qty?: QuantityResult | null;
  amounts?: Record<string, Amount>;
  clock: LabClock;
  q: QualityPreset;
  selected: string | null;
  select: (id: string | null) => void;
  offsets: SceneCtx["offsets"];
  reduced: boolean;
  resetSignal: number;
  onCanvas?: (c: HTMLCanvasElement) => void;
  /** predefined camera view; changing it animates the camera */
  view?: CameraView;
  /** InteractionManager: drag the selected object on the bench */
  onMoveObject?: (id: string, dx: number, dz: number) => void;
}

/** Bench bounds for dragging (m) and the grid used for snapping. */
const BOUNDS = { x: [-0.78, 0.78], z: [-0.4, 0.26] } as const;
const SNAP = 0.005;

export default function BenchScene(props: BenchProps) {
  const [drag, setDrag] = useState<{ id: string; base: [number, number, number] } | null>(null);
  const ctx: SceneCtx = { q: props.q, selected: props.selected, select: props.select, offsets: props.offsets, reduced: props.reduced, startDrag: props.onMoveObject ? (id, base) => setDrag({ id, base }) : undefined };
  return (
    <Canvas flat={props.q.effects > 0}
      shadows={props.q.shadows}
      dpr={props.q.dpr}
      gl={{ antialias: props.q.antialias, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 0.31, 0.6], fov: 40, near: 0.01, far: 20 }}
      onCreated={({ gl }) => {
        if (props.q.effects === 0) gl.toneMapping = THREE.ACESFilmicToneMapping;
        props.onCanvas?.(gl.domElement);
      }}
      onPointerMissed={() => props.select(null)}
    >
      <LabSceneContext.Provider value={ctx}>
        <Scene {...props} dragging={!!drag} />
        {drag && props.onMoveObject && <DragPlane drag={drag} offsets={props.offsets} onMove={props.onMoveObject} onEnd={() => setDrag(null)} />}
      </LabSceneContext.Provider>
      <LabEffects q={props.q} aoRadius={0.05} />
    </Canvas>
  );
}

/** Invisible bench-level plane that receives pointer moves while an object is dragged. */
function DragPlane({ drag, offsets, onMove, onEnd }: { drag: { id: string; base: [number, number, number] }; offsets: SceneCtx["offsets"]; onMove: (id: string, dx: number, dz: number) => void; onEnd: () => void }) {
  const snap = (v: number) => Math.round(v / SNAP) * SNAP;
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.001, 0]}
      onPointerMove={(e) => {
        e.stopPropagation();
        const x = Math.max(BOUNDS.x[0], Math.min(BOUNDS.x[1], e.point.x));
        const z = Math.max(BOUNDS.z[0], Math.min(BOUNDS.z[1], e.point.z));
        const dx = snap(x - drag.base[0]);
        const dz = snap(z - drag.base[2]);
        const prev = offsets[drag.id];
        if (!prev || prev.dx !== dx || prev.dz !== dz) onMove(drag.id, dx, dz);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onEnd();
      }}
      onPointerLeave={onEnd}
    >
      <planeGeometry args={[4, 4]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

function Scene({ analysis, clock, q, resetSignal, qty, amounts, view, dragging }: BenchProps & { dragging?: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  // narrow viewports (split view, phones) need the camera further back to keep the bench in frame
  useEffect(() => {
    const k = Math.min(2.1, Math.max(1, 1.45 / aspect));
    camera.position.set(0, 0.07 + 0.24 * k + 0.2 * (k - 1), 0.6 * k);
    camera.updateProjectionMatrix();
    controls.current?.update();
    controls.current?.saveState();
  }, [aspect, camera]);
  useEffect(() => {
    if (resetSignal) controls.current?.reset();
  }, [resetSignal]);
  // CameraController: animate to a predefined view
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useEffect(() => {
    if (!view) return;
    const v = CAMERA_VIEWS[view];
    goal.current = { pos: new THREE.Vector3(...v.pos), target: new THREE.Vector3(...v.target) };
  }, [view]);
  useFrame(() => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    camera.position.lerp(g.pos, 0.08);
    c.target.lerp(g.target, 0.08);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.002) goal.current = null;
  });
  const reactants = analysis?.species.filter((s) => s.side === "reactant") ?? [];
  return (
    <>
      <color attach="background" args={["#dfe4ea"]} />
      <fog attach="fog" args={["#dfe4ea", 2.5, 6]} />
      <LabEnvironment preset="chem" q={q} shadows shadowExtent={1} />
      <ContactShadows position={[0, 0.0005, -0.08]} scale={[1.7, 0.78]} opacity={0.4} blur={2.4} far={0.5} resolution={q.shadowSize >= 2048 ? 1024 : 512} />
      <OrbitControls ref={controls} makeDefault enabled={!dragging} target={[0, 0.06, 0]} minDistance={0.25} maxDistance={2.2} maxPolarAngle={1.48} enableDamping dampingFactor={0.12} />

      <Room />

      {/* permanent lab environment */}
      <Selectable id="shelf" position={[0, 0.36, -0.4]}>
        <ReagentShelf />
      </Selectable>
      <Selectable id="rack" position={[0.44, 0, -0.22]}>
        <TubeRack fills={["#cfe6f5", "#3d8fd6", null, "#f2c418", "#b9d9a0"]} />
      </Selectable>
      <Selectable id="scale" position={[-0.58, 0, -0.2]}>
        <DigitalScale reading="0.00 g" />
      </Selectable>
      <Selectable id="stirrer" position={[-0.36, 0, -0.27]}>
        <MagneticStirrer />
      </Selectable>
      <Selectable id="volumetric" position={[0.66, 0, -0.08]}>
        <VolumetricFlask />
      </Selectable>
      <Selectable id="cylinder" position={[0.56, 0, 0.12]}>
        <GraduatedCylinder />
      </Selectable>
      <Selectable id="pipette" position={[0.27, 0.004, 0.21]}>
        <Pipette />
      </Selectable>
      <Selectable id="dropper" position={[0.4, 0.004, 0.2]}>
        <Dropper />
      </Selectable>
      <Selectable id="goggles" position={[-0.5, 0, 0.16]}>
        <Goggles />
      </Selectable>
      <Selectable id="gloves" position={[-0.66, 0, 0.05]}>
        <Gloves />
      </Selectable>
      <Selectable id="waste" position={[0.72, 0, -0.3]}>
        <WasteBin />
      </Selectable>

      {/* reagent bottles for the current equation */}
      {reactants.map((s, i) => (
        <Selectable key={s.id} id={`bottle:${i}`} label={`${s.name} (${s.formula.text})`} position={[-0.5 + i * 0.075, 0, -0.06 - (i % 2) * 0.05]}>
          <ReagentBottle formula={s.formula.text} name={s.name} color={colorOf(s)} solid={s.state === "s"} hazard={s.hazards.length > 0} />
        </Selectable>
      ))}

      {analysis?.experiment && (
        <QtyContext.Provider value={{ qty: qty ?? null, amounts: amounts ?? {} }}>
          <Rig analysis={analysis} clock={clock} q={q} />
        </QtyContext.Provider>
      )}
    </>
  );
}

function Room() {
  return (
    <group>
      {/* epoxy-resin worktop (25 mm, rounded edge, marine edge lip) */}
      <RoundedBox args={[1.7, 0.03, 0.78]} radius={0.006} smoothness={4} position={[0, -0.015, -0.08]} receiveShadow>
        <meshPhysicalMaterial color="#1e2227" roughness={0.38} clearcoat={0.5} clearcoatRoughness={0.3} />
      </RoundedBox>
      {/* cabinet carcass, three doors with recessed pulls and a plinth */}
      <mesh position={[0, -0.46, -0.1]} receiveShadow>
        <boxGeometry args={[1.64, 0.82, 0.7]} />
        <meshStandardMaterial color="#dfe3e8" roughness={0.75} />
      </mesh>
      {[-0.55, 0, 0.55].map((x) => (
        <group key={x}>
          <RoundedBox args={[0.53, 0.74, 0.018]} radius={0.004} smoothness={3} position={[x, -0.43, 0.253]}>
            <meshStandardMaterial color="#e9edf1" roughness={0.6} />
          </RoundedBox>
          <RoundedBox args={[0.14, 0.014, 0.012]} radius={0.004} position={[x, -0.1, 0.268]}>
            <meshStandardMaterial color="#a3a9b1" metalness={0.9} roughness={0.25} />
          </RoundedBox>
        </group>
      ))}
      <mesh position={[0, -0.865, 0.21]}>
        <boxGeometry args={[1.64, 0.07, 0.02]} />
        <meshStandardMaterial color="#3a3f47" roughness={0.6} />
      </mesh>
      {/* overhead LED panels (emissive, picked up by the bloom pass) */}
      {[-0.5, 0.5].map((x) => (
        <mesh key={x} position={[x, 1.4, -0.05]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.6, 0.3]} />
          <meshBasicMaterial color={[1.6, 1.6, 1.55]} toneMapped={false} />
        </mesh>
      ))}
      {/* floor and walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.9, 0]} receiveShadow>
        <planeGeometry args={[8, 8]} />
        <meshStandardMaterial color="#c9ced5" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.6, -0.5]} receiveShadow>
        <planeGeometry args={[6, 3]} />
        <meshStandardMaterial color="#eef1f4" roughness={0.95} />
      </mesh>
      {/* tiled splash-back */}
      <mesh position={[0, 0.16, -0.495]}>
        <planeGeometry args={[1.7, 0.32]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
      {/* window light */}
      <mesh position={[1.2, 0.9, -0.49]}>
        <planeGeometry args={[0.8, 0.7]} />
        <meshBasicMaterial color="#fffbe8" />
      </mesh>
    </group>
  );
}

/* ---------- helpers ---------- */

const WATER = new THREE.Color("#cfe6f5");
const colorOf = (s: Species | undefined): string | null => (!s ? null : s.state === "aq" || s.state === "l" ? (s.sub?.color.aq ?? s.sub?.color.l ?? null) : s.state === "s" ? (s.sub?.color.s ?? "#e8e6e0") : null);
const col = (c: string | null) => (c ? new THREE.Color(c) : WATER.clone());
const eff = <K extends LabEffect["kind"]>(a: Analysis, k: K) => a.experiment!.effects.find((e) => e.kind === k) as Extract<LabEffect, { kind: K }> | undefined;
function prog(a: Analysis, id: string, t: number) {
  const s = a.experiment!.steps.find((x) => x.id === id);
  if (!s) return t > 0 ? 1 : 0;
  return clamp01((t - s.t0) / (s.t1 - s.t0));
}
const rand = (i: number, k = 1) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Instanced particle cloud updated by a callback each frame. */
function Particles({
  count,
  color,
  size,
  opacity = 1,
  additive = false,
  update,
}: {
  count: number;
  color: string;
  size: number;
  opacity?: number;
  additive?: boolean;
  update: (i: number, out: THREE.Vector3) => number; // returns scale (0 hides)
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }), []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      const sc = update(i, tmp.p);
      tmp.s.setScalar(Math.max(sc, 0.00001));
      tmp.m.compose(tmp.p, tmp.q, tmp.s);
      mesh.setMatrixAt(i, tmp.m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  if (count <= 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[size, 8, 6]} />
      <meshStandardMaterial color={color} transparent={opacity < 1 || additive} opacity={opacity} depthWrite={!additive && opacity >= 1} blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} roughness={0.3} />
    </instancedMesh>
  );
}

/* ---------- experiment rig ---------- */

function Rig({ analysis, clock, q }: { analysis: Analysis; clock: LabClock; q: QualityPreset }) {
  const setup = analysis.experiment!.setup;
  if (setup === "heat") return <HeatRig analysis={analysis} clock={clock} q={q} />;
  if (setup === "burn") return <BurnRig analysis={analysis} clock={clock} q={q} />;
  if (setup === "chamber") return <ChamberRig analysis={analysis} clock={clock} q={q} />;
  return <SolutionRig analysis={analysis} clock={clock} q={q} />;
}

function SolutionRig({ analysis, clock, q }: { analysis: Analysis; clock: LabClock; q: QualityPreset }) {
  const exp = analysis.experiment!;
  const R = analysis.species.filter((s) => s.side === "reactant");
  const flask = exp.setup === "solid-solution";
  const solutionIdx = exp.vesselReagent ?? 0;
  const solution = R[solutionIdx];
  const other = R.find((_, i) => i !== solutionIdx);
  const solidIsMetal = other?.sub?.cls === "element-metal";
  const mixMode = exp.setup === "mix";
  // in "mix" the main vessel starts with reagent 0 and reagent 1 is poured in
  const startColor = mixMode ? col(colorOf(R[0])) : WATER.clone();
  const pouredColor = col(colorOf(mixMode ? R[1] : solution));
  const colorFx = eff(analysis, "solution-color");
  const finalColor = colorFx ? col(colorFx.to) : null;
  const ppt = eff(analysis, "precipitate");
  const bubbles = eff(analysis, "bubbles");
  const deposit = eff(analysis, "deposit");
  const dissolve = eff(analysis, "dissolve");
  const temp = eff(analysis, "temperature");
  const catalyst = analysis.parsed?.conditions.find((c) => c.kind === "catalyst");
  const solidColor = catalyst ? "#2b2622" : (colorOf(other) ?? "#c9ccd1");

  const main = useRef<THREE.Mesh>(null);
  const mainMat = useRef<THREE.MeshPhysicalMaterial>(null);
  const pourer = useRef<THREE.Group>(null);
  const pourLiquid = useRef<THREE.Mesh>(null);
  const stream = useRef<THREE.Mesh>(null);
  const rod = useRef<THREE.Group>(null);
  const solid = useRef<THREE.Group>(null);
  const solidMat = useRef<THREE.MeshStandardMaterial>(null);
  const thermo = useRef<THREE.Mesh>(null);
  const meniscus = useRef<THREE.Mesh>(null);
  const state = useRef({ level: 0, solidPos: new THREE.Vector3() });
  const { qty } = useContext(QtyContext);
  const qtyRef = useRef(qty);
  useEffect(() => {
    qtyRef.current = qty;
  }, [qty]);

  const radius = (y: number) => (flask ? flaskRadiusAt(y) - 0.002 : 0.0335);
  const pptCount = ppt ? Math.round(160 * q.particles) : 0;
  const bubbleCount = bubbles ? Math.round(70 * bubbles.vigor * q.particles) + 6 : 0;
  const tmpC = useMemo(() => new THREE.Color(), []);
  const coloredBefore = colorOf(R[0]) || colorOf(mixMode ? R[1] : solution) ? 1 : 0;
  const coloredAfter = colorFx ? (colorFx.to ? 1 : 0) : coloredBefore;

  useFrame(() => {
    const t = clock.t;
    const pPour = prog(analysis, "pour", t);
    const pIns = prog(analysis, "insert", t);
    const pStir = prog(analysis, "stir", t);
    const rp = prog(analysis, "react", t);
    // pouring vessel
    const lift = smoothstep(0, 0.3, pPour) - smoothstep(0.78, 1, pPour);
    const tilt = smoothstep(0.25, 0.5, pPour) * (1 - smoothstep(0.72, 0.9, pPour));
    if (pourer.current) {
      pourer.current.position.set(THREE.MathUtils.lerp(-0.2, -0.085, lift), THREE.MathUtils.lerp(0, flask ? 0.16 : 0.12, lift), THREE.MathUtils.lerp(0.07, 0, lift));
      pourer.current.rotation.z = -tilt * 1.9;
    }
    const flow = smoothstep(0.35, 0.72, pPour);
    if (pourLiquid.current) {
      const h = Math.max(0.002, 0.05 * (1 - flow));
      pourLiquid.current.scale.y = h;
      pourLiquid.current.position.y = 0.003 + h / 2;
    }
    if (stream.current) {
      const top = flask ? 0.17 : 0.13;
      const bottom = (mixMode ? 0.03 : 0) + (flask ? 0.04 : 0.032) * flow;
      stream.current.visible = tilt > 0.7 && flow < 0.99;
      stream.current.scale.y = Math.max(0.01, top - bottom);
      stream.current.position.set(-0.03, (top + bottom) / 2, 0);
    }
    const base = mixMode ? 0.03 : 0;
    const level = base + (flask ? 0.04 : 0.032) * flow;
    state.current.level = level;
    if (main.current) {
      const h = Math.max(0.0005, level);
      main.current.scale.set(1, h, 1);
      main.current.position.y = 0.003 + h / 2;
      main.current.visible = level > 0.001;
      if (meniscus.current) {
        meniscus.current.visible = level > 0.002;
        meniscus.current.position.set(0, 0.003 + h - 0.0004, 0);
        meniscus.current.rotation.x = Math.PI / 2;
        const rr = flask ? (flaskRadiusAt(0.003 + h) - 0.002) / 0.04 : 1;
        meniscus.current.scale.set(rr, rr, 1);
      }
      if (flask) {
        const rTop = flaskRadiusAt(0.003 + h) - 0.002;
        main.current.scale.set(rTop / 0.04, h, rTop / 0.04);
      }
    }
    // colour: start → poured mix → products; precipitate turbidity
    if (mainMat.current) {
      tmpC.copy(startColor).lerp(pouredColor, mixMode ? 0.5 * flow : flow > 0 ? 1 : 0);
      if (finalColor) tmpC.lerp(finalColor, smoothstep(0.05, 0.9, rp));
      const amount = THREE.MathUtils.lerp(coloredBefore, coloredAfter, smoothstep(0.05, 0.9, rp));
      let opacity = THREE.MathUtils.lerp(0.38, 0.75, amount);
      if (ppt) {
        const turb = 0.75 * smoothstep(0, 0.25, rp) * (1 - 0.55 * smoothstep(0.45, 1, rp));
        tmpC.lerp(new THREE.Color(ppt.color), turb);
        opacity = Math.max(opacity, 0.38 + turb * 0.5);
      }
      mainMat.current.color.copy(tmpC);
      mainMat.current.opacity = opacity;
    }
    // stirring rod
    if (rod.current) {
      if (pStir > 0 && pStir < 1) {
        const w = pStir * Math.PI * 6;
        rod.current.position.set(Math.cos(w) * 0.012, 0.1, Math.sin(w) * 0.012);
        rod.current.rotation.set(0.15, 0, 0.12);
      } else {
        rod.current.position.set(0.13, 0.003, 0.09);
        rod.current.rotation.set(0, 0.4, Math.PI / 2);
      }
    }
    // solid reagent: moves from dish into the vessel, then dissolves / gets coated
    if (solid.current) {
      const from = new THREE.Vector3(0.17, 0.012, 0.08);
      const to = new THREE.Vector3(0, solidIsMetal && !flask ? 0.04 : 0.006, 0);
      const k = smoothstep(0, 1, pIns);
      solid.current.position.lerpVectors(from, to, k);
      solid.current.position.y += Math.sin(k * Math.PI) * 0.09;
      const shrink = dissolve ? 1 - 0.65 * smoothstep(0, 1, rp) : 1;
      solid.current.scale.setScalar(Math.max(0.05, shrink));
      state.current.solidPos.copy(solid.current.position);
      if (solidMat.current && deposit) {
        solidMat.current.color.set(solidColor).lerp(new THREE.Color(deposit.color), smoothstep(0.1, 0.85, rp));
        solidMat.current.roughness = THREE.MathUtils.lerp(0.35, 0.85, smoothstep(0.1, 0.85, rp));
      }
    }
    if (thermo.current) {
      // 0–100 °C scale; reading from the calorimetry calculation when available
      const qq = qtyRef.current;
      const T = qq && qq.tEnd != null ? qq.tStart + (qq.deltaT ?? 0) * smoothstep(0, 0.8, rp) : 25 + (temp ? temp.direction * Math.min(1, Math.abs(temp.dH) / 60) * 15 : 0) * smoothstep(0, 0.7, rp);
      const s = Math.min(0.98, Math.max(0.02, T / 100));
      thermo.current.scale.y = s;
      thermo.current.position.y = 0.004 + (0.19 * s) / 2;
    }
  });

  return (
    <group>
      <Selectable id={flask ? "flask" : "beaker"} position={[0, 0, 0]}>
        {flask ? <FlaskGlass /> : <BeakerGlass />}
        <mesh ref={main} position={[0, 0.003, 0]}>
          <cylinderGeometry args={flask ? [0.04, 0.04, 1, 40] : [0.0335, 0.0335, 1, 40]} />
          <meshPhysicalMaterial ref={mainMat} transparent roughness={0.04} ior={1.333} clearcoat={1} clearcoatRoughness={0.02} specularIntensity={0.8} depthWrite={false} />
        </mesh>
        {/* concave meniscus ring at the liquid surface (water wets glass) */}
        <mesh ref={meniscus} visible={false}>
          <torusGeometry args={[flask ? 0.04 : 0.0332, 0.0012, 8, 48]} />
          <meshPhysicalMaterial color="#e8f3fb" transparent opacity={0.55} roughness={0.03} clearcoat={1} depthWrite={false} />
        </mesh>
        {ppt && (
          <Particles
            count={pptCount}
            color={ppt.color}
            size={0.0022}
            update={(i, out) => {
              const rp = prog(analysis, "react", clock.t);
              const spawn = rand(i) * 0.6;
              const life = clamp01((rp - spawn) / 0.35);
              if (rp <= spawn) return 0;
              const a = rand(i, 2) * Math.PI * 2;
              const r = Math.sqrt(rand(i, 3)) * radius(0.01) * 0.85;
              const yStart = 0.006 + rand(i, 4) * Math.max(0.01, state.current.level - 0.006);
              const yEnd = 0.004 + rand(i, 5) * 0.006 * (1 - r / 0.04);
              out.set(Math.cos(a) * r, THREE.MathUtils.lerp(yStart, yEnd, smoothstep(0, 1, life)), Math.sin(a) * r);
              return 1;
            }}
          />
        )}
        {bubbles && (
          <Particles
            count={bubbleCount}
            color="#ffffff"
            size={0.0026}
            opacity={0.65}
            update={(i, out) => {
              const t = clock.t;
              const rp = prog(analysis, "react", t);
              const intensity = smoothstep(0, 0.12, rp) * (1 - 0.8 * smoothstep(0.75, 1, rp));
              if (intensity <= 0 || rand(i, 9) > intensity) return 0;
              const lvl = state.current.level;
              const speed = 0.35 + rand(i) * 0.4;
              const ph = (t * speed + rand(i, 2)) % 1;
              const src = state.current.solidPos;
              const fromSolid = other?.state === "s" || !!catalyst;
              const a = rand(i, 3) * Math.PI * 2;
              const r = fromSolid ? 0.004 + rand(i, 4) * 0.01 : Math.sqrt(rand(i, 4)) * 0.028;
              const x = (fromSolid ? src.x : 0) + Math.cos(a) * r;
              const z = (fromSolid ? src.z : 0) + Math.sin(a) * r;
              const y0 = fromSolid ? Math.min(src.y, lvl) : 0.005;
              out.set(x + Math.sin(t * 6 + i) * 0.0015, y0 + ph * Math.max(0.002, lvl - y0), z);
              return 0.6 + rand(i, 5) * 0.8;
            }}
          />
        )}
      </Selectable>

      {/* pouring beaker */}
      <group ref={pourer} position={[-0.2, 0, 0.07]}>
        <Selectable id="beaker:2" label={`Stakan: ${(mixMode ? R[1] : solution)?.formula.text ?? ""}`} position={[0, 0, 0]}>
          <BeakerGlass scale={0.85} />
          <mesh ref={pourLiquid} position={[0, 0.028, 0]} scale={[1, 0.05, 1]}>
            <cylinderGeometry args={[0.0282, 0.0282, 1, 32]} />
            <meshPhysicalMaterial color={liquidLook(colorOf(mixMode ? R[1] : solution)).color} transparent opacity={liquidLook(colorOf(mixMode ? R[1] : solution)).opacity} depthWrite={false} />
          </mesh>
        </Selectable>
      </group>
      <mesh ref={stream} visible={false}>
        <cylinderGeometry args={[0.0018, 0.0022, 1, 8]} />
        <meshPhysicalMaterial color={pouredColor} transparent opacity={0.7} depthWrite={false} />
      </mesh>

      <group ref={rod}>
        <Selectable id="rod" position={[0, 0, 0]}>
          <GlassRod />
        </Selectable>
      </group>

      {temp && (
        <Selectable id="thermometer" position={[flask ? 0.012 : 0.02, 0.005, -0.016]} rotation={[0.12, 0, -0.1]}>
          <Thermometer columnRef={thermo} />
        </Selectable>
      )}

      <SolutionOverlays analysis={analysis} clock={clock} q={q} mainY={0} addedPos={pourer} solidPos={solid} flask={flask} />

      {other && exp.setup !== "mix" && (
        <>
          <Selectable id="dish" position={[0.17, 0, 0.08]}>
            <EvaporatingDish />
          </Selectable>
          <group ref={solid}>
            {solidIsMetal ? (
              <mesh castShadow rotation={[0, 0.4, flask ? Math.PI / 2 : 0]}>
                <boxGeometry args={[0.008, flask ? 0.03 : 0.075, 0.014]} />
                <meshStandardMaterial ref={solidMat} color={solidColor} metalness={0.85} roughness={0.35} />
              </mesh>
            ) : (
              <mesh castShadow scale={catalyst ? [1, 0.35, 1] : [1, 0.8, 1]}>
                <dodecahedronGeometry args={[catalyst ? 0.014 : 0.012, 0]} />
                <meshStandardMaterial ref={solidMat} color={solidColor} roughness={0.9} />
              </mesh>
            )}
          </group>
          {solidIsMetal && (
            <Selectable id="tongs" position={[0.25, 0, 0.13]} rotation={[0, 0.5, 0]}>
              <Tongs />
            </Selectable>
          )}
        </>
      )}
    </group>
  );
}

function HeatRig({ analysis, clock, q }: { analysis: Analysis; clock: LabClock; q: QualityPreset }) {
  const R = analysis.species.filter((s) => s.side === "reactant");
  const residue = eff(analysis, "residue");
  const gas = analysis.species.find((s) => s.side === "product" && s.state === "g");
  const solidMat = useRef<THREE.MeshStandardMaterial>(null);
  const solid = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null);
  const lampRef = useRef(0);
  const flameHolder = useRef<THREE.Group>(null);
  const startColor = colorOf(R[0]) ?? "#e8e6e0";
  const tilt = -0.55;
  // tube mouth in world space (tube length 0.15 along local +y)
  const base = new THREE.Vector3(0, 0.118, -0.03);
  const mouth = base.clone().add(new THREE.Vector3(-Math.sin(tilt) * 0.15, Math.cos(tilt) * 0.15, 0));
  useFrame(() => {
    const t = clock.t;
    const load = prog(analysis, "load", t);
    const ign = prog(analysis, "ignite", t);
    const rp = prog(analysis, "react", t);
    const done = prog(analysis, "done", t);
    lampRef.current = smoothstep(0, 1, ign) * (1 - smoothstep(0.3, 1, done));
    if (flameHolder.current) flameHolder.current.scale.setScalar(Math.max(0.001, lampRef.current));
    if (solid.current) solid.current.scale.set(1, Math.max(0.05, smoothstep(0, 1, load) * (1 - 0.25 * rp)), 1);
    if (solidMat.current) {
      solidMat.current.color.set(startColor);
      if (residue) solidMat.current.color.lerp(new THREE.Color(residue.color), smoothstep(0.1, 0.9, rp));
      solidMat.current.emissive.set("#ff6a1a");
      solidMat.current.emissiveIntensity = 0.45 * smoothstep(0, 0.3, rp) * (1 - done);
    }
    if (glow.current) glow.current.opacity = 0.5 * smoothstep(0, 0.3, rp) * (1 - done);
  });
  return (
    <group>
      <Selectable id="stand" position={[0.03, 0, -0.03]}>
        <Stand clampY={0.2} />
      </Selectable>
      <Selectable id="tube" position={[base.x, base.y, base.z]} rotation={[0, 0, tilt]}>
        <TubeGlass />
        <mesh ref={solid} position={[0, 0.012, 0]}>
          <cylinderGeometry args={[0.0078, 0.0078, 0.02, 16]} />
          <meshStandardMaterial ref={solidMat} color={startColor} roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.006, 0]}>
          <sphereGeometry args={[0.014, 16, 12]} />
          <meshBasicMaterial ref={glow} color="#ff7a1a" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </Selectable>
      <Selectable id="lamp" position={[0.0, 0, -0.03]}>
        <SpiritLamp flame={0} />
        <group ref={flameHolder} position={[0, 0.068, 0]}>
          <Flame color="#ffad4d" size={0.9} />
        </group>
      </Selectable>
      {gas && (
        <Particles
          count={Math.round(40 * q.particles)}
          color={gas.sub?.color.g ?? "#ffffff"}
          size={0.005}
          opacity={0.25}
          update={(i, out) => {
            const t = clock.t;
            const rp = prog(analysis, "react", t);
            if (rp <= 0.05 || rp >= 1) return 0;
            const ph = (t * (0.4 + rand(i) * 0.3) + rand(i, 2)) % 1;
            out.set(mouth.x + ph * 0.05 + Math.sin(t * 3 + i) * 0.006, mouth.y + ph * 0.12, mouth.z + (rand(i, 3) - 0.5) * 0.02);
            return (0.5 + ph) * smoothstep(0.05, 0.2, rp);
          }}
        />
      )}
      <Selectable id="dish" position={[0.18, 0, 0.08]}>
        <EvaporatingDish fill={startColor} />
      </Selectable>
      <HeatOverlays analysis={analysis} clock={clock} q={q} mouth={mouth} base={base} />
    </group>
  );
}

function BurnRig({ analysis, clock, q }: { analysis: Analysis; clock: LabClock; q: QualityPreset }) {
  const R = analysis.species.filter((s) => s.side === "reactant");
  const fuel = R.find((s) => s.formula.text !== "O2");
  const metal = fuel?.sub?.cls === "element-metal";
  const flame = eff(analysis, "flame");
  const residue = eff(analysis, "residue");
  const water = analysis.species.some((s) => s.side === "product" && s.formula.text === "H2O");
  const holder = useRef<THREE.Group>(null);
  const ribbon = useRef<THREE.Mesh>(null);
  const residueRef = useRef<THREE.Mesh>(null);
  const intensity = useRef(0);
  useFrame(() => {
    const t = clock.t;
    const ign = prog(analysis, "ignite", t);
    const rp = prog(analysis, "react", t);
    const done = prog(analysis, "done", t);
    intensity.current = smoothstep(0, 1, ign) * (metal ? 1 - smoothstep(0.85, 1, rp) : 1 - 0.7 * smoothstep(0, 1, done));
    if (holder.current) holder.current.scale.setScalar(Math.max(0.001, intensity.current));
    if (ribbon.current) ribbon.current.scale.y = Math.max(0.02, 1 - smoothstep(0, 1, rp));
    if (residueRef.current) residueRef.current.scale.setScalar(Math.max(0.001, smoothstep(0, 1, rp)));
  });
  return (
    <group>
      {metal ? (
        <>
          <Selectable id="dish" position={[0, 0, 0]}>
            <EvaporatingDish />
            <mesh ref={residueRef} position={[0, 0.006, 0]} scale={0.001}>
              <sphereGeometry args={[0.022, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={residue?.color ?? "#f4f4f2"} roughness={1} />
            </mesh>
          </Selectable>
          <Selectable id="tongs" position={[0.11, 0.07, 0]} rotation={[0, 0, 0.3]}>
            <Tongs />
          </Selectable>
          <mesh ref={ribbon} position={[0, 0.07, 0]} castShadow>
            <boxGeometry args={[0.004, 0.06, 0.001]} />
            <meshStandardMaterial color={fuel?.sub?.color.s ?? "#c7cace"} metalness={0.8} roughness={0.3} />
          </mesh>
          <group ref={holder} position={[0, 0.07, 0]}>
            <Flame color={flame?.color ?? "#ffffff"} size={1.6} />
            <pointLight color="#ffffff" intensity={0.25} distance={0.6} />
          </group>
          <BurnOverlays analysis={analysis} clock={clock} q={q} flameY={0.08} />
        </>
      ) : (
        <>
          <Selectable id="burner" position={[0, 0, 0]}>
            <Burner flame={0} color={flame?.color ?? "#4f8fff"} />
            <group ref={holder} position={[0, 0.11, 0]}>
              <Flame color={flame?.color ?? "#4f8fff"} size={1.5} />
            </group>
          </Selectable>
          <BurnOverlays analysis={analysis} clock={clock} q={q} flameY={0.13} />
          {water && (
            <>
              <Selectable id="stand" position={[0.08, 0, -0.04]}>
                <Stand clampY={0.27} />
              </Selectable>
              <Selectable id="gasjar" position={[0, 0.36, 0]} rotation={[Math.PI, 0, 0]}>
                <GasJar />
              </Selectable>
              <Particles
                count={Math.round(50 * q.particles)}
                color="#e6f4ff"
                size={0.0022}
                opacity={0.7}
                update={(i, out) => {
                  const rp = prog(analysis, "react", clock.t);
                  if (rp <= rand(i) * 0.8) return 0;
                  const a = rand(i, 2) * Math.PI * 2;
                  out.set(Math.cos(a) * 0.029, 0.22 + rand(i, 3) * 0.12, Math.sin(a) * 0.029);
                  return 1;
                }}
              />
            </>
          )}
        </>
      )}
    </group>
  );
}

function ChamberRig({ analysis, clock, q }: { analysis: Analysis; clock: LabClock; q: QualityPreset }) {
  const groups = useMemo(() => {
    const per = (s: Species) => Math.min(8, Math.max(2, Math.round(s.coef * 3)));
    const colorFor = (s: Species) => {
      const els = Object.keys(s.formula.counts).filter((e) => e !== "H");
      const el = els.sort((a, b) => (BY_SYMBOL[b]?.mass ?? 0) - (BY_SYMBOL[a]?.mass ?? 0))[0] ?? "H";
      return colorOf(s) ?? BY_SYMBOL[el]?.color ?? "#ffffff";
    };
    return analysis.species.map((s) => ({ s, n: Math.round(per(s) * Math.max(0.6, q.particles)), color: colorFor(s) }));
  }, [analysis, q.particles]);
  return (
    <Selectable id="chamber" position={[0, 0, 0]}>
      <Chamber>
        {groups.map((g, gi) => (
          <Particles
            key={g.s.id}
            count={g.n}
            color={g.color}
            size={0.008}
            update={(i, out) => {
              const t = clock.t;
              const rp = prog(analysis, "react", t);
              const loaded = prog(analysis, "load", t) || (t > 0 ? 1 : 0);
              const k = gi * 31 + i;
              const vis = g.s.side === "reactant" ? (1 - smoothstep(0.2, 0.8, rp)) * smoothstep(0, 0.6, loaded) : smoothstep(0.2, 0.8, rp);
              if (vis <= 0.01) return 0;
              const w = t * (0.6 + rand(k) * 0.8) + rand(k, 2) * 10;
              const r = 0.03 + rand(k, 3) * 0.06;
              out.set(Math.cos(w) * r, 0.15 + Math.sin(w * 1.3 + k) * 0.06, Math.sin(w) * r);
              return vis;
            }}
          />
        ))}
      </Chamber>
      {analysis.species.map((s, i) => (
        <FollowTag
          key={`t${s.id}`}
          accent={s.side === "product" && s.state === "g"}
          text={`${s.coef > 1 ? s.coef : ""}${prettyFormula(s.formula.text)}${s.state === "g" ? " (gaz)" : ""}`}
          clock={clock}
          at={() => [((i % 3) - 1) * 0.09, 0.32 + Math.floor(i / 3) * 0.025, 0]}
          visible={(t) => {
            const rp = prog(analysis, "react", t);
            return s.side === "reactant" ? rp < 0.3 : rp > 0.75;
          }}
        />
      ))}
    </Selectable>
  );
}

/* ---------- names, gas plumes and live readouts ---------- */

const QtyContext = createContext<{ qty: QuantityResult | null; amounts: Record<string, Amount> }>({ qty: null, amounts: {} });

const STATE_TXT: Record<string, string> = { aq: "eritma", s: "qattiq", l: "suyuq", g: "gaz" };

/** Label text for a reagent while it is being added: formula, state and the real amount. */
function useReagentLabel(sp: Species | undefined) {
  const { amounts } = useContext(QtyContext);
  if (!sp) return "";
  const a = amounts[sp.id] ?? defaultAmount(sp);
  const amount = a.kind === "solution" ? `${fmtSig(a.conc, 2)} M · ${fmtSig(a.volume, 3)} mL` : a.kind === "gas" ? `${fmtSig(a.volume, 2)} L` : a.kind === "liquid" ? `${fmtSig(a.volume, 3)} mL` : `${fmtSig(a.mass, 3)} g`;
  return `${prettyFormula(sp.formula.text)} (${STATE_TXT[sp.state ?? "s"] ?? ""}) · ${amount}`;
}

/**
 * A name tag that follows a point and is shown only while `visible(t)` is true. Every substance is
 * labelled while it is being added, the labels disappear once the reagents are mixed, and released
 * gases get their own tag.
 */
function FollowTag({ text, clock, at, visible, height = 0.016, accent }: { text: string; clock: LabClock; at: (t: number) => THREE.Vector3Tuple; visible: (t: number) => boolean; height?: number; accent?: boolean }) {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(() => {
    const sp = ref.current;
    if (!sp) return;
    const t = clock.t;
    sp.visible = visible(t);
    if (sp.visible) sp.position.set(...at(t));
  });
  if (!text) return null;
  return <TextSprite spriteRef={ref} text={accent ? `↑ ${text}` : text} height={height} />;
}

/** A gas leaving the vessel as its own visible plume (tinted for coloured gases such as NO₂, Cl₂). */
function GasPlume({ clock, analysis, origin, color, count, spread = 0.02 }: { clock: LabClock; analysis: Analysis; origin: THREE.Vector3; color: string; count: number; spread?: number }) {
  return (
    <Particles
      count={count}
      color={color}
      size={0.006}
      opacity={0.22}
      update={(i, out) => {
        const t = clock.t;
        const rp = prog(analysis, "react", t);
        const done = prog(analysis, "done", t);
        const on = smoothstep(0.08, 0.25, rp) * (1 - 0.7 * done);
        if (on <= 0.01 || rand(i, 7) > on) return 0;
        const ph = (t * (0.18 + rand(i) * 0.15) + rand(i, 2)) % 1;
        const swirl = Math.sin(t * 1.7 + i) * 0.01;
        out.set(origin.x + (rand(i, 3) - 0.5) * spread * (1 + ph * 3) + swirl, origin.y + ph * 0.16, origin.z + (rand(i, 4) - 0.5) * spread * (1 + ph * 3));
        return (0.6 + ph * 1.8) * on;
      }}
    />
  );
}

/** Live numeric readout (temperature, pH) drawn as a sprite; re-rendered only when the shown value changes. */
function Readout({ clock, analysis, position, value, format }: { clock: LabClock; analysis: Analysis; position: THREE.Vector3Tuple; value: (rp: number) => number; format: (v: number) => string }) {
  const [shown, setShown] = useState(() => format(value(0)));
  useFrame(() => {
    const txt = format(value(prog(analysis, "react", clock.t)));
    if (txt !== shown) setShown(txt);
  });
  return <TextSprite text={shown} position={position} height={0.014} mono />;
}

/** Labels, gas plumes and readouts for the solution rigs. */
function SolutionOverlays({ analysis, clock, q, mainY, addedPos, solidPos, flask }: { analysis: Analysis; clock: LabClock; q: QualityPreset; mainY: number; addedPos: React.RefObject<THREE.Group | null>; solidPos: React.RefObject<THREE.Group | null>; flask: boolean }) {
  const { qty } = useContext(QtyContext);
  const exp = analysis.experiment!;
  const R = analysis.species.filter((s) => s.side === "reactant");
  const mix = exp.setup === "mix";
  const solutionIdx = exp.vesselReagent ?? 0;
  const inVessel = mix ? R[0] : undefined;
  const poured = mix ? R[1] : R[solutionIdx];
  const solid = mix ? undefined : R.find((_, i) => i !== solutionIdx);
  const gases = analysis.species.filter((s) => s.side === "product" && s.state === "g");
  const ppt = analysis.species.find((s) => s.side === "product" && s.state === "s" && s.sub && s.sub.cls !== "element-metal" && (s.sub.sol === "i" || s.sub.sol === "sl"));
  const metal = analysis.species.find((s) => s.side === "product" && s.state === "s" && s.sub?.cls === "element-metal");
  const [r0, r1] = exp.reaction;
  const mixedAt = r0 + (r1 - r0) * 0.12;
  const lblVessel = useReagentLabel(inVessel);
  const lblPoured = useReagentLabel(poured);
  const lblSolid = useReagentLabel(solid);
  const top = flask ? 0.19 : 0.15;
  const pos = useMemo(() => new THREE.Vector3(), []);
  const gasLitres = (id: string) => qty?.products.find((p) => p.id === id)?.gasLitres ?? null;
  const pptGrams = ppt ? qty?.products.find((p) => p.id === ppt.id)?.grams : undefined;
  const tempFx = eff(analysis, "temperature");
  const ph = qty?.pH && qty.pH.after !== null ? qty.pH : null;
  return (
    <>
      {inVessel && <FollowTag text={lblVessel} clock={clock} at={() => [0, top, 0]} visible={(t) => t < mixedAt} />}
      {poured && (
        <FollowTag
          text={lblPoured}
          clock={clock}
          at={() => {
            const g = addedPos.current;
            if (g) pos.copy(g.position);
            return [pos.x, pos.y + 0.13, pos.z];
          }}
          visible={(t) => t < mixedAt}
        />
      )}
      {solid && (
        <FollowTag
          text={lblSolid}
          clock={clock}
          at={() => {
            const g = solidPos.current;
            if (g) pos.copy(g.position);
            return [pos.x, pos.y + 0.05, pos.z];
          }}
          visible={(t) => t < mixedAt}
        />
      )}
      {gases.map((g, i) => {
        const L = gasLitres(g.id);
        return (
          <group key={g.id}>
            <GasPlume clock={clock} analysis={analysis} origin={new THREE.Vector3(0.006 * i, mainY + (flask ? 0.12 : 0.1), 0)} color={g.sub?.color.g ?? "#f2f6fa"} count={Math.round(36 * q.particles) + 8} />
            <FollowTag
              accent
              text={`${prettyFormula(g.formula.text)} gazi${L ? ` · ${fmtSig(L, 2)} L` : ""}`}
              clock={clock}
              at={(t) => [0.05 + i * 0.02, mainY + (flask ? 0.24 : 0.21) + i * 0.03 + 0.02 * prog(analysis, "react", t), 0]}
              visible={(t) => t >= r0 + (r1 - r0) * 0.1}
            />
          </group>
        );
      })}
      {ppt && <FollowTag text={`${prettyFormula(ppt.formula.text)} ↓ cho‘kma${pptGrams ? ` · ${fmtSig(pptGrams, 2)} g` : ""}`} clock={clock} at={() => [0.06, 0.02, 0.03]} visible={(t) => t >= r0 + (r1 - r0) * 0.35} />}
      {metal && <FollowTag text={`${prettyFormula(metal.formula.text)} qoplamasi`} clock={clock} at={() => [-0.06, 0.06, 0.03]} visible={(t) => t >= r0 + (r1 - r0) * 0.4} />}
      {tempFx && qty && qty.tEnd !== null && (
        <Readout clock={clock} analysis={analysis} position={[0.075, 0.13, -0.016]} value={(rp) => qty.tStart + (qty.deltaT ?? 0) * smoothstep(0, 0.8, rp)} format={(v) => `${v.toFixed(1).replace(".", ",")} °C`} />
      )}
      {ph && (
        <Readout
          clock={clock}
          analysis={analysis}
          position={[-0.075, 0.12, -0.02]}
          value={(rp) => {
            const before = ph.before[0]?.pH ?? 7;
            return before + ((ph.after ?? before) - before) * smoothstep(0, 0.6, rp);
          }}
          format={(v) => `pH ${v.toFixed(1).replace(".", ",")}`}
        />
      )}
    </>
  );
}

function HeatOverlays({ analysis, clock, q, mouth, base }: { analysis: Analysis; clock: LabClock; q: QualityPreset; mouth: THREE.Vector3; base: THREE.Vector3 }) {
  const { qty } = useContext(QtyContext);
  const exp = analysis.experiment!;
  const R = analysis.species.filter((s) => s.side === "reactant");
  const lbl = useReagentLabel(R[0]);
  const gases = analysis.species.filter((s) => s.side === "product" && s.state === "g");
  const solids = analysis.species.filter((s) => s.side === "product" && s.state === "s");
  const loadEnd = exp.steps.find((s) => s.id === "load")?.t1 ?? 0;
  const [r0, r1] = exp.reaction;
  return (
    <>
      <FollowTag text={lbl} clock={clock} at={(t) => (t < loadEnd ? [0.18, 0.06, 0.08] : [base.x + 0.05, base.y + 0.02, base.z + 0.02])} visible={(t) => t < r0 + (r1 - r0) * 0.15} />
      {gases.map((g, i) => {
        const L = qty?.products.find((p) => p.id === g.id)?.gasLitres;
        return (
          <group key={g.id}>
            <GasPlume clock={clock} analysis={analysis} origin={mouth} color={g.sub?.color.g ?? "#f2f6fa"} count={Math.round(30 * q.particles) + 6} />
            <FollowTag accent text={`${prettyFormula(g.formula.text)} gazi${L ? ` · ${fmtSig(L, 2)} L` : ""}`} clock={clock} at={() => [mouth.x + 0.04, mouth.y + 0.12 + i * 0.03, mouth.z]} visible={(t) => t > r0 + (r1 - r0) * 0.15} />
          </group>
        );
      })}
      {solids.map((p, i) => (
        <FollowTag key={p.id} text={`${prettyFormula(p.formula.text)} (qattiq qoldiq)`} clock={clock} at={() => [base.x - 0.06, base.y - 0.03 - i * 0.025, base.z + 0.03]} visible={(t) => t > r0 + (r1 - r0) * 0.7} />
      ))}
    </>
  );
}

function BurnOverlays({ analysis, clock, q, flameY }: { analysis: Analysis; clock: LabClock; q: QualityPreset; flameY: number }) {
  const { qty } = useContext(QtyContext);
  const exp = analysis.experiment!;
  const R = analysis.species.filter((s) => s.side === "reactant");
  const fuel = R.find((s) => s.formula.text !== "O2");
  const o2 = R.find((s) => s.formula.text === "O2");
  const lblFuel = useReagentLabel(fuel);
  const gases = analysis.species.filter((s) => s.side === "product" && s.state === "g");
  const others = analysis.species.filter((s) => s.side === "product" && s.state !== "g");
  const [r0, r1] = exp.reaction;
  return (
    <>
      <FollowTag text={lblFuel} clock={clock} at={() => [0.07, flameY - 0.04, 0.04]} visible={(t) => t < r0 + (r1 - r0) * 0.1} />
      {o2 && <FollowTag text="O₂ (havodan)" clock={clock} at={() => [-0.07, flameY + 0.03, 0.03]} visible={(t) => t < r0 + (r1 - r0) * 0.1} />}
      {gases.map((g, i) => {
        const L = qty?.products.find((p) => p.id === g.id)?.gasLitres;
        return (
          <group key={g.id}>
            <GasPlume clock={clock} analysis={analysis} origin={new THREE.Vector3(0, flameY + 0.06, 0)} color={g.sub?.color.g ?? "#eef3f7"} count={Math.round(30 * q.particles) + 6} spread={0.03} />
            <FollowTag accent text={`${prettyFormula(g.formula.text)} gazi${L ? ` · ${fmtSig(L, 2)} L` : ""}`} clock={clock} at={() => [0.06 + i * 0.01, flameY + 0.18 + i * 0.03, 0]} visible={(t) => t > r0 + (r1 - r0) * 0.15} />
          </group>
        );
      })}
      {others.map((p, i) => (
        <FollowTag key={p.id} text={`${prettyFormula(p.formula.text)}${p.formula.text === "H2O" ? " (bug‘ → tomchilar)" : " (qoldiq)"}`} clock={clock} at={() => [-0.07, flameY + 0.12 - i * 0.03, 0.02]} visible={(t) => t > r0 + (r1 - r0) * 0.5} />
      ))}
    </>
  );
}
