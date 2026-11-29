"use client";

/*
 * Structural (skeletal) formula drawn from the PubChem 2D depiction coordinates.
 * Conventions: carbon atoms are vertices without labels, hydrogens on carbon are implicit,
 * heteroatoms show their attached hydrogens (OH, NH₂), charges as superscripts, double/triple
 * bonds as parallel lines, aromatic bonds keep their Kekulé order (as PubChem draws them).
 */

import { useMemo } from "react";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { adjacency, type Structure } from "@/lib/lab/chem/structure";

export default function Structure2D({ s, highlight, onAtom, dark }: { s: Structure; highlight?: number; onAtom?: (i: number) => void; dark?: boolean }) {
  const model = useMemo(() => {
    const adj = adjacency(s);
    const hidden = new Set<number>();
    const hCount = s.atoms.map(() => 0);
    s.atoms.forEach((a, i) => {
      if (a.el !== "H") return;
      const n = adj[i];
      if (n.length === 1 && s.atoms[n[0]].el !== "H") {
        hidden.add(i);
        hCount[n[0]]++;
      }
    });
    const vis = s.atoms.filter((a) => !hidden.has(a.i));
    const xs = vis.map((a) => a.x);
    const ys = vis.map((a) => a.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY, 1);
    const scale = 40; // px per depiction unit (PubChem bond ≈ 1 unit)
    const pad = 34;
    const W = (maxX - minX) * scale + pad * 2;
    const H = (maxY - minY) * scale + pad * 2;
    const P = (i: number) => ({ x: (s.atoms[i].x - minX) * scale + pad, y: (maxY - s.atoms[i].y) * scale + pad });
    const labelled = (i: number) => {
      const a = s.atoms[i];
      if (hidden.has(i)) return false;
      if (a.el !== "C") return true;
      return a.charge !== 0 || adj[i].filter((j) => !hidden.has(j)).length === 0;
    };
    return { adj, hidden, hCount, W, H, P, labelled, span };
  }, [s]);

  const { hidden, hCount, W, H, P, labelled } = model;
  const ink = dark ? "#e5e7eb" : "#111827";
  const shrink = 9;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Struktura formulasi">
      {s.bonds.map((b, k) => {
        if (hidden.has(b.a) || hidden.has(b.b)) return null;
        let p1 = P(b.a);
        let p2 = P(b.b);
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const L = Math.hypot(dx, dy) || 1;
        const ux = dx / L;
        const uy = dy / L;
        // pull bond ends back from labelled atoms
        if (labelled(b.a)) p1 = { x: p1.x + ux * shrink, y: p1.y + uy * shrink };
        if (labelled(b.b)) p2 = { x: p2.x - ux * shrink, y: p2.y - uy * shrink };
        const nx = -uy * 3.4;
        const ny = ux * 3.4;
        const offs = b.order === 2 ? [-1, 1] : b.order === 3 ? [-1.6, 0, 1.6] : [0];
        return (
          <g key={k} stroke={ink} strokeWidth={1.7} strokeLinecap="round">
            {offs.map((o) => (
              <line key={o} x1={p1.x + nx * o} y1={p1.y + ny * o} x2={p2.x + nx * o} y2={p2.y + ny * o} />
            ))}
          </g>
        );
      })}
      {s.atoms.map((a, i) => {
        if (!labelled(i)) {
          return highlight === i ? <circle key={i} cx={P(i).x} cy={P(i).y} r={7} fill="#ffb020" opacity={0.45} /> : null;
        }
        const p = P(i);
        const h = hCount[i];
        const color = a.el === "C" ? ink : (BY_SYMBOL[a.el]?.color ?? ink);
        const text = `${a.el}${h ? "H" : ""}`;
        return (
          <g key={i} onClick={() => onAtom?.(i)} className={onAtom ? "cursor-pointer" : undefined}>
            <circle cx={p.x} cy={p.y} r={10} fill={highlight === i ? "#ffb020" : dark ? "#0a1018" : "#ffffff"} opacity={highlight === i ? 0.55 : 1} />
            <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill={a.el === "H" ? ink : color} style={{ paintOrder: "stroke", stroke: dark ? "#0a1018" : "#fff", strokeWidth: 0.6 }}>
              {text}
              {h > 1 && (
                <tspan fontSize={10} dy={4}>
                  {h}
                </tspan>
              )}
              {a.charge !== 0 && (
                <tspan fontSize={10} dy={h > 1 ? -12 : -8}>
                  {Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ""}
                  {a.charge > 0 ? "+" : "−"}
                </tspan>
              )}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
