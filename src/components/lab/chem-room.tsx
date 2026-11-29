"use client";

/*
 * ATLAS CHEM room — a teaching/research chemistry lab built around the main bench.
 * Layout (metres, worktop = y 0, floor = y −0.9, ceiling = y 1.85, back wall z = −0.52):
 *   left   — bench-mounted fume hood with a reflux set-up, separatory funnel and filtration
 *   centre — main epoxy bench (experiments), service turrets, wall cabinet with glassware
 *   right  — sink with eyewash, safety shower, instrument counter along the right wall
 *            (analytical balance, conductivity meter, UV-Vis, centrifuge, pH meter)
 *   walls  — CO₂ extinguisher, first-aid kit, ISO 7010 safety signs, window
 * Every fixture is selectable: discovery mode flies the camera to it and shows its catalogue card.
 */

import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { Selectable } from "./apparatus";
import {
  AnalyticalBalance,
  Centrifuge,
  ConductivityMeter,
  FireExtinguisher,
  FirstAidBox,
  FumeHood,
  Funnel,
  Housing,
  PetriDish,
  PhMeter,
  RefluxSetup,
  RingStand,
  SafetyShower,
  SeparatoryFunnel,
  ServiceTurret,
  SinkUnit,
  Spatula,
  Spectrophotometer,
  Tray,
  WallCabinet,
  WashBottle,
  WasteCan,
  WatchGlass,
} from "./equipment";
import { BEAKER_250, GlassVessel, LiquidVolume } from "./glass";
import type { QualityPreset } from "./lab-runtime";
import { drawVinyl, drawWallTiles, Sign, useCanvasTexture } from "./room-kit";

const FLOOR_Y = -0.9;
const CEIL_Y = 1.85;
const BACK_Z = -0.52;
const ROOM_W = 5.4;
const ROOM_D = 5.5;
const LEFT_X = -ROOM_W / 2;
const RIGHT_X = ROOM_W / 2;

export default function ChemRoom({ q }: { q: QualityPreset }) {
  return (
    <group>
      <Shell />
      <MainBench />
      <Ceiling />

      {/* wall cabinet with glassware above the main bench */}
      <Selectable id="wallcab" fixed position={[0, 1.0, BACK_Z + 0.16]} labelY={0.75}>
        <WallCabinet w={1.6} h={0.62} d={0.32} />
      </Selectable>

      {/* service turrets on the back edge of the main bench */}
      {[-0.32, 0.46].map((x, i) => (
        <Selectable key={x} id={`turret:${i}`} fixed position={[x, 0, -0.44]} labelY={0.2}>
          <ServiceTurret />
        </Selectable>
      ))}

      {/* fume hood (left) with its own experiments */}
      <Selectable id="hood" fixed position={[-1.5, 0, BACK_Z + 0.4]} labelY={1.7} ring={0.5}>
        <FumeHood>
          <Selectable id="rbflask" fixed label="Reflyuks: tubi yumaloq kolba, Libix sovutgichi, isitish qobig‘i" position={[0.05, 0, -0.1]} labelY={0.62}>
            <RefluxSetup q={q} />
          </Selectable>
          <Selectable id="sepfunnel" fixed position={[-0.33, 0, -0.08]} labelY={0.5}>
            <RingStand ringY={0.24} ringR={0.04}>
              <group position={[0, 0.03, 0]}>
                <SeparatoryFunnel q={q} />
              </group>
            </RingStand>
          </Selectable>
          <Selectable id="funnel" fixed position={[0.4, 0, -0.14]} labelY={0.42}>
            <RingStand ringY={0.2} ringR={0.034}>
              <group position={[0, 0.13, 0]}>
                <Funnel q={q} />
              </group>
              <group position={[0, 0, 0]}>
                <GlassVessel outer={BEAKER_250} t={0.0015} q={q} />
                <LiquidVolume outer={BEAKER_250} t={0.0015} level={0.025} color="#dff0fb" opacity={0.4} />
              </group>
            </RingStand>
          </Selectable>
          <Selectable id="washbottle" fixed position={[0.42, 0, 0.16]} labelY={0.32}>
            <WashBottle />
          </Selectable>
          <Sign kind="mandatory" icon="hood" title="Tortish shkafida ishlang" sub="Zaharli bug‘lar faqat shu yerda" w={0.3} h={0.11} position={[-0.32, 1.37, 0.402]} />
        </FumeHood>
      </Selectable>

      {/* sink with deck-mounted eyewash (right of the bench) */}
      <Selectable id="eyewash" fixed position={[1.35, 0, BACK_Z + 0.39]} labelY={0.6} ring={0.35}>
        <SinkUnit />
      </Selectable>
      <Sign kind="safe" icon="eye" title="Ko‘z yuvish" sub="15 daqiqa yuving" w={0.26} h={0.13} position={[1.35, 0.72, BACK_Z + 0.005]} />
      <Sign kind="mandatory" icon="goggles" title="Himoya ko‘zoynagi majburiy" w={0.3} h={0.13} position={[1.35, 1.2, BACK_Z + 0.005]} />

      {/* safety shower in the back-right corner */}
      <Selectable id="shower" fixed position={[2.28, FLOOR_Y, BACK_Z + 0.12]} labelY={2.45} ring={0.45}>
        <SafetyShower height={2.7} />
      </Selectable>
      <Sign kind="safe" icon="shower" title="Xavfsizlik dushi" w={0.26} h={0.13} position={[2.28, 1.0, BACK_Z + 0.005]} />

      {/* instrument counter along the right wall */}
      <InstrumentCounter q={q} />

      {/* wall-mounted extinguisher, first aid, window (left wall) */}
      <Selectable id="extinguisher" fixed position={[LEFT_X + 0.01, FLOOR_Y + 0.4, 0.95]} rotation={[0, Math.PI / 2, 0]} labelY={0.85} ring={0.15}>
        <FireExtinguisher />
      </Selectable>
      <Sign kind="fire" icon="fire" title="O‘t o‘chirgich" sub="CO₂ · B, C sinf" w={0.24} h={0.12} position={[LEFT_X + 0.005, 0.45, 0.95]} rotation={[0, Math.PI / 2, 0]} />
      <Selectable id="firstaid" fixed position={[LEFT_X + 0.01, 0.55, 1.55]} rotation={[0, Math.PI / 2, 0]} labelY={0.25} ring={0.15}>
        <FirstAidBox />
      </Selectable>
      <Sign kind="safe" icon="cross" title="Birinchi yordam" w={0.24} h={0.11} position={[LEFT_X + 0.005, 0.86, 1.55]} rotation={[0, Math.PI / 2, 0]} />
      <Window />

      {/* waste cans under the sink area, on the floor */}
      <Selectable id="waste:acid" fixed label="Kislotali chiqindilar idishi" position={[0.98, FLOOR_Y, 0.52]} labelY={0.42}>
        <WasteCan label="Kislotali / anorganik" />
      </Selectable>
      <Selectable id="waste:org" fixed label="Organik chiqindilar idishi" position={[1.28, FLOOR_Y, 0.52]} labelY={0.42}>
        <WasteCan label="Organik erituvchilar" color="#f0ead6" />
      </Selectable>
    </group>
  );
}

/* ---------- architecture ---------- */

function Shell() {
  const vinyl = useCanvasTexture("vinyl", 256, 256, drawVinyl, [ROOM_W / 0.6, ROOM_D / 0.6]);
  const tiles = useCanvasTexture("walltiles", 256, 256, drawWallTiles, [1.7 / 0.4, 1.0 / 0.4]);
  const tilesSink = useCanvasTexture("walltiles-sink", 256, 256, drawWallTiles, [0.9 / 0.4, 1.0 / 0.4]);
  const wallH = CEIL_Y - FLOOR_Y;
  return (
    <group>
      {/* floor: 600 mm vinyl tiles */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, BACK_Z + ROOM_D / 2]} receiveShadow>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
        <meshPhysicalMaterial map={vinyl} color="#ffffff" roughness={0.55} clearcoat={0.25} clearcoatRoughness={0.5} />
      </mesh>
      {/* walls (painted, light warm grey) */}
      <mesh position={[0, FLOOR_Y + wallH / 2, BACK_Z]} receiveShadow>
        <planeGeometry args={[ROOM_W, wallH]} />
        <meshStandardMaterial color="#e6e4df" roughness={0.92} />
      </mesh>
      <mesh position={[LEFT_X, FLOOR_Y + wallH / 2, BACK_Z + ROOM_D / 2]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM_D, wallH]} />
        <meshStandardMaterial color="#dcdad5" roughness={0.92} />
      </mesh>
      <mesh position={[RIGHT_X, FLOOR_Y + wallH / 2, BACK_Z + ROOM_D / 2]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM_D, wallH]} />
        <meshStandardMaterial color="#dcdad5" roughness={0.92} />
      </mesh>
      {/* tiled splash-backs behind the bench and the sink */}
      <mesh position={[0, 0.5, BACK_Z + 0.002]}>
        <planeGeometry args={[1.7, 1.0]} />
        <meshStandardMaterial map={tiles} roughness={0.25} />
      </mesh>
      <mesh position={[1.35, 0.5, BACK_Z + 0.002]}>
        <planeGeometry args={[0.9, 1.0]} />
        <meshStandardMaterial map={tilesSink} roughness={0.25} />
      </mesh>
      {/* skirting */}
      {(
        [
          [0, FLOOR_Y + 0.05, BACK_Z + 0.006, 0, ROOM_W],
          [LEFT_X + 0.006, FLOOR_Y + 0.05, BACK_Z + ROOM_D / 2, Math.PI / 2, ROOM_D],
          [RIGHT_X - 0.006, FLOOR_Y + 0.05, BACK_Z + ROOM_D / 2, -Math.PI / 2, ROOM_D],
        ] as const
      ).map(([x, y, z, ry, w], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, ry, 0]}>
          <planeGeometry args={[w, 0.1]} />
          <meshStandardMaterial color="#4b525b" roughness={0.6} />
        </mesh>
      ))}
      {/* cyan accent band at door-handle height (wayfinding stripe) */}
      <mesh position={[0, 1.62, BACK_Z + 0.003]}>
        <planeGeometry args={[ROOM_W, 0.04]} />
        <meshStandardMaterial color="#22b8cf" roughness={0.5} />
      </mesh>
    </group>
  );
}

function Ceiling() {
  const panels: [number, number][] = [];
  for (const x of [-1.6, 0, 1.6]) for (const z of [0.15, 1.65]) panels.push([x, z]);
  return (
    <group>
      <mesh position={[0, CEIL_Y, BACK_Z + ROOM_D / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
        <meshStandardMaterial color="#f4f5f6" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {panels.map(([x, z]) => (
        <group key={`${x}:${z}`} position={[x, CEIL_Y - 0.012, z]}>
          <mesh>
            <boxGeometry args={[0.64, 0.024, 0.64]} />
            <meshStandardMaterial color="#d9dde1" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.0125, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.58, 0.58]} />
            <meshBasicMaterial color={[1.7, 1.7, 1.66]} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Window() {
  return (
    <group position={[LEFT_X + 0.004, 0.75, 2.45]} rotation={[0, Math.PI / 2, 0]}>
      <mesh>
        <planeGeometry args={[1.1, 1.0]} />
        <meshBasicMaterial color={[1.25, 1.27, 1.3]} toneMapped={false} />
      </mesh>
      {/* frame and mullions */}
      {(
        [
          [0, 0.5, 1.14, 0.04],
          [0, -0.5, 1.14, 0.04],
          [0, 0, 1.1, 0.03],
        ] as const
      ).map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.01]}>
          <boxGeometry args={[w, h, 0.03]} />
          <meshStandardMaterial color="#f7f8f9" roughness={0.5} />
        </mesh>
      ))}
      {[-0.55, 0, 0.55].map((x) => (
        <mesh key={x} position={[x, 0, 0.01]}>
          <boxGeometry args={[0.04, 1.04, 0.03]} />
          <meshStandardMaterial color="#f7f8f9" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, -0.53, 0.06]}>
        <boxGeometry args={[1.2, 0.025, 0.12]} />
        <meshStandardMaterial color="#e3e6e9" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** The main experiment bench: epoxy worktop, cabinet carcass with doors and drawers, plinth. */
function MainBench() {
  return (
    <group>
      <RoundedBox args={[1.7, 0.03, 0.78]} radius={0.006} smoothness={4} position={[0, -0.015, -0.08]} receiveShadow>
        <meshPhysicalMaterial color="#1e2227" roughness={0.36} clearcoat={0.55} clearcoatRoughness={0.28} />
      </RoundedBox>
      {/* marine-edge drip groove highlight */}
      <mesh position={[0, -0.002, 0.307]}>
        <boxGeometry args={[1.66, 0.004, 0.004]} />
        <meshStandardMaterial color="#30353c" roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.46, -0.1]} receiveShadow>
        <boxGeometry args={[1.64, 0.82, 0.7]} />
        <Housing color="#c3ccd4" rough={0.75} />
      </mesh>
      {/* drawer bank (left), two doors (centre, right) */}
      {[-0.13, -0.3, -0.5].map((y, i) => (
        <group key={y}>
          <RoundedBox args={[0.53, i === 2 ? 0.32 : 0.15, 0.018]} radius={0.004} smoothness={3} position={[-0.55, i === 2 ? -0.62 : y, 0.253]}>
            <Housing color="#d9e1e8" rough={0.5} />
          </RoundedBox>
          <mesh position={[-0.55, (i === 2 ? -0.62 : y) + (i === 2 ? 0.12 : 0.04), 0.268]}>
            <boxGeometry args={[0.16, 0.012, 0.012]} />
            <meshStandardMaterial color="#a3a9b1" metalness={0.9} roughness={0.25} />
          </mesh>
        </group>
      ))}
      {[0, 0.55].map((x) => (
        <group key={x}>
          <RoundedBox args={[0.53, 0.74, 0.018]} radius={0.004} smoothness={3} position={[x, -0.43, 0.253]}>
            <Housing color="#d9e1e8" rough={0.5} />
          </RoundedBox>
          <mesh position={[x + (x ? -0.22 : 0.22), -0.16, 0.268]}>
            <boxGeometry args={[0.012, 0.14, 0.012]} />
            <meshStandardMaterial color="#a3a9b1" metalness={0.9} roughness={0.25} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.865, 0.21]}>
        <boxGeometry args={[1.64, 0.07, 0.02]} />
        <meshStandardMaterial color="#3a3f47" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Instrument counter along the right wall; instruments face the room (−x). */
function InstrumentCounter({ q }: { q: QualityPreset }) {
  const z0 = 0.35;
  const len = 2.2;
  const depth = 0.65;
  const cx = RIGHT_X - depth / 2;
  const face: [number, number, number] = [0, -Math.PI / 2, 0];
  const ix = RIGHT_X - 0.3; // instrument centre line
  return (
    <group>
      <RoundedBox args={[depth, 0.03, len]} radius={0.006} smoothness={4} position={[cx, -0.015, z0 + len / 2]} receiveShadow>
        <meshPhysicalMaterial color="#1e2227" roughness={0.36} clearcoat={0.55} clearcoatRoughness={0.28} />
      </RoundedBox>
      <mesh position={[cx + 0.02, -0.46, z0 + len / 2]} receiveShadow>
        <boxGeometry args={[depth - 0.06, 0.82, len - 0.02]} />
        <Housing color="#c3ccd4" rough={0.75} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <RoundedBox key={i} args={[0.018, 0.74, len / 4 - 0.02]} radius={0.004} position={[RIGHT_X - depth + 0.012, -0.43, z0 + len / 8 + (i * len) / 4]}>
          <Housing color="#d9e1e8" rough={0.5} />
        </RoundedBox>
      ))}
      <mesh position={[RIGHT_X - depth + 0.03, -0.865, z0 + len / 2]}>
        <boxGeometry args={[0.02, 0.07, len]} />
        <meshStandardMaterial color="#3a3f47" roughness={0.6} />
      </mesh>
      {/* tiled splash-back on the right wall */}
      <mesh position={[RIGHT_X - 0.002, 0.3, z0 + len / 2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[len, 0.6]} />
        <meshStandardMaterial color="#f6f7f9" roughness={0.3} />
      </mesh>

      <Selectable id="conductivity" fixed position={[ix, 0, 0.55]} rotation={face} labelY={0.25}>
        <ConductivityMeter />
      </Selectable>
      <Selectable id="balance" fixed position={[ix, 0, 0.82]} rotation={face} labelY={0.38}>
        <AnalyticalBalance />
      </Selectable>
      <Selectable id="spectro" fixed position={[ix, 0, 1.32]} rotation={face} labelY={0.25}>
        <Spectrophotometer />
      </Selectable>
      <Selectable id="centrifuge" fixed position={[ix, 0, 1.76]} rotation={face} labelY={0.32}>
        <Centrifuge />
      </Selectable>
      <Selectable id="phmeter" fixed position={[ix, 0, 2.06]} rotation={face} labelY={0.36}>
        <PhMeter />
      </Selectable>
      <Selectable id="tray" fixed position={[ix - 0.02, 0, 2.4]} rotation={face} labelY={0.18}>
        <Tray />
        <group position={[-0.07, 0.004, 0]}>
          <WatchGlass q={q} />
        </group>
        <group position={[0.06, 0.004, -0.03]}>
          <PetriDish q={q} crystals />
        </group>
        <group position={[0.03, 0.006, 0.07]}>
          <Spatula />
        </group>
      </Selectable>
    </group>
  );
}
