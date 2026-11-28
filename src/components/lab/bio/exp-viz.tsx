"use client";

/*
 * 2D visualisations of the biology experiments. Each one is driven only by the model result and the
 * playback progress p ∈ [0, 1] (and playback seconds t for continuous motion), so scrubbing is exact.
 */

import { useMemo } from "react";
import { rng } from "@/lib/lab/bio/microscope";
import { MEIOSIS_STAGES, MITOSIS_STAGES, sampleAt, stageAt, type ExpResult } from "@/lib/lab/bio/experiments";

export interface VizProps {
  id: string;
  result: ExpResult;
  params: Record<string, number>;
  p: number;
  t: number;
  duration: number;
}

const box = "h-full w-full";

export function ExperimentViz(props: VizProps) {
  switch (props.id) {
    case "osmosis":
      return <OsmosisViz {...props} />;
    case "diffusion":
      return <DiffusionViz {...props} />;
    case "photosynthesis":
      return <PhotoViz {...props} />;
    case "respiration":
      return <RespirationViz {...props} />;
    case "mitosis":
      return <DivisionViz {...props} meiosis={false} />;
    case "meiosis":
      return <DivisionViz {...props} meiosis />;
    case "dna-replication":
      return <ReplicationViz {...props} />;
    case "selection":
      return <SelectionViz {...props} />;
    case "enzyme":
      return <EnzymeViz {...props} />;
    case "circulation":
      return <CirculationViz {...props} />;
    case "transport":
      return <TransportViz {...props} />;
    default:
      return null;
  }
}

/* ---------- osmosis ---------- */
function OsmosisViz({ result, p, duration, params }: VizProps) {
  const v = result.viz as { pts: [number, number][]; plant: boolean; lysedAt: number | null; tonic: string };
  const x = p * duration;
  const V = sampleAt(v.pts, x);
  const lysed = v.lysedAt !== null && x >= v.lysedAt;
  const r = 46 * Math.cbrt(V);
  const prevV = sampleAt(v.pts, Math.max(0, x - 2));
  const dir = V - prevV;
  const tint = Math.min(0.55, params.outside / 4);
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Osmos: hujayra eritmada">
      <rect x="40" y="20" width="240" height="185" rx="10" fill={`rgba(120,170,230,${0.18 + tint})`} stroke="var(--color-muted)" />
      <text x="50" y="38" fontSize="11" fill="var(--color-ink-2)">
        Tashqi eritma: {params.outside.toFixed(2).replace(".", ",")} % NaCl ({v.tonic})
      </text>
      {v.plant ? (
        <g transform="translate(160 118)">
          <rect x={-66} y={-46} width={132} height={92} rx={8} fill="none" stroke="#7a9a3a" strokeWidth={6} />
          <rect x={-60 * Math.min(1, V)} y={-40 * Math.min(1, V)} width={120 * Math.min(1, V)} height={80 * Math.min(1, V)} rx={10} fill="#b7e4a0" stroke="#3f7d20" />
          <ellipse cx={0} cy={0} rx={38 * V} ry={24 * V} fill="#a9d8f5" opacity={0.8} />
        </g>
      ) : lysed ? (
        <g transform="translate(160 118)">
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${Math.cos(i) * 40} ${Math.sin(i) * 40} q 10 -8 18 4`} stroke="#c0392b" strokeWidth={4} fill="none" opacity={0.7} />
          ))}
          <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#c0392b">
            Gemoliz
          </text>
        </g>
      ) : (
        <g transform="translate(160 118)">
          <ellipse rx={r * 1.1} ry={r * (V < 0.95 ? 0.75 : 0.9)} fill="#e05a5a" stroke="#a5302f" strokeWidth={2} />
          {V >= 0.95 && <ellipse rx={r * 0.45} ry={r * 0.32} fill="#f0a0a0" />}
          {V < 0.95 &&
            Array.from({ length: 12 }, (_, i) => (
              <circle key={i} cx={Math.cos((i / 12) * 6.28) * r * 1.1} cy={Math.sin((i / 12) * 6.28) * r * 0.75} r={4} fill="#a5302f" />
            ))}
        </g>
      )}
      {Math.abs(dir) > 0.002 && !lysed && (
        <g fontSize="22" fill="#2563eb">
          <text x={dir > 0 ? 70 : 92} y="125">
            {dir > 0 ? "→ H₂O" : "← H₂O"}
          </text>
          <text x={dir > 0 ? 212 : 196} y="125">
            {dir > 0 ? "H₂O ←" : "H₂O →"}
          </text>
        </g>
      )}
      <text x="160" y="198" textAnchor="middle" fontSize="11" fill="var(--color-ink-2)">
        V/V₀ = {lysed ? "—" : V.toFixed(2).replace(".", ",")}
      </text>
    </svg>
  );
}

/* ---------- diffusion ---------- */
function DiffusionViz({ result, p, duration }: VizProps) {
  const D = (result.viz as { D: number }).D;
  const dirs = useMemo(() => {
    const r = rng(17);
    return Array.from({ length: 220 }, () => {
      // Box–Muller gaussian
      const u = Math.max(1e-6, r());
      const w = r();
      const m = Math.sqrt(-2 * Math.log(u));
      return [m * Math.cos(2 * Math.PI * w), m * Math.sin(2 * Math.PI * w)];
    });
  }, []);
  const t = p * duration;
  const sigmaMm = Math.sqrt(2 * D * Math.max(t, 1)) * 1000;
  const viewMm = 8; // box width
  const px = (mm: number) => (mm / viewMm) * 280;
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Diffuziya">
      <rect x="20" y="10" width="280" height="200" rx="8" fill="#eaf4fb" stroke="var(--color-muted)" />
      {dirs.map(([a, b], i) => {
        const x = 160 + a * px(sigmaMm) * 0.7;
        const y = 110 + b * px(sigmaMm) * 0.7;
        if (x < 22 || x > 298 || y < 12 || y > 208) return null;
        return <circle key={i} cx={x} cy={y} r={2.2} fill="#7c3aed" opacity={0.75} />;
      })}
      <line x1="30" x2={30 + px(1)} y1="200" y2="200" stroke="var(--color-ink)" strokeWidth={2} />
      <text x={30 + px(1) / 2} y="196" fontSize="9" textAnchor="middle" fill="var(--color-ink)">
        1 mm
      </text>
      <text x="290" y="26" fontSize="10" textAnchor="end" fill="var(--color-ink-2)">
        t = {Math.round(t)} s
      </text>
    </svg>
  );
}

/* ---------- photosynthesis ---------- */
function PhotoViz({ result, params, t }: VizProps) {
  const rate = (result.viz as { rate: number }).rate;
  const bubbles = Math.min(24, Math.round(rate / 2));
  const glow = params.light / 1500;
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Elodeya fotosintezi">
      <circle cx="60" cy="50" r="22" fill={`rgba(255,214,90,${0.25 + glow * 0.75})`} />
      <path d="M40 30 L80 30 L70 52 L50 52 Z" fill="#374151" />
      {glow > 0.02 && <path d="M60 60 L120 140 L20 140 Z" fill={`rgba(255,230,120,${glow * 0.25})`} />}
      <rect x="140" y="20" width="70" height="185" rx="30" fill="rgba(170,215,240,0.35)" stroke="var(--color-muted)" />
      <rect x="143" y="45" width="64" height="157" rx="28" fill={`rgba(120,190,230,${0.25 + params.co2 / 400})`} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M175 ${195 - i * 22} q ${i % 2 ? 22 : -22} -8 ${i % 2 ? 28 : -28} -2`} stroke="#2f8a2f" strokeWidth={5} fill="none" strokeLinecap="round" />
      ))}
      <line x1="175" y1="198" x2="175" y2="70" stroke="#2f6f2f" strokeWidth={4} />
      {Array.from({ length: bubbles }, (_, i) => {
        const ph = (t * (0.35 + (i % 5) * 0.06) + i * 0.137) % 1;
        return <circle key={i} cx={175 + Math.sin(i * 3 + t * 2) * 6} cy={185 - ph * 135} r={2.5 + (i % 3)} opacity={0.9} fill="white" stroke="#93c5fd" />;
      })}
      <text x="230" y="60" fontSize="11" fill="var(--color-ink-2)">
        O₂ pufakchalari
      </text>
      <text x="230" y="76" fontSize="13" fontWeight="700" fill="var(--color-ink)">
        {rate.toFixed(1).replace(".", ",")} /min
      </text>
      <text x="230" y="110" fontSize="10" fill="var(--color-ink-2)">
        Harorat: {params.temp} °C
      </text>
    </svg>
  );
}

/* ---------- respiration ---------- */
function RespirationViz({ result, p, duration, params }: VizProps) {
  const v = result.viz as { pts: [number, number][]; co2Max: number };
  const co2 = sampleAt(v.pts, p * duration);
  const r = 10 + Math.sqrt(co2) * 2.2;
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Achitqi bijg‘ishi">
      <path d="M130 200 L190 200 L178 120 L178 70 L142 70 L142 120 Z" fill="rgba(200,225,240,0.5)" stroke="var(--color-muted)" />
      <path d="M134 196 L186 196 L176 135 L144 135 Z" fill="#f2d7a0" />
      {Array.from({ length: Math.min(18, Math.round(co2 / 25) + (co2 > 0 ? 3 : 0)) }, (_, i) => (
        <circle key={i} cx={146 + ((i * 37) % 30)} cy={190 - ((i * 53 + p * 600) % 55)} r={2} fill="white" stroke="#d4a64a" />
      ))}
      <ellipse cx="160" cy={70 - r * 0.9} rx={Math.min(70, r)} ry={Math.min(80, r * 1.15)} fill="#e85d75" opacity={0.85} />
      <rect x="150" y="62" width="20" height="10" fill="#c0405a" />
      <text x="230" y="120" fontSize="11" fill="var(--color-ink-2)">
        CO₂: {Math.round(co2)} mL
      </text>
      <text x="230" y="136" fontSize="10" fill="var(--color-ink-2)">
        {params.temp} °C, {params.glucose} % glyukoza
      </text>
    </svg>
  );
}

/* ---------- mitosis / meiosis ---------- */
const PAIR_COLORS = [
  ["#2563eb", "#dc2626"],
  ["#0891b2", "#db2777"],
  ["#4f46e5", "#ea580c"],
  ["#0d9488", "#b91c1c"],
];

function Chromosome({ x, y, len, color, color2, double, rot = 0 }: { x: number; y: number; len: number; color: string; color2?: string; double: boolean; rot?: number }) {
  const half = len / 2;
  const seg = (dx: number) => (
    <g>
      <line x1={dx} y1={-half} x2={dx} y2={0} stroke={color} strokeWidth={4} strokeLinecap="round" />
      <line x1={dx} y1={0} x2={dx} y2={half} stroke={color2 ?? color} strokeWidth={4} strokeLinecap="round" />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {double ? (
        <>
          {seg(-2.5)}
          {seg(2.5)}
          <circle r={2.6} fill="#111827" />
        </>
      ) : (
        <>
          {seg(0)}
          <circle r={2} fill="#111827" />
        </>
      )}
    </g>
  );
}

function DivisionViz({ params, p, meiosis }: VizProps & { meiosis: boolean }) {
  const n2 = params.n2;
  const n = n2 / 2;
  const cross = params.cross === 1;
  const stages = meiosis ? MEIOSIS_STAGES : MITOSIS_STAGES;
  const st = stageAt(stages, p);
  const k = Math.min(1, Math.max(0, (p - st.t0) / (st.t1 - st.t0)));
  const len = 22;
  const chrom: React.ReactNode[] = [];
  const cells: { cx: number; cy: number; rx: number; ry: number }[] = [];
  const nucleus: { cx: number; cy: number; r: number }[] = [];
  const spindle: [number, number][] = [];
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const col = (i: number, homolog: 0 | 1) => PAIR_COLORS[i % 4][homolog];

  if (!meiosis) {
    const id = st.id;
    if (id === "cytokinesis" || (id === "telophase" && k > 0.6)) {
      cells.push({ cx: 95, cy: 110, rx: 62, ry: 60 }, { cx: 225, cy: 110, rx: 62, ry: 60 });
    } else cells.push({ cx: 160, cy: 110, rx: id === "telophase" || id === "anaphase" ? 120 : 95, ry: id === "telophase" ? 70 - 20 * k : 85 });
    for (let i = 0; i < n2; i++) {
      const pair = Math.floor(i / 2);
      const hom = (i % 2) as 0 | 1;
      const c = col(pair, hom);
      if (["g1", "s", "g2"].includes(id)) {
        const a = (i / n2) * 6.28;
        chrom.push(<Chromosome key={i} x={160 + Math.cos(a) * 22} y={110 + Math.sin(a) * 22} len={len * 0.8} color={c} double={id === "g2" || (id === "s" && k > 0.5)} rot={i * 47} />);
      } else if (id === "prophase") {
        const a = (i / n2) * 6.28;
        chrom.push(<Chromosome key={i} x={160 + Math.cos(a) * 30} y={110 + Math.sin(a) * 30} len={len} color={c} double rot={i * 40} />);
      } else if (id === "metaphase") {
        chrom.push(<Chromosome key={i} x={160} y={110 + (i - (n2 - 1) / 2) * 16} len={len} color={c} double rot={90} />);
      } else {
        const y = 110 + (i - (n2 - 1) / 2) * 13;
        const sep = id === "anaphase" ? k : 1;
        const tx = id === "anaphase" ? lerp(8, 80, sep) : id === "telophase" ? lerp(80, 65, k) : 65;
        const bx = id === "cytokinesis" || (id === "telophase" && k > 0.6) ? 0 : 0;
        chrom.push(<Chromosome key={`${i}a`} x={160 - tx - bx} y={y} len={len * 0.9} color={c} double={false} rot={90} />);
        chrom.push(<Chromosome key={`${i}b`} x={160 + tx + bx} y={y} len={len * 0.9} color={c} double={false} rot={90} />);
      }
    }
    if (["g1", "s", "g2"].includes(id)) nucleus.push({ cx: 160, cy: 110, r: 44 });
    if (id === "prophase") nucleus.push({ cx: 160, cy: 110, r: 52 * (1 - k * 0.3) });
    if (id === "telophase" || id === "cytokinesis") nucleus.push({ cx: 95, cy: 110, r: 34 }, { cx: 225, cy: 110, r: 34 });
    if (["metaphase", "anaphase"].includes(id)) for (let i = 0; i < 7; i++) spindle.push([160, 40 + i * 23]);
  } else {
    const id = st.id;
    const twoCells = ["telophase1", "prophase2", "metaphase2", "anaphase2"].includes(id) || id === "telophase2";
    const four = id === "telophase2" && k > 0.5;
    if (four) [55, 125, 195, 265].forEach((cx) => cells.push({ cx, cy: 110, rx: 33, ry: 50 }));
    else if (twoCells && !(id === "telophase1" && k < 0.5)) cells.push({ cx: 95, cy: 110, rx: 62, ry: 75 }, { cx: 225, cy: 110, rx: 62, ry: 75 });
    else cells.push({ cx: 160, cy: 110, rx: id === "anaphase1" || id === "telophase1" ? 125 : 95, ry: 85 });
    for (let i = 0; i < n; i++) {
      const y = 110 + (i - (n - 1) / 2) * 24;
      const [cA, cB] = PAIR_COLORS[i % 4];
      const crossed = cross && !["s"].includes(id) && !(id === "prophase1" && k < 0.5);
      // after crossing over, one chromatid of each homolog carries a segment of the other
      if (id === "s") {
        const a = (i / n) * 6.28;
        chrom.push(<Chromosome key={`${i}a`} x={160 + Math.cos(a) * 24} y={110 + Math.sin(a) * 24} len={len * 0.8} color={cA} double={k > 0.5} rot={i * 50} />);
        chrom.push(<Chromosome key={`${i}b`} x={160 + Math.cos(a + 0.6) * 30} y={110 + Math.sin(a + 0.6) * 30} len={len * 0.8} color={cB} double={k > 0.5} rot={i * 70} />);
      } else if (id === "prophase1" || id === "metaphase1") {
        const x = id === "metaphase1" ? 160 : 150 + (i % 2) * 20;
        chrom.push(<Chromosome key={`${i}a`} x={x - 7} y={y} len={len} color={cA} color2={crossed ? cB : cA} double rot={id === "metaphase1" ? 90 : 0} />);
        chrom.push(<Chromosome key={`${i}b`} x={x + 7} y={y} len={len} color={cB} color2={crossed ? cA : cB} double rot={id === "metaphase1" ? 90 : 0} />);
      } else if (id === "anaphase1" || id === "telophase1") {
        const tx = id === "anaphase1" ? lerp(8, 70, k) : 70;
        const left = i % 2 === 0 ? cA : cB; // independent assortment
        const right = i % 2 === 0 ? cB : cA;
        chrom.push(<Chromosome key={`${i}a`} x={160 - tx - (id === "telophase1" && k > 0.5 ? -5 : 0)} y={y} len={len} color={left} color2={crossed ? right : left} double rot={90} />);
        chrom.push(<Chromosome key={`${i}b`} x={160 + tx} y={y} len={len} color={right} color2={crossed ? left : right} double rot={90} />);
      } else {
        const left = i % 2 === 0 ? cA : cB;
        const right = i % 2 === 0 ? cB : cA;
        const sides: [number, string, string][] = [
          [95, left, crossed ? right : left],
          [225, right, crossed ? left : right],
        ];
        sides.forEach(([cx, c1, c2], si) => {
          if (id === "prophase2" || id === "metaphase2") {
            chrom.push(<Chromosome key={`${i}${si}`} x={cx} y={y} len={len} color={c1} color2={c2} double rot={90} />);
          } else {
            const sep = id === "anaphase2" ? k : 1;
            const off = four ? 35 : lerp(6, 35, sep);
            chrom.push(<Chromosome key={`${i}${si}l`} x={cx - off} y={y} len={len * 0.9} color={c1} double={false} rot={90} />);
            chrom.push(<Chromosome key={`${i}${si}r`} x={cx + off} y={y} len={len * 0.9} color={c2} double={false} rot={90} />);
          }
        });
      }
    }
    if (id === "s") nucleus.push({ cx: 160, cy: 110, r: 46 });
  }

  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label={st.uz}>
      {cells.map((c, i) => (
        <ellipse key={i} cx={c.cx} cy={c.cy} rx={c.rx} ry={c.ry} fill="#fdf2e9" stroke="#c08457" strokeWidth={2} />
      ))}
      {nucleus.map((c, i) => (
        <circle key={i} cx={c.cx} cy={c.cy} r={c.r} fill="#ede4ff" stroke="#8b6fd6" strokeDasharray="4 3" />
      ))}
      {spindle.map(([x, y], i) => (
        <g key={i} stroke="#94a3b8" strokeWidth={0.8}>
          <line x1={60} y1={110} x2={x} y2={y} />
          <line x1={260} y1={110} x2={x} y2={y} />
        </g>
      ))}
      {chrom}
      <text x="160" y="214" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-ink)">
        {st.uz}
      </text>
    </svg>
  );
}

/* ---------- DNA replication (Meselson–Stahl tubes) ---------- */
function ReplicationViz({ params, p }: VizProps) {
  const g = params.gen;
  const shown = Math.min(g, Math.floor(p * (g + 1) + 1e-9));
  const bands = (n: number) => {
    if (n === 0) return [{ y: 150, w: 1, label: "og‘ir" }];
    if (n === 1) return [{ y: 120, w: 1, label: "gibrid" }];
    return [
      { y: 120, w: 2 / 2 ** n, label: "gibrid" },
      { y: 90, w: 1 - 2 / 2 ** n, label: "yengil" },
    ];
  };
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Meselson–Stal sentrifuga naychalari">
      <text x="10" y="18" fontSize="10" fill="var(--color-ink-2)">
        CsCl gradientidagi DNK chiziqlari (zichlik pastga ortadi)
      </text>
      {Array.from({ length: g + 1 }, (_, n) => {
        const x = 20 + n * (280 / Math.max(1, g + 1));
        const on = n <= shown;
        return (
          <g key={n} opacity={on ? 1 : 0.25}>
            <rect x={x} y={40} width={36} height={150} rx={14} fill="rgba(200,225,240,0.5)" stroke="var(--color-muted)" />
            {on &&
              bands(n).map((b) => (
                <rect key={b.label} x={x + 4} y={b.y} width={28} height={4 + b.w * 6} rx={2} fill="#7c3aed" opacity={0.35 + b.w * 0.65} />
              ))}
            <text x={x + 18} y={206} textAnchor="middle" fontSize="10" fill="var(--color-ink)">
              {n}-avlod
            </text>
          </g>
        );
      })}
      <text x="306" y="96" fontSize="9" textAnchor="end" fill="var(--color-muted)">
        ¹⁴N/¹⁴N
      </text>
      <text x="306" y="126" fontSize="9" textAnchor="end" fill="var(--color-muted)">
        ¹⁵N/¹⁴N
      </text>
      <text x="306" y="156" fontSize="9" textAnchor="end" fill="var(--color-muted)">
        ¹⁵N/¹⁵N
      </text>
    </svg>
  );
}

/* ---------- natural selection ---------- */
function SelectionViz({ result, params, p, duration }: VizProps) {
  const res = (result.viz as { res: { dark: number }[] }).res;
  const gen = Math.round(p * duration);
  const dark = res[Math.min(res.length - 1, gen)].dark;
  const moths = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: 40 }, (_, i) => ({ x: 30 + r() * 260, y: 30 + r() * 150, rot: r() * 60 - 30, rank: (i * 0.618) % 1 }));
  }, []);
  const bark = Math.round(220 - params.bark * 1.7);
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Qayin kapalaklari po‘stloqda">
      <rect x="10" y="10" width="300" height="180" rx="8" fill={`rgb(${bark},${bark - 6},${bark - 14})`} />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${20 + i * 33} 12 q 8 60 -4 120 t 6 56`} stroke={`rgba(0,0,0,${0.12 + params.bark / 600})`} strokeWidth={3} fill="none" />
      ))}
      {moths.map((m, i) => {
        const isDark = m.rank < dark;
        return (
          <g key={i} transform={`translate(${m.x} ${m.y}) rotate(${m.rot})`}>
            <path d="M0 0 C -14 -10 -18 6 -2 4 Z M0 0 C 14 -10 18 6 2 4 Z" fill={isDark ? "#1f2937" : "#e8e2d0"} stroke={isDark ? "#000" : "#9ca3af"} strokeWidth={0.6} />
            <rect x={-1} y={-4} width={2} height={9} fill={isDark ? "#000" : "#6b7280"} />
          </g>
        );
      })}
      <text x="160" y="208" textAnchor="middle" fontSize="11" fill="var(--color-ink)">
        {gen}-avlod · qoramtir kapalaklar {Math.round(dark * 100)} %
      </text>
    </svg>
  );
}

/* ---------- enzyme ---------- */
function EnzymeViz({ result, params, t }: VizProps) {
  const rate = (result.viz as { rate: number }).rate;
  const denatured = params.temp > 55;
  const bound = (t * (rate / 25)) % 1;
  const products = Math.floor(t * (rate / 25));
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Ferment va substrat">
      <g transform="translate(150 110)">
        {denatured ? (
          <path d="M-50 -10 C -30 -60 30 -50 40 -20 C 60 20 10 50 -20 40 C -60 30 -70 10 -50 -10 Z" fill="#94a3b8" />
        ) : (
          <path d="M0 -50 A 50 50 0 1 1 -1 -50 Z M0 0 L 40 -25 L 40 25 Z" fill="#60a5fa" fillRule="evenodd" />
        )}
        <text x="-15" y="5" fontSize="11" fill="white" fontWeight="700">
          E
        </text>
        {!denatured && rate > 1 && <circle cx={lerpN(110, 30, bound < 0.5 ? bound * 2 : 1)} cy={0} r={11} fill={bound < 0.6 ? "#f59e0b" : "#22c55e"} />}
      </g>
      {Array.from({ length: Math.min(10, Math.round(params.s)) }, (_, i) => (
        <circle key={i} cx={260 + (i % 3) * 16} cy={40 + Math.floor(i / 3) * 22} r={7} fill="#f59e0b" />
      ))}
      <text x="20" y="200" fontSize="11" fill="var(--color-ink-2)">
        Mahsulot molekulalari: {products} · tezlik {rate.toFixed(0)} % Vmax {denatured ? "· ferment denaturatsiyalangan" : ""}
      </text>
    </svg>
  );
}
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;

/* ---------- circulation ---------- */
function CirculationViz({ params, t, result }: VizProps) {
  const co = (result.viz as { co: number }).co;
  const beat = (t * params.hr) / 60;
  const pulse = 1 + 0.06 * Math.max(0, Math.sin(beat * Math.PI * 2));
  const speed = co / 5;
  const loop = (cx: number, cy: number, rx: number, ry: number, phase: number, n: number, color: string) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i / n + t * 0.12 * speed + phase) % 1) * Math.PI * 2;
      return <circle key={i} cx={cx + Math.cos(a) * rx} cy={cy + Math.sin(a) * ry} r={3} fill={Math.sin(a) < 0 ? color : "#3a6fd6"} />;
    });
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Qon aylanish doiralari">
      <ellipse cx="160" cy="55" rx="90" ry="38" fill="none" stroke="#f4a6b4" strokeWidth={10} opacity={0.5} />
      <ellipse cx="160" cy="150" rx="130" ry="55" fill="none" stroke="#d62839" strokeWidth={10} opacity={0.25} />
      {loop(160, 55, 90, 38, 0, 14, "#d62839")}
      {loop(160, 150, 130, 55, 0.3, 22, "#d62839")}
      <g transform={`translate(160 100) scale(${pulse})`}>
        <path d="M0 30 C -60 -10 -30 -50 0 -20 C 30 -50 60 -10 0 30 Z" fill="#c1121f" />
        <line x1="0" y1="-25" x2="0" y2="25" stroke="#7f0b14" strokeWidth={2} />
      </g>
      <text x="160" y="16" textAnchor="middle" fontSize="10" fill="var(--color-ink-2)">
        Kichik doira (o‘pka)
      </text>
      <text x="160" y="214" textAnchor="middle" fontSize="10" fill="var(--color-ink-2)">
        Katta doira (tana) · {co.toFixed(1).replace(".", ",")} L/min
      </text>
    </svg>
  );
}

/* ---------- membrane transport ---------- */
function TransportViz({ result, p, duration, t }: VizProps) {
  const v = result.viz as { out: number; atp: number; carriers: number };
  const x = p * duration;
  const ch = result.charts[0].series;
  const ins = [0, 1, 2].map((i) => sampleAt(ch[i].points, x));
  const lanes = ["Oddiy diffuziya", "Tashuvchi oqsil", "Nasos (ATF)"];
  return (
    <svg viewBox="0 0 320 220" className={box} role="img" aria-label="Membrana orqali transport">
      <text x="10" y="14" fontSize="10" fill="var(--color-ink-2)">
        Tashqarida
      </text>
      <text x="10" y="214" fontSize="10" fill="var(--color-ink-2)">
        Hujayra ichida
      </text>
      <rect x="0" y="98" width="320" height="24" fill="#fde68a" />
      {Array.from({ length: 32 }, (_, i) => (
        <circle key={i} cx={5 + i * 10} cy={100} r={4} fill="#f59e0b" />
      ))}
      {Array.from({ length: 32 }, (_, i) => (
        <circle key={`b${i}`} cx={5 + i * 10} cy={120} r={4} fill="#f59e0b" />
      ))}
      {lanes.map((l, k) => {
        const cx = 60 + k * 100;
        const flux = k === 0 ? 0.3 : k === 1 ? (v.carriers > 0 ? 0.8 : 0) : v.atp > 0 ? 0.7 : 0;
        const outsideN = Math.round(v.out / 10);
        const insideN = Math.min(14, Math.round(ins[k] / 8));
        return (
          <g key={l}>
            {k === 1 && <rect x={cx - 9} y={94} width={18} height={32} rx={6} fill="#22c55e" />}
            {k === 2 && <rect x={cx - 10} y={92} width={20} height={36} rx={4} fill="#ef4444" />}
            {Array.from({ length: outsideN }, (_, i) => (
              <circle key={`o${i}`} cx={cx - 30 + (i % 5) * 15} cy={30 + Math.floor(i / 5) * 14} r={3.5} fill="#7c3aed" />
            ))}
            {Array.from({ length: insideN }, (_, i) => (
              <circle key={`i${i}`} cx={cx - 30 + (i % 5) * 15} cy={150 + Math.floor(i / 5) * 14} r={3.5} fill="#7c3aed" />
            ))}
            {flux > 0 && <circle cx={cx} cy={60 + ((t * flux * 0.8 + k * 0.3) % 1) * 90} r={3.5} fill="#7c3aed" stroke="white" />}
            <text x={cx} y={198} textAnchor="middle" fontSize="9" fill="var(--color-ink)">
              {l}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
