"use client";

/*
 * Physics-engine experiments. Unlike the other physics scenes (which replay an analytic model),
 * these are simulated by Rapier (Dimforge's rigid-body engine, compiled to WebAssembly), loaded only
 * when one of these experiments is opened — `@react-three/rapier` and its ~2 MB WASM never touch the
 * first page load.
 *
 * Determinism and the lab clock: the world is `paused` and stepped by hand to exactly the clock's
 * time (fixed 1/120 s steps), so pause, slow motion and the time slider all work. Scrubbing
 * backwards rebuilds the world and fast-forwards from t = 0.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { BallCollider, CoefficientCombineRule, CuboidCollider, CylinderCollider, Physics, RigidBody, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { RollerId } from "@/lib/lab/phys/models";
import type { LabClock } from "../lab-runtime";
import type { PhysSceneProps } from "./phys-scenes";

const STEP = 1 / 120;
const f2 = (x: number) => x.toFixed(2).replace(".", ",");

export default function RapierScene(props: PhysSceneProps) {
  const [generation, setGeneration] = useState(0);
  const rebuild = useCallback(() => setGeneration((n) => n + 1), []);
  const g = (props.params.g as number | undefined) ?? 9.81;
  // a new world whenever the parameters change or the clock is scrubbed backwards
  const key = `${props.scene}:${JSON.stringify(props.params)}:${generation}`;
  return (
    <Physics key={key} paused timeStep={STEP} interpolate={false} gravity={[0, -g, 0]} numSolverIterations={8}>
      <ClockStepper clock={props.clock} onRewind={rebuild} />
      {props.scene === "rolling" ? <RollingRace {...props} /> : <Bounce {...props} />}
    </Physics>
  );
}

/** Advances the paused world to the lab clock's time. */
function ClockStepper({ clock, onRewind }: { clock: LabClock; onRewind: () => void }) {
  const { step } = useRapier();
  const sim = useRef(0);
  useFrame(() => {
    const target = clock.t;
    if (target < sim.current - 1e-6) {
      onRewind();
      return;
    }
    // step() clamps each call to 0.5 s; a long jump (time slider) is fed in chunks
    let left = target - sim.current;
    for (let i = 0; left > 1e-9 && i < 40; i++) {
      const d = Math.min(0.5, left);
      step(d);
      left -= d;
    }
    sim.current = target - left;
  });
  return null;
}

/* ------------------------------------------------------------------ floating labels */

/** A DOM label that follows a rigid body (not its rotation) and shows live engine values. */
function BodyLabel({ body, title, color, lift = 0.09, value }: { body: React.RefObject<RapierRigidBody | null>; title: string; color: string; lift?: number; value: (b: RapierRigidBody) => string }) {
  const group = useRef<THREE.Group>(null);
  const text = useRef<HTMLSpanElement>(null);
  const last = useRef("");
  useFrame(() => {
    const b = body.current;
    if (!b || !group.current) return;
    const p = b.translation();
    group.current.position.set(p.x, p.y + lift, p.z);
    const s = value(b);
    if (s !== last.current && text.current) {
      last.current = s;
      text.current.textContent = s;
    }
  });
  return (
    <group ref={group}>
      <Html center zIndexRange={[4, 0]} style={{ pointerEvents: "none" }}>
        <div className="whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white shadow" style={{ background: color }}>
          {title}
          <span ref={text} className="ml-1 font-mono font-normal opacity-90" />
        </div>
      </Html>
    </group>
  );
}

/* ------------------------------------------------------------------ rolling race */

interface Roller {
  id: RollerId;
  label: string;
  short: string;
  color: string;
  acc: number;
  t: number;
  rolls: boolean;
}

const R = 0.045; // body radius, m
const LANES = [-0.24, -0.08, 0.08, 0.24];

function RollingRace({ result }: PhysSceneProps) {
  const v = result.viz as { angle: number; mu: number; L: number; rollers: Roller[] };
  const a = (v.angle * Math.PI) / 180;
  const slopeLen = v.L + 0.25;
  // incline: top end at x = -slopeLen/2·cos α, bottom end resting on the table
  const centre = new THREE.Vector3(0, (slopeLen / 2) * Math.sin(a) + 0.01, 0);
  const down = new THREE.Vector3(Math.cos(a), -Math.sin(a), 0); // along the slope
  const normal = new THREE.Vector3(Math.sin(a), Math.cos(a), 0);
  const startAt = (lane: number, lift: number) => centre.clone().addScaledVector(down, -slopeLen / 2 + 0.1).addScaledVector(normal, 0.01 + lift).setZ(lane);
  const finish = centre.clone().addScaledVector(down, -slopeLen / 2 + 0.1 + v.L);
  const refs = useMemo(() => v.rollers.map(() => ({ current: null as RapierRigidBody | null })), [v.rollers]);
  const rot = new THREE.Euler(0, 0, -a);
  return (
    <group>
      {/* table top as a collider (the visible table is drawn by phys-scenes) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1.2, 0.02, 0.6]} position={[0, -0.02, 0]} friction={v.mu} frictionCombineRule={CoefficientCombineRule.Min} />
      </RigidBody>
      {/* incline board */}
      <RigidBody type="fixed" colliders={false} position={centre.toArray()} rotation={[rot.x, rot.y, rot.z]}>
        <CuboidCollider args={[slopeLen / 2, 0.01, 0.34]} friction={v.mu} frictionCombineRule={CoefficientCombineRule.Min} />
        <mesh castShadow receiveShadow>
          <boxGeometry args={[slopeLen, 0.02, 0.68]} />
          <meshPhysicalMaterial color="#c8a57a" roughness={0.55} clearcoat={0.3} clearcoatRoughness={0.5} />
        </mesh>
        {LANES.slice(0, 3).map((z, i) => (
          <mesh key={z} position={[0, 0.0105, (z + LANES[i + 1]) / 2]}>
            <boxGeometry args={[slopeLen, 0.001, 0.004]} />
            <meshStandardMaterial color="#7c5b36" />
          </mesh>
        ))}
      </RigidBody>
      {/* finish line */}
      <mesh position={[finish.x, finish.y + 0.012, 0]} rotation={[0, 0, -a]}>
        <boxGeometry args={[0.012, 0.002, 0.68]} />
        <meshStandardMaterial color="#111827" emissive="#111827" />
      </mesh>
      <Html position={[finish.x, finish.y + 0.05, -0.4]} center zIndexRange={[4, 0]} style={{ pointerEvents: "none" }}>
        <div className="whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">🏁 {f2(v.L)} m</div>
      </Html>
      {/* support block under the top end */}
      <mesh castShadow receiveShadow position={[-(slopeLen / 2) * Math.cos(a) + 0.04, (slopeLen * Math.sin(a)) / 2, 0]}>
        <boxGeometry args={[0.08, Math.max(0.01, slopeLen * Math.sin(a)), 0.5]} />
        <meshStandardMaterial color="#475569" roughness={0.7} />
      </mesh>

      {v.rollers.map((r, i) => (
        <RollerBody key={r.id} r={r} lane={LANES[i]} start={startAt(LANES[i], r.id === "box" ? R * 0.8 : R)} rot={rot} mu={v.mu} bodyRef={refs[i]} />
      ))}
      {v.rollers.map((r, i) => (
        <BodyLabel
          key={r.id}
          body={refs[i]}
          title={r.short}
          color={r.color}
          lift={0.1 + (i % 2) * 0.05}
          value={(b) => {
            const vel = b.linvel();
            return `${f2(Math.hypot(vel.x, vel.y, vel.z))} m/s`;
          }}
        />
      ))}
    </group>
  );
}

function RollerBody({ r, lane, start, rot, mu, bodyRef }: { r: Roller; lane: number; start: THREE.Vector3; rot: THREE.Euler; mu: number; bodyRef: { current: RapierRigidBody | null } }) {
  const friction = { friction: mu, frictionCombineRule: CoefficientCombineRule.Min };
  const m = 1;
  // rapier's cylinder axis is local Y; turned to Z so it rolls down the slope
  const axisToZ: [number, number, number] = [Math.PI / 2, 0, 0];
  const half = R * 0.9;
  void lane;
  return (
    <RigidBody ref={(b) => void (bodyRef.current = b)} colliders={false} position={start.toArray()} rotation={[rot.x, rot.y, rot.z]} canSleep={false} ccd>
      {r.id === "sphere" && (
        <>
          <BallCollider args={[R]} mass={m} {...friction} />
          <TwoTone kind="sphere" color={r.color} />
        </>
      )}
      {(r.id === "cylinder" || r.id === "ring") && (
        <>
          <CylinderCollider
            args={[half, R]}
            rotation={axisToZ}
            {...friction}
            massProperties={{
              mass: m,
              centerOfMass: { x: 0, y: 0, z: 0 },
              // about its own axis (local Y): ½mr² solid, mr² thin-walled; across: ¼mr² + (1/12)m(2h)² (+ ring: ½mr²)
              principalAngularInertia: r.id === "ring" ? { x: 0.5 * m * R * R + (m * (2 * half) ** 2) / 12, y: m * R * R, z: 0.5 * m * R * R + (m * (2 * half) ** 2) / 12 } : { x: 0.25 * m * R * R + (m * (2 * half) ** 2) / 12, y: 0.5 * m * R * R, z: 0.25 * m * R * R + (m * (2 * half) ** 2) / 12 },
              angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 },
            }}
          />
          <group rotation={axisToZ}>
            <TwoTone kind={r.id === "ring" ? "ring" : "cylinder"} color={r.color} half={half} />
          </group>
        </>
      )}
      {r.id === "box" && (
        <>
          <CuboidCollider args={[R * 0.8, R * 0.8, R * 0.8]} mass={m} {...friction} />
          <mesh castShadow>
            <boxGeometry args={[R * 1.6, R * 1.6, R * 1.6]} />
            <meshPhysicalMaterial color={r.color} roughness={0.45} clearcoat={0.5} />
          </mesh>
        </>
      )}
    </RigidBody>
  );
}

/** Half-and-half colouring so rotation is visible. */
function TwoTone({ kind, color, half = R }: { kind: "sphere" | "cylinder" | "ring"; color: string; half?: number }) {
  const mat = (c: string) => <meshPhysicalMaterial color={c} roughness={0.35} clearcoat={0.6} clearcoatRoughness={0.25} side={kind === "ring" ? THREE.DoubleSide : THREE.FrontSide} />;
  if (kind === "sphere")
    return (
      <>
        <mesh castShadow>
          <sphereGeometry args={[R, 32, 16, 0, Math.PI]} />
          {mat(color)}
        </mesh>
        <mesh castShadow>
          <sphereGeometry args={[R, 32, 16, Math.PI, Math.PI]} />
          {mat("#f8fafc")}
        </mesh>
      </>
    );
  const open = kind === "ring";
  return (
    <>
      <mesh castShadow>
        <cylinderGeometry args={[R, R, half * 2, 32, 1, open, 0, Math.PI]} />
        {mat(color)}
      </mesh>
      <mesh castShadow>
        <cylinderGeometry args={[R, R, half * 2, 32, 1, open, Math.PI, Math.PI]} />
        {mat("#f8fafc")}
      </mesh>
      {open && (
        <mesh>
          <cylinderGeometry args={[R * 0.9, R * 0.9, half * 2, 32, 1, true]} />
          <meshStandardMaterial color="#1f2937" side={THREE.BackSide} />
        </mesh>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ bouncing balls */

const BALL_R = 0.05;
const BALL_X = [-0.3, 0, 0.3];

function Bounce({ result }: PhysSceneProps) {
  const v = result.viz as { h0: number; balls: { label: string; e: number; color: string }[] };
  const refs = useMemo(() => v.balls.map(() => ({ current: null as RapierRigidBody | null })), [v.balls]);
  // the highest point reached since the last impact, measured from the engine (bottom of the ball)
  const peaks = useRef(v.balls.map(() => ({ rising: false, top: 0, last: v.h0 })));
  useEffect(() => {
    peaks.current = v.balls.map(() => ({ rising: false, top: 0, last: v.h0 }));
  }, [v.balls, v.h0]);
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1.2, 0.02, 0.6]} position={[0, -0.02, 0]} restitution={0} restitutionCombineRule={CoefficientCombineRule.Max} />
      </RigidBody>
      {/* height ruler */}
      <group position={[-0.55, 0, -0.12]}>
        <mesh position={[0, v.h0 / 2 + 0.05, 0]} castShadow>
          <boxGeometry args={[0.03, v.h0 + 0.1, 0.01]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        {Array.from({ length: Math.floor((v.h0 + 0.05) / 0.1) + 1 }, (_, i) => (
          <mesh key={i} position={[0.012, i * 0.1, 0.006]}>
            <boxGeometry args={[i % 5 === 0 ? 0.03 : 0.015, 0.003, 0.002]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
        ))}
        <Html position={[0, v.h0 + 0.12, 0]} center zIndexRange={[4, 0]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">h₀ = {f2(v.h0)} m</div>
        </Html>
      </group>
      {/* drop bar */}
      <mesh position={[0, v.h0 + 2 * BALL_R + 0.02, -0.02]} castShadow>
        <boxGeometry args={[0.9, 0.012, 0.012]} />
        <meshStandardMaterial color="#9aa1aa" metalness={0.85} roughness={0.3} />
      </mesh>
      {v.balls.map((b, i) => (
        <RigidBody key={b.label} ref={(r) => void (refs[i].current = r)} colliders={false} position={[BALL_X[i], v.h0 + BALL_R, 0]} canSleep={false} ccd linearDamping={0} angularDamping={0}>
          <BallCollider args={[BALL_R]} restitution={b.e} restitutionCombineRule={CoefficientCombineRule.Max} friction={0.4} />
          <mesh castShadow>
            <sphereGeometry args={[BALL_R, 32, 16]} />
            <meshPhysicalMaterial color={b.color} roughness={i === 2 ? 0.7 : 0.3} clearcoat={i === 0 ? 0.8 : 0.2} sheen={i === 1 ? 1 : 0} sheenColor="#e9f5c9" />
          </mesh>
        </RigidBody>
      ))}
      {v.balls.map((b, i) => (
        <BodyLabel
          key={b.label}
          body={refs[i]}
          title={`${b.label} e=${f2(b.e)}`}
          color={b.color}
          lift={0.12}
          value={(body) => {
            const y = body.translation().y - BALL_R;
            const vy = body.linvel().y;
            const pk = peaks.current[i];
            if (vy > 0.02) {
              pk.rising = true;
              pk.top = Math.max(pk.top, y);
            } else if (pk.rising && vy <= 0) {
              pk.rising = false;
              pk.last = Math.max(pk.top, y);
              pk.top = 0;
            }
            return `h=${f2(Math.max(0, y))} · max ${f2(pk.last)} m`;
          }}
        />
      ))}
    </group>
  );
}
