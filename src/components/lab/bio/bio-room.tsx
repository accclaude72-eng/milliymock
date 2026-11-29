"use client";

/*
 * ATLAS BIO room — a life-sciences teaching/research lab, deliberately different from the
 * chemistry room: ivory walls, sage-green floor and cabinets, teal accents, specimen shelves.
 * Layout (metres, worktop = y 0, floor = y −0.9, ceiling = y 1.9, back wall z = −0.47):
 *   left    — Class II biosafety cabinet; along the left wall: CO₂ incubator, −80 °C freezer, lab coats
 *   centre  — main bench (microscopy, samples), specimen shelves and a digital-microscope monitor
 *   right   — molecular-biology counter (PCR, gel electrophoresis, micropipettes, microcentrifuge,
 *             vortex, water bath); right wall: sink + eyewash, autoclave, plant growth shelf
 *   front   — anatomy corner (skeleton, brain model) and a B-DNA double-helix sculpture
 */

import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { Selectable } from "../apparatus";
import { Housing, SinkUnit } from "../equipment";
import { drawVinylSage, Label, Sign, useCanvasTexture } from "../room-kit";
import {
  Autoclave,
  BiohazardBin,
  BiosafetyCabinet,
  BrainModel,
  CoatsAndGloves,
  DigitalMicroscope,
  DnaModel,
  GelElectrophoresis,
  GrowShelf,
  Incubator,
  Microcentrifuge,
  MicropipetteStation,
  PcrCycler,
  Skeleton,
  SpecimenShelf,
  UltraFreezer,
  Vortex,
  WaterBath,
} from "./bio-equipment";
import { BIO_APPARATUS_BY_ID } from "./bio-bench-data";

export const BIO_FLOOR_Y = -0.9;
const CEIL_Y = 1.9;
export const BIO_BACK_Z = -0.47;
const ROOM_W = 5.4;
const ROOM_D = 5.5;
const LEFT_X = -ROOM_W / 2;
const RIGHT_X = ROOM_W / 2;
const SAGE_DOOR = "#a9bfae";
const SAGE_BODY = "#8fa896";

/** Selectable wired to the biology catalogue (name, framing radius, fixed flag). */
function Item({ id, position, rotation, labelY = 0.25, ring, children }: { id: string; position: [number, number, number]; rotation?: [number, number, number]; labelY?: number; ring?: number; children: React.ReactNode }) {
  const info = BIO_APPARATUS_BY_ID[id];
  return (
    <Selectable id={id} label={info?.uz ?? id} position={position} rotation={rotation} labelY={labelY} ring={ring} focusR={info?.focus} fixed>
      {children}
    </Selectable>
  );
}

export default function BioRoom() {
  return (
    <group>
      <Shell />
      <Ceiling />
      <MainBench />

      {/* back wall above the bench: specimen shelves + digital microscope monitor */}
      <group position={[-0.45, 0.62, BIO_BACK_Z]}>
        <SpecimenShelf w={0.8} />
      </group>
      <Item id="digiscope" position={[0.5, 0.62, BIO_BACK_Z + 0.12]} labelY={0.45}>
        {/* wall bracket shelf */}
        <mesh position={[0, -0.01, -0.0]}>
          <boxGeometry args={[0.7, 0.02, 0.24]} />
          <meshStandardMaterial color="#d8d2c2" roughness={0.6} />
        </mesh>
        <DigitalMicroscope />
      </Item>
      <Sign kind="prohibition" icon="food" title="Ovqatlanish va ichish taqiqlanadi" w={0.3} h={0.12} position={[0.0, 1.45, BIO_BACK_Z + 0.005]} />

      {/* biosafety cabinet (left of the bench) */}
      <Item id="biosafety" position={[-1.55, 0, BIO_BACK_Z + 0.375]} labelY={1.75} ring={0.5}>
        <BiosafetyCabinet>
          <group position={[-0.25, 0.006, -0.05]}>
            <MicropipetteStation />
          </group>
          <group position={[0.2, 0.006, -0.08]}>
            {[0, 1, 2, 3].map((h) => (
              <mesh key={h} position={[0, 0.007 + h * 0.014, 0]}>
                <cylinderGeometry args={[0.045, 0.045, 0.013, 24]} />
                <meshPhysicalMaterial color="#efe3c2" transparent opacity={0.8} roughness={0.2} />
              </mesh>
            ))}
          </group>
          {/* 70 % ethanol spray bottle */}
          <group position={[0.4, 0.006, 0.05]}>
            <mesh position={[0, 0.08, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.16, 18]} />
              <meshPhysicalMaterial color="#f4f8fb" transparent opacity={0.75} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <boxGeometry args={[0.03, 0.04, 0.05]} />
              <meshStandardMaterial color="#14b8a6" roughness={0.4} />
            </mesh>
            <Label lines={["Etanol 70 %"]} w={0.045} h={0.025} bg="#ffffff" position={[0, 0.08, 0.0305]} />
          </group>
        </BiosafetyCabinet>
      </Item>

      {/* left wall: incubator, −80 °C freezer, coats */}
      <Item id="incubator" position={[LEFT_X + 0.4, BIO_FLOOR_Y, 0.66]} rotation={[0, Math.PI / 2, 0]} labelY={1.7} ring={0.4}>
        <Incubator />
      </Item>
      <Item id="freezer" position={[LEFT_X + 0.45, BIO_FLOOR_Y, 1.5]} rotation={[0, Math.PI / 2, 0]} labelY={2.05} ring={0.5}>
        <UltraFreezer />
      </Item>
      <Item id="coats" position={[LEFT_X + 0.01, BIO_FLOOR_Y, 2.55]} rotation={[0, Math.PI / 2, 0]} labelY={1.85} ring={0.3}>
        <CoatsAndGloves />
      </Item>
      <Sign kind="mandatory" icon="coat" title="Xalat majburiy" w={0.24} h={0.1} position={[LEFT_X + 0.005, 1.25, 2.3]} rotation={[0, Math.PI / 2, 0]} />
      <Sign kind="mandatory" icon="gloves" title="Qo‘lqop majburiy" w={0.24} h={0.1} position={[LEFT_X + 0.005, 1.25, 2.8]} rotation={[0, Math.PI / 2, 0]} />
      <Window />

      {/* right: molecular-biology counter along the back wall */}
      <MolecularCounter />

      {/* right wall: sink + eyewash, autoclave, grow shelf */}
      <Item id="eyewash" position={[RIGHT_X - 0.39, 0, 0.95]} rotation={[0, -Math.PI / 2, 0]} labelY={0.6} ring={0.35}>
        <SinkUnit />
      </Item>
      <Sign kind="safe" icon="eye" title="Ko‘z yuvish" sub="15 daqiqa yuving" w={0.26} h={0.12} position={[RIGHT_X - 0.005, 0.72, 0.95]} rotation={[0, -Math.PI / 2, 0]} />
      <Item id="autoclave" position={[RIGHT_X - 0.35, BIO_FLOOR_Y, 1.85]} rotation={[0, -Math.PI / 2, 0]} labelY={1.05} ring={0.35}>
        <Autoclave />
      </Item>
      <Item id="growshelf" position={[RIGHT_X - 0.25, BIO_FLOOR_Y, 2.95]} rotation={[0, -Math.PI / 2, 0]} labelY={1.75} ring={0.5}>
        <GrowShelf />
      </Item>

      {/* front: anatomy corner and DNA sculpture */}
      <Item id="skeleton" position={[-1.55, BIO_FLOOR_Y, 2.3]} rotation={[0, 0.55, 0]} labelY={1.85} ring={0.3}>
        <Skeleton />
      </Item>
      <Item id="brainmodel" position={[-0.95, BIO_FLOOR_Y, 2.55]} rotation={[0, 0.3, 0]} labelY={1.2} ring={0.18}>
        <BrainModel />
      </Item>
      <Item id="dnamodel" position={[1.35, BIO_FLOOR_Y, 2.55]} rotation={[0, -0.4, 0]} labelY={1.4} ring={0.27}>
        <DnaModel />
      </Item>
      <Item id="biohazard" position={[-0.98, BIO_FLOOR_Y, 0.55]} labelY={0.65} ring={0.18}>
        <BiohazardBin />
      </Item>
    </group>
  );
}

function Shell() {
  const vinyl = useCanvasTexture("vinyl-sage", 256, 256, drawVinylSage, [ROOM_W / 0.6, ROOM_D / 0.6]);
  const wallH = CEIL_Y - BIO_FLOOR_Y;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, BIO_FLOOR_Y, BIO_BACK_Z + ROOM_D / 2]} receiveShadow>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
        <meshPhysicalMaterial map={vinyl} color="#ffffff" roughness={0.55} clearcoat={0.2} clearcoatRoughness={0.5} />
      </mesh>
      <mesh position={[0, BIO_FLOOR_Y + wallH / 2, BIO_BACK_Z]} receiveShadow>
        <planeGeometry args={[ROOM_W, wallH]} />
        <meshStandardMaterial color="#efebe0" roughness={0.92} />
      </mesh>
      <mesh position={[LEFT_X, BIO_FLOOR_Y + wallH / 2, BIO_BACK_Z + ROOM_D / 2]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM_D, wallH]} />
        <meshStandardMaterial color="#e7e3d7" roughness={0.92} />
      </mesh>
      <mesh position={[RIGHT_X, BIO_FLOOR_Y + wallH / 2, BIO_BACK_Z + ROOM_D / 2]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM_D, wallH]} />
        <meshStandardMaterial color="#e7e3d7" roughness={0.92} />
      </mesh>
      {/* sage wainscot band and teal accent line (distinct from the chemistry room) */}
      {(
        [
          [0, BIO_BACK_Z + 0.004, 0, ROOM_W],
          [LEFT_X + 0.004, BIO_BACK_Z + ROOM_D / 2, Math.PI / 2, ROOM_D],
          [RIGHT_X - 0.004, BIO_BACK_Z + ROOM_D / 2, -Math.PI / 2, ROOM_D],
        ] as const
      ).map(([x, z, ry, w], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, ry, 0]}>
          <mesh position={[0, BIO_FLOOR_Y + 0.06, 0]}>
            <planeGeometry args={[w, 0.12]} />
            <meshStandardMaterial color="#5f7a67" roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.55, 0.001]}>
            <planeGeometry args={[w, 0.035]} />
            <meshStandardMaterial color="#14b8a6" roughness={0.5} />
          </mesh>
        </group>
      ))}
      {/* light, matt splash-back behind the bench */}
      <mesh position={[0, 0.3, BIO_BACK_Z + 0.002]}>
        <planeGeometry args={[1.8, 0.6]} />
        <meshStandardMaterial color="#f7f5ee" roughness={0.35} />
      </mesh>
    </group>
  );
}

function Ceiling() {
  const panels: [number, number][] = [];
  for (const x of [-1.6, 0, 1.6]) for (const z of [0.2, 1.8, 3.4]) panels.push([x, z]);
  return (
    <group>
      <mesh position={[0, CEIL_Y, BIO_BACK_Z + ROOM_D / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
        <meshStandardMaterial color="#f5f4ef" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {panels.map(([x, z]) => (
        <group key={`${x}:${z}`} position={[x, CEIL_Y - 0.012, z]}>
          {/* round, warmer luminaires: softer than the chemistry lab's square panels */}
          <mesh>
            <cylinderGeometry args={[0.32, 0.32, 0.024, 40]} />
            <meshStandardMaterial color="#e4e1d8" metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.0125, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.29, 40]} />
            <meshBasicMaterial color={[1.7, 1.66, 1.55]} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Window() {
  return (
    <group position={[LEFT_X + 0.004, 0.8, 3.7]} rotation={[0, Math.PI / 2, 0]}>
      <mesh>
        <planeGeometry args={[1.2, 1.05]} />
        <meshBasicMaterial color={[1.22, 1.28, 1.2]} toneMapped={false} />
      </mesh>
      {[-0.6, 0, 0.6].map((x) => (
        <mesh key={x} position={[x, 0, 0.01]}>
          <boxGeometry args={[0.04, 1.09, 0.03]} />
          <meshStandardMaterial color="#f3f1ea" roughness={0.5} />
        </mesh>
      ))}
      {[-0.52, 0.52].map((y) => (
        <mesh key={y} position={[0, y, 0.01]}>
          <boxGeometry args={[1.24, 0.04, 0.03]} />
          <meshStandardMaterial color="#f3f1ea" roughness={0.5} />
        </mesh>
      ))}
      {/* plants on the window sill */}
      {[-0.35, 0, 0.35].map((x) => (
        <group key={x} position={[x, -0.52, 0.09]}>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.05, 0.04, 0.1, 16]} />
            <meshStandardMaterial color="#b0704a" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.17, 0]} scale={[1, 1.2, 1]}>
            <icosahedronGeometry args={[0.08, 1]} />
            <meshStandardMaterial color="#4f8a3a" roughness={0.7} flatShading />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.545, 0.07]}>
        <boxGeometry args={[1.3, 0.025, 0.16]} />
        <meshStandardMaterial color="#e5e2d8" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Main bench: light phenolic-resin top on sage cabinets. */
function MainBench() {
  return (
    <group>
      <RoundedBox args={[1.8, 0.03, 0.82]} radius={0.006} smoothness={4} position={[0, -0.015, -0.06]} receiveShadow>
        <meshPhysicalMaterial color="#e9e8e2" roughness={0.42} clearcoat={0.3} clearcoatRoughness={0.4} />
      </RoundedBox>
      <mesh position={[0, -0.46, -0.08]} receiveShadow>
        <boxGeometry args={[1.74, 0.82, 0.72]} />
        <Housing color={SAGE_BODY} rough={0.75} />
      </mesh>
      {[-0.58, 0, 0.58].map((x) => (
        <group key={x}>
          <RoundedBox args={[0.56, 0.74, 0.018]} radius={0.004} smoothness={3} position={[x, -0.43, 0.285]}>
            <Housing color={SAGE_DOOR} rough={0.5} />
          </RoundedBox>
          <mesh position={[x, -0.1, 0.3]}>
            <boxGeometry args={[0.18, 0.014, 0.012]} />
            <meshStandardMaterial color="#d9dcdf" metalness={0.9} roughness={0.25} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.865, 0.24]}>
        <boxGeometry args={[1.74, 0.07, 0.02]} />
        <meshStandardMaterial color="#3d4a41" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Molecular-biology counter against the back wall, right of the main bench. */
function MolecularCounter() {
  const x0 = 0.95;
  const len = 1.7;
  const cx = x0 + len / 2;
  const z = BIO_BACK_Z + 0.35;
  return (
    <group>
      <RoundedBox args={[len, 0.03, 0.7]} radius={0.006} smoothness={4} position={[cx, -0.015, z]} receiveShadow>
        <meshPhysicalMaterial color="#e9e8e2" roughness={0.42} clearcoat={0.3} />
      </RoundedBox>
      <mesh position={[cx, -0.46, z - 0.02]} receiveShadow>
        <boxGeometry args={[len - 0.04, 0.82, 0.64]} />
        <Housing color={SAGE_BODY} rough={0.75} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <RoundedBox key={i} args={[len / 3 - 0.02, 0.74, 0.018]} radius={0.004} position={[x0 + len / 6 + (i * len) / 3, -0.43, z + 0.31]}>
          <Housing color={SAGE_DOOR} rough={0.5} />
        </RoundedBox>
      ))}
      <mesh position={[cx, 0.3, BIO_BACK_Z + 0.002]}>
        <planeGeometry args={[len, 0.6]} />
        <meshStandardMaterial color="#f7f5ee" roughness={0.35} />
      </mesh>
      <Item id="pcr" position={[1.12, 0, z - 0.05]} labelY={0.32}>
        <PcrCycler />
      </Item>
      <Item id="gel" position={[1.5, 0, z - 0.02]} labelY={0.25}>
        <GelElectrophoresis />
      </Item>
      <Item id="micropipette" position={[1.97, 0, z - 0.1]} labelY={0.32}>
        <MicropipetteStation />
      </Item>
      <Item id="microfuge" position={[2.1, 0, z + 0.17]} labelY={0.22}>
        <Microcentrifuge />
      </Item>
      <Item id="vortex" position={[2.4, 0, z + 0.19]} labelY={0.17}>
        <Vortex />
      </Item>
      <Item id="waterbath" position={[2.45, 0, z - 0.12]} labelY={0.3}>
        <WaterBath />
      </Item>
      <Sign kind="warning" icon="biohazard" title="Biologik xavf" sub="BSL-2 hudud" w={0.26} h={0.11} position={[1.8, 0.85, BIO_BACK_Z + 0.005]} />
    </group>
  );
}
