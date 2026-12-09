"use client";

/*
 * ATLAS PHYS room — an experimental physics lab around the experiment table.
 * Art direction: graphite and white surfaces, cobalt-blue accent, one orange signal colour,
 * linear LED luminaires (the chemistry room has square panels, the biology room round ones).
 * Layout (metres, table top = y 0, floor = y −0.9, ceiling = y 2.0, back wall z = −1.1):
 *   back wall — 1 cm / 10 cm measurement grid board behind the experiments, physical-constants
 *               board (CODATA 2018) and SI base-units board
 *   right     — instrument cart: oscilloscope, function generator, DC power supply, multimeter
 *   left      — optical bench with laser and lens mounts; Van de Graaff generator
 * All fixtures are selectable for discovery mode (see phys-scenes.tsx).
 */

import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { CONSTANTS, PHYS_EQUIPMENT_BY_ID, SI_UNITS } from "@/lib/lab/phys/equipment";
import { Selectable } from "../apparatus";
import { Housing, Rubber, Steel } from "../equipment";
import { Display, Label, Sign, useCanvasTexture } from "../room-kit";

export const PHYS_FLOOR_Y = -0.9;
const CEIL_Y = 2.0;
export const PHYS_BACK_Z = -1.1;
const HALF_W = 3.4;
const DEPTH = 5.6;
const COBALT = "#2453c9";
const ORANGE = "#f97316";
const GRAPHITE = "#2c3138";

function Item({ id, position, rotation, labelY = 0.3, ring = 0.2, focusUp, children }: { id: string; position: [number, number, number]; rotation?: [number, number, number]; labelY?: number; ring?: number; focusUp?: number; children: React.ReactNode }) {
  const info = PHYS_EQUIPMENT_BY_ID[id];
  return (
    <Selectable id={id} label={info?.uz ?? id} position={position} rotation={rotation} labelY={labelY} ring={ring} focusR={info?.focus} focusUp={focusUp} fixed>
      {children}
    </Selectable>
  );
}

export default function PhysRoom() {
  return (
    <group>
      <Shell />
      <Ceiling />
      <Item id="gridboard" position={[0, 0, PHYS_BACK_Z + 0.01]} labelY={1.72} ring={0.01}>
        <GridBoard w={3.2} h={1.6} />
      </Item>
      <Item id="constants" position={[-2.45, 0.35, PHYS_BACK_Z + 0.01]} labelY={1.05} ring={0.01}>
        <ConstantsBoard />
      </Item>
      <Item id="siunits" position={[2.45, 0.35, PHYS_BACK_Z + 0.01]} labelY={1.05} ring={0.01}>
        <SiBoard />
      </Item>
      <InstrumentCart />
      <Item id="opticalbench" position={[-2.75, 0, 0.9]} rotation={[0, Math.PI / 2, 0]} labelY={0.45} ring={0.4} focusUp={0.8}>
        <OpticalBench />
      </Item>
      <Sign kind="warning" icon="laser" title="Lazer nurlanishi" sub="Nurga qaramang · 2-sinf" w={0.3} h={0.13} position={[-HALF_W + 0.005, 0.75, 0.9]} rotation={[0, Math.PI / 2, 0]} />
      <Item id="vandegraaff" position={[-2.6, PHYS_FLOOR_Y, 2.6]} rotation={[0, 0.6, 0]} labelY={1.75} ring={0.35} focusUp={0.45}>
        <VanDeGraaff />
      </Item>
      <Sign kind="warning" icon="voltage" title="Yuqori kuchlanish" sub="Yaqinlashmang" w={0.3} h={0.13} position={[-HALF_W + 0.005, 0.95, 2.6]} rotation={[0, Math.PI / 2, 0]} />
    </group>
  );
}

/* ---------- architecture ---------- */

function Shell() {
  const floor = useCanvasTexture("phys-floor", 512, 512, (g, w, h) => {
    // light grey resin floor with cobalt layout lines every 1 m (one tile = 1 m)
    g.fillStyle = "#c9ced5";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      const v = 180 + ((i * 97) % 40);
      g.fillStyle = `rgba(${v},${v + 3},${v + 8},0.25)`;
      g.fillRect((i * 131) % w, (i * 197) % h, 2, 2);
    }
    g.strokeStyle = "rgba(36,83,201,0.35)";
    g.lineWidth = 3;
    g.strokeRect(0, 0, w, h);
    g.strokeStyle = "rgba(36,83,201,0.12)";
    g.lineWidth = 1;
    for (let k = 1; k < 10; k++) {
      g.beginPath();
      g.moveTo((k * w) / 10, 0);
      g.lineTo((k * w) / 10, h);
      g.moveTo(0, (k * h) / 10);
      g.lineTo(w, (k * h) / 10);
      g.stroke();
    }
  }, [HALF_W * 2, DEPTH]);
  const wallH = CEIL_Y - PHYS_FLOOR_Y;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, PHYS_FLOOR_Y, PHYS_BACK_Z + DEPTH / 2]} receiveShadow>
        <planeGeometry args={[HALF_W * 2, DEPTH]} />
        <meshPhysicalMaterial map={floor} color="#ffffff" roughness={0.45} clearcoat={0.35} clearcoatRoughness={0.4} />
      </mesh>
      {/* white upper walls over graphite wainscot */}
      {(
        [
          [0, PHYS_BACK_Z, 0, HALF_W * 2],
          [-HALF_W, PHYS_BACK_Z + DEPTH / 2, Math.PI / 2, DEPTH],
          [HALF_W, PHYS_BACK_Z + DEPTH / 2, -Math.PI / 2, DEPTH],
        ] as const
      ).map(([x, z, ry, w], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, ry, 0]}>
          <mesh position={[0, PHYS_FLOOR_Y + wallH / 2, 0]} receiveShadow>
            <planeGeometry args={[w, wallH]} />
            <meshStandardMaterial color="#f1f3f5" roughness={0.9} />
          </mesh>
          <mesh position={[0, PHYS_FLOOR_Y + 0.45, 0.002]}>
            <planeGeometry args={[w, 0.9]} />
            <meshStandardMaterial color={GRAPHITE} roughness={0.7} />
          </mesh>
          <mesh position={[0, PHYS_FLOOR_Y + 0.91, 0.003]}>
            <planeGeometry args={[w, 0.03]} />
            <meshStandardMaterial color={COBALT} roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.78, 0.003]}>
            <planeGeometry args={[w, 0.02]} />
            <meshStandardMaterial color={ORANGE} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Ceiling() {
  return (
    <group>
      <mesh position={[0, CEIL_Y, PHYS_BACK_Z + DEPTH / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[HALF_W * 2, DEPTH]} />
        <meshStandardMaterial color="#e9ecef" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* long linear LED luminaires */}
      {[-1.6, 0, 1.6].map((x) =>
        [0.2, 2.4].map((z) => (
          <group key={`${x}:${z}`} position={[x, CEIL_Y - 0.03, z]}>
            <mesh>
              <boxGeometry args={[0.12, 0.05, 1.9]} />
              <meshStandardMaterial color="#3a4048" metalness={0.5} roughness={0.4} />
            </mesh>
            <mesh position={[0, -0.026, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.08, 1.85]} />
              <meshBasicMaterial color={[1.75, 1.78, 1.85]} toneMapped={false} />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}

/* ---------- boards ---------- */

/** 1 cm / 10 cm measurement grid with a centimetre scale from the table top up. */
function GridBoard({ w, h }: { w: number; h: number }) {
  const tex = useCanvasTexture(`grid-${w}-${h}`, 2048, Math.round((2048 * h) / w), (g, W, H) => {
    const pxPerM = W / w;
    g.fillStyle = "#f4f6f8";
    g.fillRect(0, 0, W, H);
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };
    for (let cm = 0; cm <= w * 100; cm++) {
      const x = (cm / 100) * pxPerM;
      g.strokeStyle = cm % 10 === 0 ? "rgba(36,83,201,0.85)" : cm % 5 === 0 ? "rgba(36,83,201,0.4)" : "rgba(36,83,201,0.24)";
      g.lineWidth = cm % 10 === 0 ? 3 : cm % 5 === 0 ? 2 : 1.2;
      line(x, 0, x, H);
    }
    for (let cm = 0; cm <= h * 100; cm++) {
      const y = H - (cm / 100) * pxPerM;
      g.strokeStyle = cm % 10 === 0 ? "rgba(36,83,201,0.85)" : cm % 5 === 0 ? "rgba(36,83,201,0.4)" : "rgba(36,83,201,0.24)";
      g.lineWidth = cm % 10 === 0 ? 3 : cm % 5 === 0 ? 2 : 1.2;
      line(0, y, W, y);
      if (cm % 10 === 0 && cm > 0) {
        g.fillStyle = "#1c2f63";
        g.font = "700 30px ui-monospace, Consolas, monospace";
        g.fillText(`${cm} cm`, 8, y - 6);
        g.fillText(`${cm}`, W - 46, y - 6);
      }
    }
    // centre line (pendulum pivot axis) in orange
    g.strokeStyle = "rgba(249,115,22,0.8)";
    g.lineWidth = 3;
    line(W / 2, 0, W / 2, H);
  });
  return (
    <group>
      <mesh position={[0, h / 2, 0.012]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex ?? undefined} roughness={0.6} />
      </mesh>
      {/* aluminium frame */}
      {(
        [
          [0, h + 0.01, w + 0.04, 0.02],
          [0, -0.01, w + 0.04, 0.02],
        ] as const
      ).map(([x, y, ww, hh], i) => (
        <mesh key={i} position={[x, y, 0.015]}>
          <boxGeometry args={[ww, hh, 0.02]} />
          <Steel rough={0.35} />
        </mesh>
      ))}
      {[-w / 2 - 0.01, w / 2 + 0.01].map((x) => (
        <mesh key={x} position={[x, h / 2, 0.015]}>
          <boxGeometry args={[0.02, h + 0.04, 0.02]} />
          <Steel rough={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function ConstantsBoard() {
  const tex = useCanvasTexture("constants-board", 1024, 820, (g, W, H) => {
    g.fillStyle = GRAPHITE;
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#ffffff";
    g.font = "700 46px Arial, sans-serif";
    g.fillText("Fizik doimiylar", 40, 72);
    g.fillStyle = "#9db4f5";
    g.font = "500 24px Arial, sans-serif";
    g.fillText("CODATA 2018 · ● — SI bo‘yicha aniq qiymat", 40, 110);
    CONSTANTS.forEach((c, i) => {
      const y = 175 + i * 80;
      g.fillStyle = ORANGE;
      g.font = "italic 700 40px Georgia, serif";
      g.fillText(c.sym, 40, y);
      g.fillStyle = "#ffffff";
      g.font = "600 32px ui-monospace, Consolas, monospace";
      g.fillText(c.value, 190, y);
      g.fillStyle = "#b8c2d0";
      g.font = "500 22px Arial, sans-serif";
      g.fillText(`${c.exact ? "● " : ""}${c.name}`, 190, y + 30);
    });
  });
  return (
    <mesh position={[0, 0.45, 0.01]}>
      <planeGeometry args={[1.12, 0.9]} />
      <meshStandardMaterial map={tex ?? undefined} roughness={0.7} />
    </mesh>
  );
}

function SiBoard() {
  const tex = useCanvasTexture("si-board", 1024, 820, (g, W, H) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, W, H);
    g.fillStyle = COBALT;
    g.fillRect(0, 0, W, 130);
    g.fillStyle = "#ffffff";
    g.font = "700 46px Arial, sans-serif";
    g.fillText("SI asosiy birliklari", 40, 82);
    SI_UNITS.forEach(([q, n, s], i) => {
      const y = 200 + i * 86;
      g.fillStyle = "#0e1a2b";
      g.font = "600 34px Arial, sans-serif";
      g.fillText(q, 40, y);
      g.fillStyle = "#5b6b82";
      g.font = "500 30px Arial, sans-serif";
      g.fillText(n, 470, y);
      g.fillStyle = ORANGE;
      g.font = "700 40px ui-monospace, Consolas, monospace";
      g.fillText(s, 820, y);
      g.fillStyle = "rgba(14,26,43,0.08)";
      g.fillRect(40, y + 22, W - 80, 2);
    });
  });
  return (
    <mesh position={[0, 0.45, 0.01]}>
      <planeGeometry args={[1.12, 0.9]} />
      <meshStandardMaterial map={tex ?? undefined} roughness={0.6} />
    </mesh>
  );
}

/* ---------- instrument cart (right) ---------- */

const SINE: [number, number][] = Array.from({ length: 80 }, (_, i) => [i / 79, 0.5 + 0.38 * Math.sin((i / 79) * Math.PI * 6)] as [number, number]);

function InstrumentCart() {
  const x = HALF_W - 0.45;
  const z = 0.2;
  const face: [number, number, number] = [0, -Math.PI / 2, 0];
  return (
    <group>
      {/* two-shelf steel cart against the right wall */}
      <group position={[x, PHYS_FLOOR_Y, z]} rotation={face}>
        {[-0.55, 0.55].flatMap((sx) =>
          [-0.25, 0.25].map((sz) => (
            <mesh key={`${sx}${sz}`} position={[sx, 0.5, sz]}>
              <boxGeometry args={[0.03, 1.0, 0.03]} />
              <Steel rough={0.35} />
            </mesh>
          )),
        )}
        {[0.12, 0.6, 0.98].map((y) => (
          <mesh key={y} position={[0, y, 0]} receiveShadow castShadow>
            <boxGeometry args={[1.16, 0.025, 0.56]} />
            <meshStandardMaterial color={GRAPHITE} roughness={0.5} />
          </mesh>
        ))}
        {[-0.5, 0.5].flatMap((sx) =>
          [-0.22, 0.22].map((sz) => (
            <mesh key={`w${sx}${sz}`} position={[sx, 0.03, sz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.03, 0.03, 0.025, 14]} />
              <Rubber />
            </mesh>
          )),
        )}
      </group>
      <Item id="oscilloscope" position={[x, PHYS_FLOOR_Y + 0.993, z + 0.25]} rotation={face} labelY={0.32}>
        <Oscilloscope />
      </Item>
      <Item id="funcgen" position={[x, PHYS_FLOOR_Y + 0.993, z - 0.28]} rotation={face} labelY={0.2}>
        <FunctionGenerator />
      </Item>
      <Item id="psu" position={[x, PHYS_FLOOR_Y + 0.613, z + 0.22]} rotation={face} labelY={0.25}>
        <PowerSupply />
      </Item>
      <Item id="multimeter" position={[x + 0.02, PHYS_FLOOR_Y + 0.613, z - 0.25]} rotation={face} labelY={0.25}>
        <Multimeter />
      </Item>
    </group>
  );
}

function Oscilloscope() {
  return (
    <group>
      <RoundedBox args={[0.4, 0.2, 0.16]} radius={0.012} position={[0, 0.1, 0]} castShadow>
        <Housing color="#e8ebef" />
      </RoundedBox>
      <Display
        w={0.2}
        h={0.13}
        lines={[{ text: "CH1 1 V/div   1 ms/div   f = 3.00 kHz", size: 22, color: "#ffd34d" }]}
        chart={SINE}
        chartColor="#ffd34d"
        bg="#05090f"
        position={[-0.07, 0.105, 0.081]}
      />
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[0.09 + (i % 3) * 0.035, 0.155 - Math.floor(i / 3) * 0.04, 0.082]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.009, 0.009, 0.01, 14]} />
          <meshStandardMaterial color={i === 4 ? ORANGE : "#2a2e35"} roughness={0.4} />
        </mesh>
      ))}
      {[0.09, 0.125].map((x, i) => (
        <mesh key={x} position={[x, 0.03, 0.083]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.012, 14]} />
          <meshStandardMaterial color={i ? "#2ecc71" : "#facc15"} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function FunctionGenerator() {
  return (
    <group>
      <RoundedBox args={[0.3, 0.1, 0.2]} radius={0.01} position={[0, 0.05, 0]} castShadow>
        <Housing color="#e8ebef" />
      </RoundedBox>
      <Display w={0.13} h={0.04} lines={[{ text: "3.000 kHz  SIN", size: 52, color: "#7ee3ff" }]} bg="#03101a" position={[-0.06, 0.06, 0.101]} />
      <mesh position={[0.09, 0.05, 0.106]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.012, 24]} />
        <meshStandardMaterial color="#2a2e35" roughness={0.4} />
      </mesh>
      <mesh position={[0.13, 0.025, 0.104]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.007, 0.007, 0.01, 12]} />
        <Steel />
      </mesh>
    </group>
  );
}

function PowerSupply() {
  return (
    <group>
      <RoundedBox args={[0.26, 0.14, 0.24]} radius={0.01} position={[0, 0.07, 0]} castShadow>
        <Housing color="#e8ebef" />
      </RoundedBox>
      <Display
        w={0.15}
        h={0.05}
        lines={[
          { text: "12.00 V", size: 44, color: "#ff8a3d" },
          { text: "0.50 A  CV", size: 30, color: "#ffd0a8", bold: false },
        ]}
        bg="#160a02"
        position={[-0.04, 0.095, 0.121]}
      />
      {[
        [0.07, "#d42020"],
        [0.1, "#111111"],
      ].map(([x, c]) => (
        <mesh key={c as string} position={[x as number, 0.035, 0.124]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.012, 12]} />
          <meshStandardMaterial color={c as string} roughness={0.4} />
        </mesh>
      ))}
      {[0.07, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.1, 0.124]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.013, 0.013, 0.012, 18]} />
          <meshStandardMaterial color="#2a2e35" roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Multimeter() {
  return (
    <group rotation={[-0.35, 0, 0]} position={[0, 0.05, 0]}>
      <RoundedBox args={[0.09, 0.18, 0.04]} radius={0.01} position={[0, 0.09, 0]} castShadow>
        <meshStandardMaterial color="#f2c230" roughness={0.6} />
      </RoundedBox>
      <Display w={0.065} h={0.035} lines={[{ text: "11.98 V", size: 64, color: "#1b1e23", align: "center" }]} bg="#c9d6c2" glow={1} position={[0, 0.14, 0.021]} />
      <mesh position={[0, 0.075, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.008, 24]} />
        <meshStandardMaterial color="#1b1e23" roughness={0.4} />
      </mesh>
      <Label lines={["V Ω A"]} w={0.06} h={0.012} bg="#f2c230" position={[0, 0.045, 0.021]} />
    </group>
  );
}

/* ---------- optics (left) ---------- */

function OpticalBench() {
  const beam = useMemo(() => new THREE.Color(3, 0.15, 0.1), []);
  return (
    <group>
      {/* side table */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[1.4, 0.04, 0.6]} />
        <meshStandardMaterial color={GRAPHITE} roughness={0.45} />
      </mesh>
      {[-0.65, 0.65].flatMap((x) =>
        [-0.25, 0.25].map((z) => (
          <mesh key={`${x}${z}`} position={[x, -0.46, z]}>
            <boxGeometry args={[0.04, 0.88, 0.04]} />
            <Steel rough={0.35} />
          </mesh>
        )),
      )}
      {/* rail with mm scale */}
      <mesh position={[0, 0.02, 0]} castShadow>
        <boxGeometry args={[1.2, 0.03, 0.06]} />
        <Steel rough={0.3} />
      </mesh>
      <Label lines={["0      200      400      600      800     1000 mm"]} w={1.18} h={0.02} bg="#f4f6f8" position={[0, 0.0355, 0.0305]} rotation={[-Math.PI / 2, 0, 0]} />
      {/* laser */}
      <group position={[-0.52, 0.035, 0]}>
        <mesh position={[0, 0.08, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 0.14, 20]} />
          <meshStandardMaterial color="#1f2328" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[0.05, 0.06, 0.05]} />
          <Steel />
        </mesh>
      </group>
      {/* beam to the screen */}
      <mesh position={[0.05, 0.115, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0015, 0.0015, 1.0, 6]} />
        <meshBasicMaterial color={beam} toneMapped={false} />
      </mesh>
      {/* lens mounts */}
      {[-0.15, 0.15].map((x) => (
        <group key={x} position={[x, 0.035, 0]}>
          <mesh position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.08, 10]} />
            <Steel />
          </mesh>
          <mesh position={[0, 0.115, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.03, 0.006, 8, 24]} />
            <meshStandardMaterial color="#1f2328" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.115, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 1, 0.18]}>
            <sphereGeometry args={[0.03, 20, 12]} />
            <meshPhysicalMaterial color="#eaf6ff" transparent opacity={0.3} roughness={0.02} clearcoat={1} />
          </mesh>
        </group>
      ))}
      {/* screen with the laser spot */}
      <group position={[0.55, 0.035, 0]}>
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.08, 10]} />
          <Steel />
        </mesh>
        <mesh position={[0, 0.12, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.14, 0.1]} />
          <meshStandardMaterial color="#f7f7f5" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[-0.002, 0.115, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <circleGeometry args={[0.006, 16]} />
          <meshBasicMaterial color={beam} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** Van de Graaff generator (≈ 1.6 m incl. stand). Origin at the floor. */
function VanDeGraaff() {
  return (
    <group>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.25, 0.12, 32]} />
        <meshStandardMaterial color={GRAPHITE} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.7, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 1.15, 24]} />
        <meshPhysicalMaterial color="#eaf2fb" transparent opacity={0.55} roughness={0.08} clearcoat={1} />
      </mesh>
      {/* rubber belt visible inside the acrylic column */}
      <mesh position={[0, 0.7, 0]}>
        <boxGeometry args={[0.05, 1.1, 0.004]} />
        <meshStandardMaterial color="#8a3b1d" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.42, 0]} castShadow>
        <sphereGeometry args={[0.2, 40, 28]} />
        <meshStandardMaterial color="#d9dee4" metalness={1} roughness={0.12} />
      </mesh>
      {/* discharge wand */}
      <mesh position={[0.45, 1.0, 0]} castShadow>
        <sphereGeometry args={[0.06, 24, 16]} />
        <meshStandardMaterial color="#d9dee4" metalness={1} roughness={0.15} />
      </mesh>
      <mesh position={[0.45, 0.5, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 1.0, 10]} />
        <meshStandardMaterial color="#d42020" roughness={0.5} />
      </mesh>
      <mesh position={[0.45, 0.02, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.04, 24]} />
        <meshStandardMaterial color={GRAPHITE} roughness={0.5} />
      </mesh>
    </group>
  );
}
