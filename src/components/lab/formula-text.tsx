import { formulaSegments } from "@/lib/lab/formula";
import type { ParsedEquation, Term } from "@/lib/lab/equation";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { buildMolecule } from "@/lib/lab/molecule";

/** Chemical formula with real sub/superscripts. */
export function F({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className}>
      {formulaSegments(text).map((s, i) =>
        s.t === "sub" ? (
          <sub key={i} className="text-[0.72em]">
            {s.v}
          </sub>
        ) : s.t === "sup" ? (
          <sup key={i} className="text-[0.72em]">
            {s.v}
          </sup>
        ) : (
          <span key={i}>{s.v}</span>
        ),
      )}
    </span>
  );
}

function TermView({ t, showState }: { t: Term; showState: boolean }) {
  return (
    <span className="whitespace-nowrap">
      {t.coef !== 1 && <b className="mr-0.5 text-accent">{Number.isInteger(t.coef) ? t.coef : t.coef.toFixed(2)}</b>}
      <F text={t.formula.text} />
      {showState && t.formula.state && <span className="ml-0.5 text-[0.75em] text-muted">({t.formula.state})</span>}
      {t.formula.mark === "gas" && "↑"}
      {t.formula.mark === "precipitate" && "↓"}
    </span>
  );
}

export function EquationView({ eq, showState = true, className }: { eq: ParsedEquation; showState?: boolean; className?: string }) {
  const join = (ts: Term[]) =>
    ts.map((t, i) => (
      <span key={i}>
        {i > 0 && <span className="mx-1.5 text-muted">+</span>}
        <TermView t={t} showState={showState} />
      </span>
    ));
  const cond = eq.conditions.map((c) => c.formula ?? (c.kind === "heat" ? "t°" : c.kind === "light" ? "hν" : c.kind === "pressure" ? "p" : c.label)).join(", ");
  return (
    <span className={className}>
      {join(eq.reactants)}
      {eq.products.length > 0 && (
        <span className="relative mx-2 inline-flex flex-col items-center align-middle leading-none">
          {cond && <span className="mb-0.5 text-[0.6em] text-muted">{cond}</span>}
          <span>{eq.arrow === "reversible" ? "⇌" : "→"}</span>
        </span>
      )}
      {join(eq.products)}
    </span>
  );
}

/** 2D structural formula projected from the 3D model (drops the flattest axis). */
export function StructuralFormula({ smiles, size = 180 }: { smiles: string; size?: number }) {
  const m = buildMolecule(smiles);
  const axes = [0, 1, 2].map((k) => {
    const vals = m.atoms.map((a) => a.pos[k]);
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    return vals.reduce((s, v) => s + (v - mean) ** 2, 0);
  });
  const drop = axes.indexOf(Math.min(...axes));
  const [ax, ay] = [0, 1, 2].filter((k) => k !== drop);
  const pts = m.atoms.map((a) => [a.pos[ax], -a.pos[ay]] as [number, number]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const h = Math.max(...ys) - Math.min(...ys) || 1;
  const sc = Math.min((size - 40) / w, (size - 40) / h, 46);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const P = pts.map(([x, y]) => [size / 2 + (x - cx) * sc, size / 2 + (y - cy) * sc]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Struktura formula">
      {m.bonds.map((b, i) => {
        const [x1, y1] = P[b.a];
        const [x2, y2] = P[b.b];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const L = Math.hypot(dx, dy) || 1;
        const nx = (-dy / L) * 3.2;
        const ny = (dx / L) * 3.2;
        const lines = b.order === 1 ? [0] : b.order === 2 ? [-0.5, 0.5] : [-1, 0, 1];
        return lines.map((k) => <line key={`${i}-${k}`} x1={x1 + nx * k} y1={y1 + ny * k} x2={x2 + nx * k} y2={y2 + ny * k} stroke="currentColor" strokeWidth={1.6} />);
      })}
      {m.atoms.map((a, i) => (
        <g key={i}>
          <circle cx={P[i][0]} cy={P[i][1]} r={10} fill="var(--color-card)" stroke={BY_SYMBOL[a.el]?.color ?? "currentColor"} strokeWidth={a.el === "H" ? 1 : 2.2} />
          <text x={P[i][0]} y={P[i][1] + 4.5} textAnchor="middle" fontSize={12} fontWeight={700} fill="currentColor">
            {a.el}
          </text>
          {a.charge !== 0 && (
            <text x={P[i][0] + 9} y={P[i][1] - 6} fontSize={9} fill="currentColor">
              {Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ""}
              {a.charge > 0 ? "+" : "−"}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
