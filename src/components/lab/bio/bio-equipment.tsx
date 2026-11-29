"use client";

/*
 * ATLAS BIO equipment — procedural models built to real dimensions (metres). Origin at the base of
 * each object (worktop level for benchtop items, floor level for floor-standing ones).
 * Art direction: soft ivory housings, sage/teal accents, stainless steel, specimen colours.
 */

import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { Housing, PanelGlass, Rubber, Steel } from "../equipment";
import { Display, Label, Sign, useCanvasTexture } from "../room-kit";
import { BASE_COLOR } from "./dna-colors";

const IVORY = "#f2efe6";
const SAGE = "#7f9c88";
const TEAL = "#14b8a6";
const BONE = "#e9e0cb";

/* ---------- culture & sterile work ---------- */

/** Class II biosafety cabinet on a steel stand (origin: worktop level = y 0, base frame below). */
export function BiosafetyCabinet({ children }: { children?: React.ReactNode }) {
  const W = 1.2;
  const D = 0.75;
  const H = 1.45;
  return (
    <group>
      {/* steel stand with levelling feet (cabinets stand free, unlike a fume hood on a cabinet) */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (W / 2 - 0.05), -0.45, sz * (D / 2 - 0.06)]} castShadow>
            <boxGeometry args={[0.04, 0.88, 0.04]} />
            <Steel rough={0.35} />
          </mesh>
        )),
      )}
      <mesh position={[0, -0.75, 0]}>
        <boxGeometry args={[W - 0.1, 0.03, D - 0.12]} />
        <Steel rough={0.4} />
      </mesh>
      {/* cabinet body */}
      <RoundedBox args={[W, 0.06, D]} radius={0.01} position={[0, -0.03, 0]} receiveShadow>
        <Housing color={IVORY} rough={0.5} />
      </RoundedBox>
      {/* stainless work tray with front air grille */}
      <mesh position={[0, 0.003, -0.04]} receiveShadow>
        <boxGeometry args={[W - 0.16, 0.006, D - 0.2]} />
        <Steel rough={0.25} />
      </mesh>
      <mesh position={[0, 0.004, D / 2 - 0.11]}>
        <boxGeometry args={[W - 0.16, 0.006, 0.06]} />
        <meshStandardMaterial color="#3c434b" metalness={0.6} roughness={0.5} />
      </mesh>
      {Array.from({ length: 22 }, (_, i) => (
        <mesh key={i} position={[-W / 2 + 0.11 + i * ((W - 0.22) / 21), 0.0075, D / 2 - 0.11]}>
          <boxGeometry args={[0.012, 0.002, 0.05]} />
          <meshStandardMaterial color="#14171b" />
        </mesh>
      ))}
      {/* side walls (glass-lined) and back */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (W / 2 - 0.03), H / 2, 0]} castShadow>
          <boxGeometry args={[0.06, H, D]} />
          <Housing color={IVORY} rough={0.5} />
        </mesh>
      ))}
      <mesh position={[0, H / 2, -D / 2 + 0.02]}>
        <boxGeometry args={[W - 0.12, H, 0.02]} />
        <Steel rough={0.45} />
      </mesh>
      {/* HEPA housing on top + label */}
      <mesh position={[0, H + 0.14, -0.04]} castShadow>
        <boxGeometry args={[W, 0.28, D - 0.06]} />
        <Housing color={IVORY} rough={0.5} />
      </mesh>
      <Label lines={["HEPA H14", "99,995 %"]} w={0.14} h={0.06} bg="#ffffff" stripe={TEAL} position={[-0.35, H + 0.15, D / 2 - 0.068]} />
      {/* front fascia with control panel */}
      <mesh position={[0, H - 0.08, D / 2 - 0.04]}>
        <boxGeometry args={[W - 0.12, 0.16, 0.04]} />
        <Housing color="#e5e2d8" rough={0.45} />
      </mesh>
      <Display
        w={0.16}
        h={0.06}
        lines={[
          { text: "0.42 m/s  ✓", size: 52, color: "#a9ffd8" },
          { text: "UV off · lamp on", size: 30, color: "#7fe0c0", bold: false },
        ]}
        bg="#04170f"
        position={[0.32, H - 0.08, D / 2 - 0.018]}
      />
      {/* white lamp + UV tube (UV off while someone works) */}
      <mesh position={[0, H - 0.2, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W - 0.2, 0.06]} />
        <meshBasicMaterial color={[1.4, 1.42, 1.38]} toneMapped={false} />
      </mesh>
      <mesh position={[0, H - 0.22, -0.18]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, W - 0.25, 12]} />
        <meshStandardMaterial color="#c9b8f0" roughness={0.2} />
      </mesh>
      <pointLight position={[0, H - 0.3, 0]} intensity={0.45} distance={1.4} decay={2} color="#f6fbff" />
      {/* sash: slightly inclined front glass, 20 cm working opening */}
      <group position={[0, 0.2, D / 2 - 0.02]} rotation={[-0.14, 0, 0]}>
        <mesh position={[0, (H - 0.36) / 2, 0]}>
          <boxGeometry args={[W - 0.14, H - 0.36, 0.008]} />
          <PanelGlass opacity={0.1} />
        </mesh>
        <mesh position={[0, 0.01, 0.01]}>
          <boxGeometry args={[W - 0.12, 0.025, 0.02]} />
          <Steel rough={0.25} />
        </mesh>
      </group>
      <Sign kind="warning" icon="biohazard" title="Biologik xavf" sub="BSL-2" w={0.24} h={0.1} position={[0.28, H + 0.15, D / 2 - 0.068]} />
      {children}
    </group>
  );
}

/** CO₂ incubator with the outer door open, showing the inner glass door and shelves (floor-standing). */
export function Incubator() {
  const W = 0.68;
  const H = 0.88;
  const D = 0.7;
  const y0 = 0.62; // sits on a stand
  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (W / 2 - 0.04), y0 / 2, sz * (D / 2 - 0.05)]}>
            <boxGeometry args={[0.035, y0, 0.035]} />
            <Steel rough={0.35} />
          </mesh>
        )),
      )}
      {/* chamber: back, sides, top, bottom (front open) */}
      <group position={[0, y0, 0]}>
        {(
          [
            [0, H / 2, -D / 2 + 0.02, W, H, 0.04],
            [-W / 2 + 0.02, H / 2, 0, 0.04, H, D],
            [W / 2 - 0.02, H / 2, 0, 0.04, H, D],
            [0, H - 0.02, 0, W, 0.04, D],
            [0, 0.02, 0, W, 0.04, D],
          ] as const
        ).map(([x, y, z, w, h, d], i) => (
          <mesh key={i} position={[x, y, z]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <Housing color={IVORY} rough={0.45} />
          </mesh>
        ))}
        {/* polished stainless interior + perforated shelves with plates and flasks */}
        <mesh position={[0, H / 2, -D / 2 + 0.045]}>
          <planeGeometry args={[W - 0.1, H - 0.1]} />
          <Steel rough={0.2} />
        </mesh>
        {[0.22, 0.48, 0.72].map((y, row) => (
          <group key={y} position={[0, y, 0.0]}>
            <mesh>
              <boxGeometry args={[W - 0.09, 0.006, D - 0.12]} />
              <Steel rough={0.3} />
            </mesh>
            {Array.from({ length: row === 1 ? 3 : 4 }, (_, k) => (
              <group key={k} position={[-0.21 + k * (row === 1 ? 0.2 : 0.14), 0.003, -0.05 + (k % 2) * 0.06]}>
                {row === 1 ? (
                  // T-75 culture flasks with pink medium (phenol red at pH ≈ 7.4)
                  <group rotation={[0, 0.2, 0]}>
                    <mesh position={[0, 0.02, 0]}>
                      <boxGeometry args={[0.07, 0.04, 0.12]} />
                      <PanelGlass opacity={0.3} />
                    </mesh>
                    <mesh position={[0, 0.008, 0]}>
                      <boxGeometry args={[0.066, 0.012, 0.115]} />
                      <meshPhysicalMaterial color="#e86a8a" transparent opacity={0.75} roughness={0.1} />
                    </mesh>
                    <mesh position={[0, 0.03, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
                      <cylinderGeometry args={[0.012, 0.012, 0.02, 12]} />
                      <meshStandardMaterial color="#2563eb" />
                    </mesh>
                  </group>
                ) : (
                  // stack of Petri dishes (upside down)
                  [0, 1, 2].map((h) => (
                    <mesh key={h} position={[0, 0.007 + h * 0.014, 0]}>
                      <cylinderGeometry args={[0.045, 0.045, 0.013, 24]} />
                      <meshPhysicalMaterial color={h === 1 ? "#f4e1a8" : "#efe3c2"} transparent opacity={0.8} roughness={0.2} />
                    </mesh>
                  ))
                )}
              </group>
            ))}
          </group>
        ))}
        {/* inner glass door (closed) */}
        <mesh position={[0, H / 2, D / 2 - 0.04]}>
          <boxGeometry args={[W - 0.06, H - 0.06, 0.006]} />
          <PanelGlass opacity={0.12} />
        </mesh>
        {/* outer insulated door, hinged on the left, open ~100° */}
        <group position={[-W / 2, 0, D / 2]} rotation={[0, -1.75, 0]}>
          <RoundedBox args={[W, H, 0.06]} radius={0.01} position={[W / 2, H / 2, 0.03]} castShadow>
            <Housing color={IVORY} rough={0.45} />
          </RoundedBox>
          <mesh position={[W / 2, H / 2, 0.062]}>
            <planeGeometry args={[W - 0.06, H - 0.06]} />
            <meshStandardMaterial color="#d7d4cb" roughness={0.8} />
          </mesh>
        </group>
        {/* control panel above the chamber */}
        <mesh position={[0, H + 0.06, 0.02]}>
          <boxGeometry args={[W, 0.12, D - 0.04]} />
          <Housing color="#e5e2d8" />
        </mesh>
        <Display
          w={0.2}
          h={0.07}
          lines={[
            { text: "37.0 °C   5.0 % CO₂", size: 40, color: "#e9fff6" },
            { text: "95 % RH · eshik ochiq", size: 28, color: "#ffcf7a", bold: false },
          ]}
          bg="#05140e"
          position={[-0.1, H + 0.06, D / 2 + 0.001]}
        />
      </group>
    </group>
  );
}

/** Upright −80 °C freezer on casters (floor-standing). */
export function UltraFreezer() {
  return (
    <group>
      <RoundedBox args={[0.8, 1.9, 0.86]} radius={0.02} smoothness={4} position={[0, 0.98, 0]} castShadow receiveShadow>
        <Housing color="#f4f4f1" rough={0.4} />
      </RoundedBox>
      {/* door seam and lever handle */}
      <mesh position={[0, 0.98, 0.432]}>
        <boxGeometry args={[0.76, 1.6, 0.006]} />
        <Housing color="#ecece8" rough={0.4} />
      </mesh>
      <mesh position={[0.3, 1.05, 0.46]} castShadow>
        <boxGeometry args={[0.04, 0.42, 0.05]} />
        <Steel rough={0.25} />
      </mesh>
      <Display
        w={0.2}
        h={0.08}
        lines={[
          { text: "−80 °C", size: 70, color: "#bfe6ff", align: "center" },
          { text: "o‘rnatilgan: −80", size: 26, color: "#7ab8e6", align: "center", bold: false },
        ]}
        bg="#030d16"
        position={[-0.15, 1.7, 0.436]}
      />
      <mesh position={[0, 0.08, 0.436]}>
        <boxGeometry args={[0.7, 0.1, 0.004]} />
        <meshStandardMaterial color="#3a3f47" roughness={0.6} />
      </mesh>
      {[-0.32, 0.32].flatMap((x) =>
        [-0.34, 0.34].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.018, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.03, 12]} />
            <Rubber />
          </mesh>
        )),
      )}
      <Label lines={["−80 °C", "DNK · fermentlar · shtammlar"]} w={0.24} h={0.07} stripe="#1e5aa8" position={[-0.15, 1.45, 0.436]} />
    </group>
  );
}

/** Vertical autoclave (floor-standing). */
export function Autoclave() {
  return (
    <group>
      <RoundedBox args={[0.55, 0.75, 0.6]} radius={0.02} position={[0, 0.375, 0]} castShadow receiveShadow>
        <Housing color={IVORY} rough={0.45} />
      </RoundedBox>
      {/* pressure vessel lid with locking wheel */}
      <mesh position={[0, 0.77, -0.02]}>
        <cylinderGeometry args={[0.22, 0.23, 0.05, 40]} />
        <Steel rough={0.25} />
      </mesh>
      <mesh position={[0, 0.81, -0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.12, 0.012, 10, 40]} />
        <Steel rough={0.2} />
      </mesh>
      {[0, 1, 2].map((k) => (
        <mesh key={k} position={[0, 0.81, -0.02]} rotation={[0, (k * Math.PI) / 3, 0]}>
          <boxGeometry args={[0.24, 0.012, 0.016]} />
          <Steel rough={0.2} />
        </mesh>
      ))}
      <mesh position={[0.18, 0.83, 0.12]}>
        <cylinderGeometry args={[0.035, 0.035, 0.02, 24]} />
        <meshStandardMaterial color="#f7f7f5" roughness={0.3} />
      </mesh>
      <Display
        w={0.2}
        h={0.08}
        lines={[
          { text: "121 °C  1.1 bar", size: 44, color: "#ffe2b0" },
          { text: "sterillash 15:00", size: 32, color: "#ffb35c", bold: false },
        ]}
        bg="#160c02"
        position={[0, 0.6, 0.301]}
      />
      <Label lines={["ISSIQ YUZA", "bosim tushmaguncha ochmang"]} w={0.2} h={0.07} bg="#f6c400" fg="#111" position={[0, 0.38, 0.301]} />
    </group>
  );
}

/** Steel rack with red/blue LED grow lights and potted seedlings (floor-standing). */
export function GrowShelf() {
  const plants = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        x: -0.4 + (i % 6) * 0.16,
        level: Math.floor(i / 6),
        h: 0.06 + ((i * 37) % 5) * 0.018,
        lean: i % 3 === 0 ? 0.35 : 0, // phototropism: some seedlings bend towards the light
      })),
    [],
  );
  return (
    <group>
      {[-0.5, 0.5].flatMap((x) =>
        [-0.2, 0.2].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.8, z]} castShadow>
            <boxGeometry args={[0.025, 1.6, 0.025]} />
            <Steel rough={0.35} />
          </mesh>
        )),
      )}
      {[0.35, 0.85, 1.35].map((y, li) => (
        <group key={y} position={[0, y, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[1.04, 0.02, 0.44]} />
            <Steel rough={0.4} />
          </mesh>
          {/* LED bar under the shelf above: red 660 nm + blue 450 nm mix looks magenta */}
          {li < 2 && (
            <mesh position={[0, 0.47, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.9, 0.05]} />
              <meshBasicMaterial color={[2.2, 0.6, 1.9]} toneMapped={false} />
            </mesh>
          )}
          {li < 2 && <pointLight position={[0, 0.4, 0]} intensity={0.25} distance={0.7} color="#ff5fd0" />}
          {li < 2 && (
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[0.98, 0.04, 0.36]} />
              <meshStandardMaterial color="#2a2f2a" roughness={0.8} />
            </mesh>
          )}
        </group>
      ))}
      {plants.map((p, i) => (
        <group key={i} position={[p.x, 0.35 + p.level * 0.5 + 0.05, (i % 2 ? 0.08 : -0.08)]}>
          <mesh position={[0, 0.025, 0]}>
            <cylinderGeometry args={[0.032, 0.025, 0.05, 14]} />
            <meshStandardMaterial color="#8a5a3c" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.048, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.006, 14]} />
            <meshStandardMaterial color="#3b2a1e" roughness={1} />
          </mesh>
          <group position={[0, 0.05, 0]} rotation={[0, 0, p.lean]}>
            <mesh position={[0, p.h / 2, 0]}>
              <cylinderGeometry args={[0.002, 0.0025, p.h, 6]} />
              <meshStandardMaterial color="#5f9e3a" roughness={0.6} />
            </mesh>
            {[0, 1].map((k) => (
              <mesh key={k} position={[k ? 0.012 : -0.012, p.h, 0]} rotation={[0, 0, k ? -0.6 : 0.6]} scale={[1, 0.25, 0.6]}>
                <sphereGeometry args={[0.016, 12, 8]} />
                <meshStandardMaterial color="#4f9a2f" roughness={0.55} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
      <Label lines={["Fototropizm tajribasi", "12 soat yorug‘lik / 12 soat qorong‘i"]} w={0.3} h={0.06} stripe="#4f9a2f" position={[0, 0.2, 0.225]} />
    </group>
  );
}

/* ---------- molecular biology ---------- */

export function PcrCycler() {
  return (
    <group>
      <RoundedBox args={[0.26, 0.14, 0.34]} radius={0.015} smoothness={4} position={[0, 0.07, 0]} castShadow receiveShadow>
        <Housing color="#e9ecef" rough={0.4} />
      </RoundedBox>
      <RoundedBox args={[0.24, 0.05, 0.22]} radius={0.015} position={[0, 0.16, -0.04]} castShadow>
        <Housing color="#d3d8de" rough={0.35} />
      </RoundedBox>
      <mesh position={[0, 0.187, -0.04]}>
        <cylinderGeometry args={[0.03, 0.03, 0.008, 24]} />
        <meshStandardMaterial color="#5b6470" roughness={0.4} />
      </mesh>
      <Display
        w={0.13}
        h={0.06}
        lines={[
          { text: "95.0 °C  12/30", size: 40, color: "#e8fff6" },
          { text: "denaturatsiya 0:30", size: 28, color: "#7fe0c0", bold: false },
        ]}
        chart={[
          [0, 0.9],
          [0.12, 0.9],
          [0.16, 0.4],
          [0.3, 0.4],
          [0.34, 0.65],
          [0.5, 0.65],
          [0.54, 0.9],
          [0.66, 0.9],
          [0.7, 0.4],
          [0.84, 0.4],
          [0.88, 0.65],
          [1, 0.65],
        ]}
        bg="#04120d"
        position={[0, 0.09, 0.1705]}
      />
    </group>
  );
}

/** Horizontal agarose gel tank with buffer, a gel with stained DNA bands, leads and a power supply. */
export function GelElectrophoresis() {
  const bands = useCanvasTexture("gel-bands", 256, 128, (g, w, h) => {
    g.fillStyle = "#1b3d6b";
    g.fillRect(0, 0, w, h);
    const lanes = 6;
    const laneW = w / (lanes + 1);
    // ladder (lane 0) + samples; positions follow log(bp)
    const ladder = [10000, 5000, 3000, 2000, 1500, 1000, 700, 500, 300, 100];
    const y = (bp: number) => 14 + (1 - (Math.log10(bp) - 2) / 2) * (h - 28);
    for (let l = 0; l < lanes; l++) {
      const x = laneW * (l + 0.5);
      g.fillStyle = "#0d203a";
      g.fillRect(x, 4, laneW * 0.7, 6); // well
      const list = l === 0 ? ladder : l === 1 || l === 4 ? [] : l === 5 ? [1500, 500] : [700];
      for (const bp of list) {
        const grd = g.createLinearGradient(0, y(bp) - 3, 0, y(bp) + 3);
        grd.addColorStop(0, "rgba(255,170,80,0)");
        grd.addColorStop(0.5, "rgba(255,190,110,0.95)");
        grd.addColorStop(1, "rgba(255,170,80,0)");
        g.fillStyle = grd;
        g.fillRect(x, y(bp) - 3, laneW * 0.7, 6);
      }
    }
  });
  return (
    <group>
      {/* tank */}
      <mesh position={[0, 0.035, 0]}>
        <boxGeometry args={[0.24, 0.07, 0.12]} />
        <PanelGlass opacity={0.3} />
      </mesh>
      <mesh position={[0, 0.026, 0]}>
        <boxGeometry args={[0.234, 0.048, 0.114]} />
        <meshPhysicalMaterial color="#9fd3ff" transparent opacity={0.35} roughness={0.05} depthWrite={false} />
      </mesh>
      {/* gel slab */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
        <planeGeometry args={[0.1, 0.07]} />
        <meshBasicMaterial map={bands ?? undefined} color={[1.3, 1.3, 1.3]} toneMapped={false} transparent opacity={0.9} />
      </mesh>
      {/* lid with electrodes */}
      <mesh position={[0, 0.074, 0]}>
        <boxGeometry args={[0.25, 0.006, 0.13]} />
        <PanelGlass opacity={0.22} />
      </mesh>
      {[
        [-0.11, "#111111"],
        [0.11, "#d42020"],
      ].map(([x, c]) => (
        <mesh key={c as string} position={[x as number, 0.085, 0.04]}>
          <cylinderGeometry args={[0.006, 0.006, 0.018, 12]} />
          <meshStandardMaterial color={c as string} roughness={0.4} />
        </mesh>
      ))}
      <Leads />
      {/* power supply */}
      <group position={[0.24, 0, -0.02]}>
        <RoundedBox args={[0.16, 0.09, 0.2]} radius={0.01} position={[0, 0.045, 0]} castShadow>
          <Housing color="#e7eaee" />
        </RoundedBox>
        <Display
          w={0.1}
          h={0.04}
          lines={[
            { text: "120 V  45 mA", size: 46, color: "#ffd9a0" },
            { text: "00:24:10", size: 32, color: "#ffb35c", bold: false },
          ]}
          bg="#170d03"
          position={[0, 0.058, 0.1005]}
        />
        {[-0.04, 0.04].map((x, i) => (
          <mesh key={x} position={[x, 0.02, 0.102]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.008, 12]} />
            <meshStandardMaterial color={i ? "#d42020" : "#111111"} />
          </mesh>
        ))}
      </group>
      <Label lines={["DNK → (+)", "anod tomon"]} w={0.07} h={0.035} bg="#ffffff" stripe="#d42020" position={[0.07, 0.04, 0.0605]} />
    </group>
  );
}

function Leads() {
  const black = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.11, 0.094, 0.04), new THREE.Vector3(-0.08, 0.13, 0.09), new THREE.Vector3(0.1, 0.06, 0.13), new THREE.Vector3(0.2, 0.02, 0.085)]), 30, 0.0025, 6), []);
  const red = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.11, 0.094, 0.04), new THREE.Vector3(0.14, 0.12, 0.08), new THREE.Vector3(0.24, 0.06, 0.12), new THREE.Vector3(0.28, 0.02, 0.085)]), 30, 0.0025, 6), []);
  return (
    <>
      <mesh geometry={black}>
        <Rubber color="#111111" />
      </mesh>
      <mesh geometry={red}>
        <Rubber color="#c81e1e" />
      </mesh>
    </>
  );
}

/** Carousel with P20 / P200 / P1000 micropipettes and two tip boxes. */
export function MicropipetteStation() {
  const pip = (c: string) => (
    <group>
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[0.011, 0.009, 0.12, 14]} />
        <Housing color="#f3f4f6" rough={0.35} />
      </mesh>
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.007, 0.007, 0.03, 12]} />
        <meshStandardMaterial color={c} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.035, 0]}>
        <cylinderGeometry args={[0.005, 0.0015, 0.05, 10]} />
        <Housing color="#d9dde2" />
      </mesh>
    </group>
  );
  return (
    <group>
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.055, 0.06, 0.012, 24]} />
        <Housing color="#d0d5db" />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.24, 10]} />
        <Steel />
      </mesh>
      {["#9aa1aa", "#f2c230", "#2f6fd1"].map((c, i) => (
        <group key={c} position={[Math.cos((i * 2 * Math.PI) / 3) * 0.035, 0.02, Math.sin((i * 2 * Math.PI) / 3) * 0.035]} rotation={[0.08, 0, 0.08]}>
          {pip(c)}
        </group>
      ))}
      {/* tip boxes: yellow (200 µL) and blue (1000 µL) */}
      {[
        ["#f2c230", 0.13],
        ["#2f6fd1", 0.25],
      ].map(([c, x]) => (
        <group key={c as string} position={[x as number, 0, 0.01]}>
          <RoundedBox args={[0.1, 0.06, 0.075]} radius={0.004} position={[0, 0.03, 0]} castShadow>
            <meshStandardMaterial color="#e8eaed" roughness={0.4} transparent opacity={0.85} />
          </RoundedBox>
          {Array.from({ length: 24 }, (_, k) => (
            <mesh key={k} position={[-0.04 + (k % 6) * 0.016, 0.064, -0.025 + Math.floor(k / 6) * 0.017]}>
              <coneGeometry args={[0.004, 0.012, 8]} />
              <meshStandardMaterial color={c as string} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Microcentrifuge() {
  return (
    <group>
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.11, 0.1, 32]} />
        <Housing color="#eef0f2" />
      </mesh>
      <mesh position={[0, 0.103, 0]}>
        <cylinderGeometry args={[0.09, 0.095, 0.012, 32]} />
        <meshPhysicalMaterial color="#5b9bd5" transparent opacity={0.6} roughness={0.1} />
      </mesh>
      <Display w={0.06} h={0.022} lines={[{ text: "13 000", size: 60, color: "#e6f7ff", align: "center" }]} bg="#04121b" position={[0, 0.05, 0.106]} />
    </group>
  );
}

export function Vortex() {
  return (
    <group>
      <RoundedBox args={[0.11, 0.07, 0.13]} radius={0.015} position={[0, 0.035, 0]} castShadow>
        <Housing color="#e3e6ea" />
      </RoundedBox>
      <mesh position={[0, 0.078, -0.01]}>
        <cylinderGeometry args={[0.025, 0.02, 0.016, 20]} />
        <Rubber color="#2a2d33" />
      </mesh>
      <mesh position={[0, 0.04, 0.066]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.008, 16]} />
        <meshStandardMaterial color={TEAL} roughness={0.4} />
      </mesh>
    </group>
  );
}

export function WaterBath() {
  return (
    <group>
      <RoundedBox args={[0.34, 0.16, 0.26]} radius={0.01} position={[0, 0.08, 0]} castShadow receiveShadow>
        <Steel rough={0.35} />
      </RoundedBox>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[0.3, 0.01, 0.22]} />
        <meshPhysicalMaterial color="#8fc8f0" transparent opacity={0.55} roughness={0.05} />
      </mesh>
      {/* floating tube rack */}
      <mesh position={[0, 0.157, 0]}>
        <boxGeometry args={[0.14, 0.012, 0.08]} />
        <meshStandardMaterial color="#f2c230" roughness={0.5} />
      </mesh>
      {Array.from({ length: 8 }, (_, k) => (
        <mesh key={k} position={[-0.05 + (k % 4) * 0.033, 0.175, -0.02 + Math.floor(k / 4) * 0.04]}>
          <cylinderGeometry args={[0.006, 0.004, 0.035, 10]} />
          <meshPhysicalMaterial color="#f5f8fb" transparent opacity={0.7} />
        </mesh>
      ))}
      <Display w={0.1} h={0.035} lines={[{ text: "37.0 °C", size: 64, color: "#e9fff6", align: "center" }]} bg="#04120d" position={[0, 0.07, 0.1305]} />
    </group>
  );
}

/* ---------- microscopy ---------- */

/** Digital microscope with camera and a monitor showing a synthetic onion-epidermis image. */
export function DigitalMicroscope() {
  const img = useCanvasTexture("onion-cells", 512, 288, (g, w, h) => {
    g.fillStyle = "#f3eadc";
    g.fillRect(0, 0, w, h);
    // brick-like elongated epidermal cells stained with iodine
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let row = 0; row < 7; row++) {
      let x = -rnd() * 80;
      const y = row * 44 - 10;
      while (x < w) {
        const cw = 90 + rnd() * 70;
        g.fillStyle = `rgba(214, 170, 96, ${0.35 + rnd() * 0.2})`;
        g.strokeStyle = "rgba(120, 78, 30, 0.85)";
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(x + 2, y + 2, cw - 4, 40, 6);
        g.fill();
        g.stroke();
        g.fillStyle = "rgba(110, 62, 20, 0.85)"; // nucleus
        g.beginPath();
        g.ellipse(x + cw * (0.3 + rnd() * 0.4), y + 22, 7, 5.5, 0, 0, Math.PI * 2);
        g.fill();
        x += cw;
      }
    }
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillRect(0, h - 30, w, 30);
    g.fillStyle = "#ffffff";
    g.font = "600 16px Arial";
    g.fillText("Piyoz epidermisi · 400× · sintetik tasvir", 12, h - 10);
    g.fillRect(w - 112, h - 20, 80, 4);
    g.fillText("50 µm", w - 100, h - 24);
  });
  return (
    <group>
      {/* monitor */}
      <group position={[0.12, 0, -0.06]} rotation={[0, -0.35, 0]}>
        <mesh position={[0, 0.005, 0]}>
          <boxGeometry args={[0.12, 0.01, 0.08]} />
          <meshStandardMaterial color="#2a2e35" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.07, -0.01]}>
          <boxGeometry args={[0.02, 0.13, 0.02]} />
          <meshStandardMaterial color="#2a2e35" roughness={0.5} />
        </mesh>
        <RoundedBox args={[0.36, 0.22, 0.02]} radius={0.006} position={[0, 0.24, 0]} castShadow>
          <meshStandardMaterial color="#16191e" roughness={0.4} />
        </RoundedBox>
        <mesh position={[0, 0.24, 0.0105]}>
          <planeGeometry args={[0.34, 0.19]} />
          <meshBasicMaterial map={img ?? undefined} color={[1.15, 1.15, 1.15]} toneMapped={false} />
        </mesh>
      </group>
      {/* microscope body with camera instead of eyepieces */}
      <group position={[-0.12, 0, 0]}>
        <mesh position={[0, 0.015, 0]} castShadow>
          <boxGeometry args={[0.12, 0.03, 0.16]} />
          <Housing color="#f4f5f6" />
        </mesh>
        <mesh position={[0, 0.13, -0.06]} rotation={[0.1, 0, 0]} castShadow>
          <boxGeometry args={[0.045, 0.21, 0.04]} />
          <Housing color="#f4f5f6" />
        </mesh>
        <mesh position={[0, 0.085, 0.02]}>
          <boxGeometry args={[0.1, 0.008, 0.08]} />
          <meshStandardMaterial color="#202429" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.25, -0.03]} castShadow>
          <boxGeometry args={[0.04, 0.05, 0.05]} />
          <meshStandardMaterial color="#1f2328" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.17, 0.0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.05, 20]} />
          <Steel rough={0.3} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------- models ---------- */

/**
 * B-DNA double-helix sculpture on a floor stand (≈ 1.2 m). Proportions of real B-DNA:
 * 10.5 bp per turn, rise 0.34 nm/bp, diameter 2 nm; the second backbone is offset ≈ 155° so the
 * major and minor grooves differ in width.
 */
export function DnaModel({ height = 1.15 }: { height?: number }) {
  const scale = 0.1; // m per nm  (≈ 1 : 10⁸)
  const rise = 0.34 * scale;
  const R = 1 * scale;
  const n = Math.floor(height / rise);
  const turn = (2 * Math.PI) / 10.5;
  const offset = (155 * Math.PI) / 180;
  const seq = "ATGCGTACGTTAGCCGATATCGGCTAACGTACGCAT";
  const { strandA, strandB, pairs } = useMemo(() => {
    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];
    const pr: { a: THREE.Vector3; b: THREE.Vector3; base: string }[] = [];
    for (let i = 0; i <= n; i++) {
      const y = i * rise;
      const a = i * turn;
      const A = new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R);
      const B = new THREE.Vector3(Math.cos(a + offset) * R, y, Math.sin(a + offset) * R);
      ptsA.push(A);
      ptsB.push(B);
      pr.push({ a: A, b: B, base: seq[i % seq.length] });
    }
    return {
      strandA: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), n * 6, 0.011, 10, false),
      strandB: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), n * 6, 0.011, 10, false),
      pairs: pr,
    };
  }, [n, rise, R, turn, offset]);
  const comp: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
  return (
    <group>
      <mesh position={[0, 0.015, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.22, 0.25, 0.03, 40]} />
        <meshStandardMaterial color="#2a2f36" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.09, 12]} />
        <Steel />
      </mesh>
      <group position={[0, 0.1, 0]}>
        <mesh geometry={strandA} castShadow>
          <meshPhysicalMaterial color="#e8eef4" roughness={0.25} clearcoat={0.6} />
        </mesh>
        <mesh geometry={strandB} castShadow>
          <meshPhysicalMaterial color="#9fb4c8" roughness={0.25} clearcoat={0.6} />
        </mesh>
        {pairs.map((p, i) => {
          const mid = p.a.clone().add(p.b).multiplyScalar(0.5);
          const dir = p.b.clone().sub(p.a);
          const len = dir.length();
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          const half = (k: 0 | 1) => mid.clone().lerp(k ? p.b : p.a, 0.5);
          return (
            <group key={i}>
              {([0, 1] as const).map((k) => (
                <mesh key={k} position={half(k)} quaternion={q}>
                  <cylinderGeometry args={[0.006, 0.006, len / 2, 8]} />
                  <meshStandardMaterial color={BASE_COLOR[k ? comp[p.base] : p.base]} roughness={0.4} />
                </mesh>
              ))}
            </group>
          );
        })}
      </group>
      <Label lines={["B-DNK", "10,5 j.a./aylanish · 3,4 nm qadam · Ø 2 nm"]} w={0.32} h={0.07} stripe={TEAL} position={[0, 0.06, 0.252]} />
    </group>
  );
}

/** Schematic human skeleton (≈ 1.7 m) on a rolling stand. Origin at the floor. */
export function Skeleton() {
  const bone = <meshStandardMaterial color={BONE} roughness={0.7} />;
  const limb = (from: [number, number, number], to: [number, number, number], r: number, key: string) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const d = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    return (
      <group key={key}>
        <mesh position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q} castShadow>
          <cylinderGeometry args={[r * 0.8, r, d.length(), 10]} />
          {bone}
        </mesh>
        <mesh position={b}>
          <sphereGeometry args={[r * 1.35, 10, 8]} />
          {bone}
        </mesh>
      </group>
    );
  };
  const ribs = Array.from({ length: 12 }, (_, i) => i);
  return (
    <group>
      {/* stand */}
      {[0, 1, 2, 3, 4].map((k) => (
        <mesh key={k} position={[Math.cos((k * 2 * Math.PI) / 5) * 0.16, 0.02, Math.sin((k * 2 * Math.PI) / 5) * 0.16]} rotation={[0, -(k * 2 * Math.PI) / 5, 0]}>
          <boxGeometry args={[0.3, 0.02, 0.03]} />
          <meshStandardMaterial color="#2a2f36" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.5, -0.06]}>
        <cylinderGeometry args={[0.012, 0.012, 1.0, 10]} />
        <Steel />
      </mesh>
      {/* skull */}
      <mesh position={[0, 1.6, 0]} scale={[0.85, 1, 1]} castShadow>
        <sphereGeometry args={[0.095, 20, 16]} />
        {bone}
      </mesh>
      <mesh position={[0, 1.515, 0.035]} scale={[0.8, 0.6, 0.9]}>
        <sphereGeometry args={[0.07, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        {bone}
      </mesh>
      {[-0.03, 0.03].map((x) => (
        <mesh key={x} position={[x, 1.6, 0.075]}>
          <sphereGeometry args={[0.018, 10, 8]} />
          <meshStandardMaterial color="#3a3226" roughness={0.9} />
        </mesh>
      ))}
      {/* spine: 7 cervical, 12 thoracic, 5 lumbar vertebrae */}
      {Array.from({ length: 24 }, (_, i) => {
        const y = 1.48 - i * 0.022 - (i > 18 ? (i - 18) * 0.004 : 0);
        const z = -0.03 + Math.sin((i / 24) * Math.PI * 2) * 0.02;
        const r = 0.012 + (i / 24) * 0.012;
        return (
          <mesh key={i} position={[0, y, z]}>
            <cylinderGeometry args={[r, r, 0.016, 10]} />
            {bone}
          </mesh>
        );
      })}
      {/* rib cage: 12 pairs + sternum */}
      {ribs.map((i) => (
        <mesh key={i} position={[0, 1.38 - i * 0.022, 0.0]} rotation={[Math.PI / 2 + 0.25, 0, 0]} scale={[1, 0.72, 1]}>
          <torusGeometry args={[0.075 + Math.sin((i / 11) * Math.PI) * 0.035, 0.0045, 6, 24, i < 10 ? Math.PI * 1.75 : Math.PI * 1.2]} />
          {bone}
        </mesh>
      ))}
      <mesh position={[0, 1.28, 0.085]}>
        <boxGeometry args={[0.025, 0.17, 0.01]} />
        {bone}
      </mesh>
      {/* clavicles, pelvis */}
      {limb([-0.02, 1.42, 0.03], [-0.17, 1.43, 0], 0.008, "clL")}
      {limb([0.02, 1.42, 0.03], [0.17, 1.43, 0], 0.008, "clR")}
      <mesh position={[0, 0.95, 0]} rotation={[Math.PI / 2 - 0.3, 0, 0]} scale={[1.25, 0.8, 1]}>
        <torusGeometry args={[0.09, 0.03, 10, 24]} />
        {bone}
      </mesh>
      {/* arms */}
      {[-1, 1].map((s) => (
        <group key={s}>
          {limb([s * 0.18, 1.42, 0], [s * 0.21, 1.12, 0.01], 0.014, `hu${s}`)}
          {limb([s * 0.21, 1.12, 0.01], [s * 0.23, 0.88, 0.05], 0.011, `fa${s}`)}
          <mesh position={[s * 0.235, 0.83, 0.055]} scale={[0.5, 1, 0.25]}>
            <sphereGeometry args={[0.045, 10, 8]} />
            {bone}
          </mesh>
          {/* legs */}
          {limb([s * 0.09, 0.93, 0], [s * 0.1, 0.5, 0.01], 0.019, `fe${s}`)}
          {limb([s * 0.1, 0.5, 0.01], [s * 0.1, 0.1, -0.005], 0.015, `ti${s}`)}
          <mesh position={[s * 0.1, 0.07, 0.05]} scale={[0.45, 0.25, 1]}>
            <sphereGeometry args={[0.1, 12, 8]} />
            {bone}
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Brain model on a pedestal: two hemispheres with gyri (procedural bumps), cerebellum, brainstem. */
export function BrainModel() {
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.075, 48, 32);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 180) * Math.sin(v.y * 160 + v.z * 90) * Math.sin(v.z * 170);
      v.multiplyScalar(1 + n * 0.035);
      v.y *= 0.82;
      v.z *= 1.25;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.13, 0.15, 0.9, 32]} />
        <Housing color="#e9e6dd" rough={0.6} />
      </mesh>
      <mesh position={[0, 0.91, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.02, 32]} />
        <meshStandardMaterial color="#2a2f36" roughness={0.5} />
      </mesh>
      <group position={[0, 1.02, 0]}>
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={geo} position={[s * 0.04, 0, 0]} scale={[0.55, 1, 1]} castShadow>
            <meshPhysicalMaterial color="#e7a9a0" roughness={0.55} clearcoat={0.3} />
          </mesh>
        ))}
        <mesh position={[0, -0.05, -0.07]} scale={[1.3, 0.7, 0.8]}>
          <sphereGeometry args={[0.035, 20, 14]} />
          <meshPhysicalMaterial color="#d48d86" roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.08, -0.02]} rotation={[0.3, 0, 0]}>
          <cylinderGeometry args={[0.015, 0.012, 0.07, 14]} />
          <meshPhysicalMaterial color="#d9a397" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------- safety & room ---------- */

export function BiohazardBin() {
  return (
    <group>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.15, 0.13, 0.5, 32]} />
        <Housing color="#f2f2ef" rough={0.5} />
      </mesh>
      <mesh position={[0, 0.51, 0]} rotation={[-0.15, 0, 0]}>
        <cylinderGeometry args={[0.155, 0.155, 0.025, 32]} />
        <Housing color="#f2f2ef" rough={0.5} />
      </mesh>
      {/* red liner bag edge */}
      <mesh position={[0, 0.495, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.148, 0.008, 6, 32]} />
        <meshStandardMaterial color="#c8102e" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.02, 0.14]}>
        <boxGeometry args={[0.1, 0.02, 0.06]} />
        <Rubber />
      </mesh>
      <Sign kind="warning" icon="biohazard" title="Biologik chiqindi" w={0.2} h={0.09} position={[0, 0.3, 0.151]} />
    </group>
  );
}

/** Wall rail with lab coats and S/M/L glove dispensers. Origin on the wall, facing +z. */
export function CoatsAndGloves() {
  return (
    <group>
      <mesh position={[0, 1.6, 0.03]}>
        <boxGeometry args={[0.9, 0.04, 0.03]} />
        <Steel />
      </mesh>
      {[-0.3, 0, 0.3].map((x, i) => (
        <group key={x} position={[x, 1.6, 0.07]}>
          <mesh position={[0, -0.02, -0.02]}>
            <cylinderGeometry args={[0.006, 0.006, 0.06, 8]} />
            <Steel />
          </mesh>
          {/* coat: shoulders + body + sleeves */}
          <mesh position={[0, -0.38, 0]} castShadow>
            <boxGeometry args={[0.36, 0.7, 0.06]} />
            <meshStandardMaterial color="#fbfbf8" roughness={0.9} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.19, -0.32, 0]} rotation={[0, 0, s * 0.08]}>
              <boxGeometry args={[0.07, 0.55, 0.06]} />
              <meshStandardMaterial color="#f4f4f0" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, -0.04, 0.032]}>
            <boxGeometry args={[0.12, 0.06, 0.004]} />
            <meshStandardMaterial color={i === 1 ? TEAL : SAGE} roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* glove dispensers */}
      {[
        ["S", "#8b5cf6"],
        ["M", "#3b82f6"],
        ["L", "#14b8a6"],
      ].map(([sz, c], i) => (
        <group key={sz} position={[0.6, 1.25 - i * 0.16, 0.06]}>
          <mesh>
            <boxGeometry args={[0.25, 0.13, 0.1]} />
            <meshStandardMaterial color="#f4f4f2" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.01, 0.051]}>
            <planeGeometry args={[0.2, 0.06]} />
            <meshStandardMaterial color={c} roughness={0.6} />
          </mesh>
          <Label lines={[`Nitril · ${sz}`]} w={0.09} h={0.025} bg="#ffffff" position={[0, -0.04, 0.0505]} />
        </group>
      ))}
    </group>
  );
}

/** Wall shelf with fixed specimens in jars (two shelves). Origin on the wall. */
export function SpecimenShelf({ w = 1.5 }: { w?: number }) {
  const jars = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        x: -w / 2 + 0.08 + (i % 8) * ((w - 0.16) / 7),
        row: Math.floor(i / 8),
        h: 0.12 + ((i * 13) % 4) * 0.025,
        r: 0.035 + ((i * 7) % 3) * 0.008,
        specimen: ["#c2a17a", "#8a6f4e", "#d9b38c", "#6b8f5a", "#b98a6a"][i % 5],
      })),
    [w],
  );
  return (
    <group>
      {[0, 0.32].map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0.11]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.02, 0.22]} />
            <meshStandardMaterial color="#d8d2c2" roughness={0.6} />
          </mesh>
          {[-w / 2 + 0.1, w / 2 - 0.1].map((x) => (
            <mesh key={x} position={[x, y - 0.06, 0.05]}>
              <boxGeometry args={[0.02, 0.1, 0.1]} />
              <Steel />
            </mesh>
          ))}
        </group>
      ))}
      {jars.map((j, i) => (
        <group key={i} position={[j.x, j.row * 0.32 + 0.01, 0.11]}>
          <mesh position={[0, j.h / 2, 0]}>
            <cylinderGeometry args={[j.r, j.r, j.h, 18]} />
            <meshPhysicalMaterial color="#f1e6b8" transparent opacity={0.45} roughness={0.08} depthWrite={false} />
          </mesh>
          <mesh position={[0, j.h * 0.45, 0]} scale={[0.6, 1.1, 0.5]}>
            <sphereGeometry args={[j.r * 0.7, 12, 10]} />
            <meshStandardMaterial color={j.specimen} roughness={0.8} />
          </mesh>
          <mesh position={[0, j.h + 0.008, 0]}>
            <cylinderGeometry args={[j.r * 1.02, j.r * 1.02, 0.016, 18]} />
            <meshStandardMaterial color="#2a2f36" roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
