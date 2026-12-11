"use client";

/* MOLECULAR STUDIO — build molecules atom by atom, from SMILES or presets; inspect, measure, compare. */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BY_SYMBOL, CATEGORY_UZ } from "@/lib/lab/elements";
import {
  addAtom,
  angle,
  atomStatus,
  dihedral,
  distance,
  fillHydrogens,
  findBond,
  formula,
  fromProject,
  fromSmiles,
  functionalGroups,
  geometryError,
  geometryOf,
  hybridization,
  lonePairs,
  molarMass,
  neighbors,
  optimizeGeometry,
  presetsForFormula,
  PRESETS,
  removeAtom,
  removeHydrogens,
  setBond,
  steric,
  STUDIO_ELEMENTS,
  toProject,
  toSmiles,
  validate,
  counts,
  type BondOrder,
  type SMol,
  type Vec,
} from "@/lib/lab/molstudio";
import { cx } from "@/lib/format-utils";
import { detectDevice, QUALITY, type DeviceInfo, type Quality } from "../lab-runtime";
import type { StudioView } from "./studio-canvas";
import "../lab.css";

const StudioCanvas = dynamic(() => import("./studio-canvas"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-muted">3D ish maydoni yuklanmoqda…</div> });

type Tool = "atom" | "bond" | "select" | "erase";
const EMPTY: SMol = { atoms: [], bonds: [] };
const PROJECTS_KEY = "mm-studio-projects";
const fmt = (x: number, d = 2) => x.toFixed(d).replace(".", ",");

const read = <T,>(k: string, f: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : f;
  } catch {
    return f;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* ignore */
  }
};

export default function MolecularStudio({ seed, embedded = false }: { seed?: { mol: SMol; name: string }; embedded?: boolean }) {
  const [mol, setMol] = useState<SMol>(() => seed?.mol ?? fromSmiles("CCO"));
  const [history, setHistory] = useState<{ past: SMol[]; future: SMol[] }>({ past: [], future: [] });
  const [tool, setTool] = useState<Tool>("atom");
  const [element, setElement] = useState("C");
  const [order, setOrder] = useState<BondOrder>(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [view, setView] = useState<StudioView | "2d">("ball");
  const [labels, setLabels] = useState(false);
  const [smiles, setSmiles] = useState(seed ? "" : "CCO");
  const [formulaQuery, setFormulaQuery] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [name, setName] = useState(seed?.name ?? "Etanol");
  const [compare, setCompare] = useState<SMol | null>(null);
  const [compareName, setCompareName] = useState("");
  const [projects, setProjects] = useState<{ name: string; smiles: string; at: number }[]>([]);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [quality, setQuality] = useState<Quality>("medium");
  const [dark, setDark] = useState(false);
  const [reset, setReset] = useState(0);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const d = detectDevice();
    const s = read<{ quality?: Quality; dark?: boolean }>("mm-lab-settings", {});
    /* eslint-disable react-hooks/set-state-in-effect -- one-time client-only initialisation */
    setDevice(d);
    setQuality(s.quality ?? d.recommended);
    setDark(s.dark ?? false);
    setProjects(read(PROJECTS_KEY, []));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const commit = (next: SMol, note?: string) => {
    setHistory((h) => ({ past: [...h.past, mol].slice(-60), future: [] }));
    setMol(next);
    if (note) setMsg({ tone: "ok", text: note });
  };
  const undo = () => {
    const prev = history.past[history.past.length - 1];
    if (!prev) return;
    setHistory((h) => ({ past: h.past.slice(0, -1), future: [mol, ...h.future] }));
    setMol(prev);
    setSelected([]);
  };
  const redo = () => {
    const next = history.future[0];
    if (!next) return;
    setHistory((h) => ({ past: [...h.past, mol], future: h.future.slice(1) }));
    setMol(next);
  };

  const v = useMemo(() => validate(mol), [mol]);
  const problems = useMemo(() => new Set([...v.over, ...v.incomplete].map((s) => s.id)), [v]);
  const groups = useMemo(() => functionalGroups(mol), [mol]);
  const geomErr = useMemo(() => (mol.atoms.length > 1 ? geometryError(mol) : null), [mol]);
  const smilesOut = useMemo(() => {
    try {
      return toSmiles(mol);
    } catch {
      return "";
    }
  }, [mol]);

  const onAtom = (id: number) => {
    setMsg(null);
    if (tool === "erase") {
      commit(removeAtom(mol, id));
      setSelected([]);
      return;
    }
    if (tool === "bond") {
      if (!selected.length) return setSelected([id]);
      const first = selected[0];
      if (first === id) return setSelected([]);
      const existing = findBond(mol, first, id);
      commit(setBond(mol, first, id, existing && existing.order === order ? 0 : order), existing ? (existing.order === order ? "Bog‘ o‘chirildi" : "Bog‘ turi o‘zgartirildi") : "Bog‘ hosil qilindi");
      setSelected([id]);
      return;
    }
    if (tool === "atom" && selected.length === 1 && selected[0] !== id && !findBond(mol, selected[0], id)) {
      commit(setBond(mol, selected[0], id, order), "Bog‘ hosil qilindi");
      setSelected([id]);
      return;
    }
    // select (up to 4 for distance / angle / dihedral)
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-4)));
  };

  const onEmpty = (p: Vec) => {
    setMsg(null);
    if (tool === "atom") {
      let next = addAtom(mol, element, p);
      const newId = next.atoms[next.atoms.length - 1].id;
      // auto-bond to the selected atom
      if (selected.length === 1) next = setBond(next, selected[0], newId, order);
      commit(next);
      setSelected([newId]);
    } else setSelected([]);
  };

  const loadSmiles = (s: string, label?: string) => {
    try {
      const m = fromSmiles(s);
      commit(m, `Yuklandi: ${label ?? s}`);
      setSmiles(s);
      if (label) setName(label);
      setSelected([]);
      setReset((n) => n + 1);
    } catch (e) {
      setMsg({ tone: "err", text: `SMILES xatosi: ${(e as Error).message}` });
    }
  };

  const saveProject = () => {
    const next = [{ name: name || formula(mol), smiles: smilesOut, at: Date.now() }, ...projects.filter((p) => p.name !== name)].slice(0, 40);
    setProjects(next);
    write(PROJECTS_KEY, next);
    setMsg({ tone: "ok", text: "Loyiha shu brauzerda saqlandi" });
  };
  const exportFile = () => {
    const blob = new Blob([JSON.stringify(toProject(name || formula(mol), mol), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(name || "molekula").replace(/[^\w-]+/g, "_")}.mmol.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importFile = async (f: File) => {
    try {
      if (f.size > 2_000_000) throw new Error("Fayl juda katta");
      const p = fromProject(JSON.parse(await f.text()));
      commit(p.molecule, `Import qilindi: ${p.name}`);
      setName(p.name);
      setReset((n) => n + 1);
    } catch (e) {
      setMsg({ tone: "err", text: (e as Error).message });
    }
  };

  const q = QUALITY[quality];
  const sel = selected.map((id) => mol.atoms.find((a) => a.id === id)).filter(Boolean) as SMol["atoms"];
  const one = sel.length === 1 ? sel[0] : null;
  const isomers = formulaQuery.trim() ? presetsForFormula(formulaQuery.trim()) : [];

  return (
    <div className={cx("lab-root text-ink", dark && "lab-dark")}>
      <div className="flex flex-wrap items-center gap-2 border-b border-hair bg-card px-3 py-2">
        {!embedded && (
          <>
            <Link href="/lab" className="inline-flex min-h-10 min-w-10 items-center text-sm font-bold sm:min-w-0" aria-label="Laboratoriyalar ro‘yxati">
              <span className="sm:hidden" aria-hidden>←</span>
              <span className="hidden sm:inline">
                Best <span className="text-muted">·</span> <span className="text-accent">ATLAS LAB</span>
              </span>
            </Link>
            <span className="chip chip-info">Molecular Studio</span>
          </>
        )}
        <input className="field !w-44 !py-1 text-sm" value={name} onChange={(e) => setName(e.target.value)} aria-label="Loyiha nomi" />
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <button className="btn btn-ghost btn-sm" onClick={undo} disabled={!history.past.length} title="Bekor qilish">
            ↶
          </button>
          <button className="btn btn-ghost btn-sm" onClick={redo} disabled={!history.future.length} title="Qaytarish">
            ↷
          </button>
          <button className="btn btn-sm" onClick={saveProject} disabled={!mol.atoms.length}>
            💾 Saqlash
          </button>
          <button className="btn btn-ghost btn-sm" onClick={exportFile} disabled={!mol.atoms.length}>
            ⬇ Eksport
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => file.current?.click()}>
            ⬆ Import
          </button>
          <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          <select className="field !w-auto !py-1 text-xs" value={quality} onChange={(e) => setQuality(e.target.value as Quality)} aria-label="Grafika sifati">
            {(Object.keys(QUALITY) as Quality[]).map((k) => (
              <option key={k} value={k}>
                {QUALITY[k].label}
                {device?.recommended === k ? " (tavsiya)" : ""}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Qorong‘i
          </label>
        </div>
      </div>

      <div className="grid lg:grid-cols-[260px_minmax(0,1fr)_330px]">
        {/* LEFT: tools */}
        <aside className="order-2 space-y-4 border-hair bg-card p-3 text-sm lg:order-1 lg:h-[80vh] lg:overflow-auto lg:border-r">
          <div>
            <p className="label">Asbob</p>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ["atom", "⊕ Atom qo‘yish"],
                  ["bond", "— Bog‘ ulash"],
                  ["select", "◎ Tanlash/o‘lchash"],
                  ["erase", "✕ O‘chirish"],
                ] as [Tool, string][]
              ).map(([t, l]) => (
                <button key={t} className={cx("rounded-md border px-2 py-1.5 text-xs", tool === t ? "border-ink bg-ink text-paper" : "border-hair hover:bg-paper-2")} onClick={() => (setTool(t), setSelected([]))} aria-pressed={tool === t}>
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-muted">
              {tool === "atom" && "Bo‘sh joyni bosing — atom qo‘yiladi. Atom tanlangan bo‘lsa, yangi atom unga bog‘lanadi."}
              {tool === "bond" && "Ikki atomni ketma-ket bosing. Xuddi shu turdagi bog‘ni qayta ulash uni o‘chiradi."}
              {tool === "select" && "2 atom — masofa, 3 — burchak, 4 — dihedral burchak."}
              {tool === "erase" && "Atomni bosing — u va uning bog‘lari o‘chiriladi."}
            </p>
          </div>
          <div>
            <p className="label">Element</p>
            <div className="grid grid-cols-6 gap-1">
              {STUDIO_ELEMENTS.map((el) => (
                <button
                  key={el}
                  className={cx("rounded border py-1 text-xs font-bold", element === el ? "border-ink ring-2 ring-accent" : "border-hair")}
                  style={{ background: BY_SYMBOL[el]?.color, color: ["H", "F", "Cl", "S", "Mg", "Ca", "B", "Si", "Al"].includes(el) ? "#111" : "#fff", textShadow: "0 0 2px rgba(0,0,0,.4)" }}
                  onClick={() => (setElement(el), setTool("atom"))}
                  title={BY_SYMBOL[el]?.uz}
                >
                  {el}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="label">Bog‘ turi</p>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  [1, "yakka"],
                  [2, "qo‘sh"],
                  [3, "uchlamchi"],
                  [1.5, "aromatik"],
                ] as [BondOrder, string][]
              ).map(([o, l]) => (
                <button key={o} className={cx("rounded-md border px-1 py-1 text-[11px]", order === o ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setOrder(o)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button className="btn btn-sm" onClick={() => commit(fillHydrogens(mol), "Vodorodlar qo‘shildi")} disabled={!mol.atoms.length}>
              + H bilan to‘ldirish
            </button>
            <button className="btn btn-sm" onClick={() => commit(removeHydrogens(mol), "Vodorodlar olib tashlandi")} disabled={!mol.atoms.length}>
              − H ni olish
            </button>
            <button className="btn btn-primary btn-sm col-span-2" onClick={() => commit(optimizeGeometry(mol), "Geometriya optimallashtirildi (VSEPR + kuch maydoni)")} disabled={mol.atoms.length < 2}>
              ⚙ Geometriyani optimallashtirish
            </button>
            <button className="btn btn-ghost btn-sm col-span-2" onClick={() => (commit(EMPTY, "Ish maydoni tozalandi"), setSelected([]), setName("Yangi molekula"))}>
              Tozalash
            </button>
          </div>
          <div>
            <p className="label">SMILES orqali</p>
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                loadSmiles(smiles.trim());
              }}
            >
              <input className="field !py-1 font-mono text-xs" value={smiles} onChange={(e) => setSmiles(e.target.value)} spellCheck={false} aria-label="SMILES" placeholder="c1ccccc1" />
              <button className="btn btn-sm" type="submit">
                Qurish
              </button>
            </form>
          </div>
          <div>
            <p className="label">Formula bo‘yicha qidirish</p>
            <input className="field !py-1 font-mono text-xs" value={formulaQuery} onChange={(e) => setFormulaQuery(e.target.value)} placeholder="C2H6O" aria-label="Molekulyar formula" />
            {formulaQuery.trim() && (
              <p className="mt-1 text-[11px] text-muted">
                {isomers.length ? `${isomers.length} ta izomer kutubxonada:` : "Kutubxonada bu formulaga mos tuzilish yo‘q. Formula tuzilishni yagona aniqlamaydi — atomlardan o‘zingiz quring."}
              </p>
            )}
            {isomers.map((p) => (
              <button key={p.smiles} className="mr-1 mt-1 rounded border border-hair px-2 py-0.5 text-xs hover:bg-paper-2" onClick={() => loadSmiles(p.smiles, p.name)}>
                {p.name}
              </button>
            ))}
          </div>
          <div>
            <p className="label">Kutubxona</p>
            <div className="flex flex-wrap gap-1">
              {PRESETS.map((p) => (
                <button key={p.name} className="rounded border border-hair px-2 py-0.5 text-xs hover:bg-paper-2" onClick={() => loadSmiles(p.smiles, p.name)} title={p.smiles}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          {projects.length > 0 && (
            <div>
              <p className="label">Saqlangan loyihalar</p>
              {projects.map((p) => (
                <button key={p.at} className="block w-full truncate rounded px-1 py-0.5 text-left text-xs hover:bg-paper-2" onClick={() => loadSmiles(p.smiles, p.name)}>
                  {p.name} <span className="font-mono text-muted">{p.smiles}</span>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* CENTER: viewport(s) */}
        <div className="order-1 min-w-0 lg:order-2">
          <div className="flex flex-wrap items-center gap-1 border-b border-hair bg-card px-2 py-1 text-xs">
            {(
              [
                ["ball", "Shar-tayoqcha"],
                ["stick", "Tayoqcha"],
                ["space", "Fazoviy to‘ldirilgan"],
                ["wire", "Simli"],
                ["2d", "Struktura (2D)"],
              ] as [StudioView | "2d", string][]
            ).map(([k, l]) => (
              <button key={k} className={cx("rounded px-2 py-1", view === k ? "bg-ink text-paper" : "hover:bg-paper-2")} onClick={() => setView(k)} aria-pressed={view === k}>
                {l}
              </button>
            ))}
            <label className="ml-2 flex items-center gap-1">
              <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Yorliqlar
            </label>
            <button className="btn btn-ghost btn-sm" onClick={() => setReset((n) => n + 1)}>
              🎥 Kamera
            </button>
            <button
              className={cx("btn btn-sm ml-auto", compare && "btn-primary")}
              onClick={() => {
                if (compare) setCompare(null);
                else {
                  setCompare(fromSmiles("COC"));
                  setCompareName("Dimetil efir");
                }
              }}
            >
              ⚖ Taqqoslash {compare ? "(yopish)" : ""}
            </button>
          </div>
          <div className={cx("lab-vp grid h-[60svh] min-h-[340px] bg-paper-2 lg:h-[calc(80vh-42px)]", compare && "grid-rows-2 md:grid-cols-2 md:grid-rows-1")}>
            <div className="relative min-h-0">
              {view === "2d" ? (
                <Structure2D mol={mol} />
              ) : device?.webgl === false ? (
                <p className="grid h-full place-items-center p-6 text-center text-sm">WebGL yo‘q — «Struktura (2D)» ko‘rinishidan foydalaning.</p>
              ) : (
                <StudioCanvas mol={mol} view={view} q={q} dark={dark} labels={labels} selected={selected} problems={problems} onAtom={onAtom} onEmpty={onEmpty} onBond={(a, b) => tool === "bond" && commit(setBond(mol, a, b, order))} resetSignal={reset} />
              )}
              <span className="pointer-events-none absolute top-2 left-2 rounded bg-black/55 px-2 py-0.5 text-[11px] text-white">
                A: {name || "—"} · {formula(mol) || "bo‘sh"}
              </span>
            </div>
            {compare && (
              <div className="relative min-h-0 border-t border-hair md:border-t-0 md:border-l">
                {view === "2d" ? <Structure2D mol={compare} /> : <StudioCanvas mol={compare} view={view} q={q} dark={dark} labels={false} selected={[]} problems={new Set()} onAtom={() => undefined} onEmpty={() => undefined} interactive={false} resetSignal={reset} />}
                <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1">
                  <span className="rounded bg-black/55 px-2 py-0.5 text-[11px] text-white">B: {compareName}</span>
                  <select
                    className="field !w-auto !py-0.5 text-xs"
                    value=""
                    onChange={(e) => {
                      const p = PRESETS.find((x) => x.name === e.target.value);
                      if (p) {
                        setCompare(fromSmiles(p.smiles));
                        setCompareName(p.name);
                      }
                    }}
                    aria-label="B molekulasini tanlash"
                  >
                    <option value="">B ni almashtirish…</option>
                    {PRESETS.map((p) => (
                      <option key={p.name}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: properties */}
        <aside className="order-3 space-y-4 border-hair bg-card p-4 text-sm lg:h-[80vh] lg:overflow-auto lg:border-l">
          {msg && <p className={cx("rounded-md px-2 py-1 text-xs", msg.tone === "ok" ? "bg-ok-soft text-ink" : "bg-accent-soft text-ink")}>{msg.text}</p>}
          <section>
            <p className="label">Molekula</p>
            <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 text-xs">
              <dt className="text-muted">Formula</dt>
              <dd className="font-mono text-sm font-semibold">{formula(mol) || "—"}</dd>
              <dt className="text-muted">Molyar massa</dt>
              <dd>{mol.atoms.length ? `${fmt(molarMass(mol), 3)} g/mol` : "—"}</dd>
              <dt className="text-muted">Atomlar / bog‘lar</dt>
              <dd>
                {mol.atoms.length} / {mol.bonds.length}
              </dd>
              <dt className="text-muted">SMILES</dt>
              <dd className="break-all font-mono">{smilesOut || "—"}</dd>
              <dt className="text-muted">Funksional guruhlar</dt>
              <dd>{groups.length ? groups.join(", ") : "—"}</dd>
              {geomErr && (
                <>
                  <dt className="text-muted">Geometriya sifati</dt>
                  <dd>
                    bog‘lar ±{fmt(geomErr.bondRms, 3)} Å, burchaklar ±{fmt(geomErr.angleRms, 1)}°
                  </dd>
                </>
              )}
            </dl>
          </section>
          <section>
            <p className="label">Valentlik tekshiruvi</p>
            {mol.atoms.length === 0 ? (
              <p className="text-xs text-muted">Atom qo‘ying yoki kutubxonadan molekula tanlang.</p>
            ) : v.ok ? (
              <p className="text-xs text-ok">✓ Barcha atomlar valentligi to‘g‘ri — tuzilish to‘liq.</p>
            ) : (
              <ul className="list-disc space-y-1 pl-4 text-xs">
                {v.messages.map((m) => (
                  <li key={m} className={m.includes("mumkin emas") ? "text-accent" : ""}>
                    {m}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {one && <AtomPanel mol={mol} id={one.id} onCharge={(d) => commit({ ...mol, atoms: mol.atoms.map((a) => (a.id === one.id ? { ...a, charge: Math.max(-3, Math.min(3, a.charge + d)) } : a)) })} />}
          {sel.length >= 2 && (
            <section>
              <p className="label">O‘lchashlar</p>
              <ul className="space-y-0.5 text-xs">
                {sel.length >= 2 && (
                  <li>
                    Masofa {sel[0].el}{sel[0].id}–{sel[1].el}{sel[1].id}: <b>{fmt(distance(mol, sel[0].id, sel[1].id), 3)} Å</b>
                    {findBond(mol, sel[0].id, sel[1].id) ? ` (bog‘, tartibi ${findBond(mol, sel[0].id, sel[1].id)!.order})` : " (bog‘lanmagan)"}
                  </li>
                )}
                {sel.length >= 3 && (
                  <li>
                    Burchak {sel[0].el}–{sel[1].el}–{sel[2].el}: <b>{fmt(angle(mol, sel[0].id, sel[1].id, sel[2].id), 1)}°</b>
                  </li>
                )}
                {sel.length === 4 && (
                  <li>
                    Dihedral burchak: <b>{fmt(dihedral(mol, sel[0].id, sel[1].id, sel[2].id, sel[3].id), 1)}°</b>
                  </li>
                )}
              </ul>
              <p className="mt-1 text-[11px] text-muted">Model geometriyasi: bog‘ uzunligi kovalent radiuslardan, burchaklar VSEPR bo‘yicha. Tajriba qiymatlaridan ±0,05 Å / ±3° farq qilishi mumkin.</p>
            </section>
          )}
          {compare && <ComparePanel a={mol} b={compare} aName={name} bName={compareName} />}
          <p className="border-t border-hair pt-2 text-[11px] text-muted">
            Ishonchlilik: <b>2-daraja — qoidaga asoslangan model</b> (valentlik qoidalari, VSEPR, masofa-geometriya kuch maydoni). Kvant-kimyoviy hisob emas.
          </p>
        </aside>
      </div>
    </div>
  );
}

function AtomPanel({ mol, id, onCharge }: { mol: SMol; id: number; onCharge: (d: number) => void }) {
  const a = mol.atoms.find((x) => x.id === id)!;
  const e = BY_SYMBOL[a.el];
  const st = atomStatus(mol, a);
  const s = steric(mol, a);
  const geo = geometryOf(mol, a);
  return (
    <section>
      <p className="label">Tanlangan atom</p>
      <div className="flex items-center gap-2">
        <span className="grid size-10 place-items-center rounded-full font-bold text-black" style={{ background: e?.color }}>
          {a.el}
        </span>
        <div>
          <p className="font-semibold">
            {e?.uz} <span className="text-xs text-muted">({e?.en})</span>
          </p>
          <p className="text-[11px] text-muted">
            Z = {e?.z} · {e ? CATEGORY_UZ[e.category] : ""} · EM {e?.electronegativity ?? "—"}
          </p>
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-[120px_1fr] gap-x-2 gap-y-0.5 text-xs">
        <dt className="text-muted">Bog‘lar (qo‘shnilar)</dt>
        <dd>{neighbors(mol, a.id).map((n) => `${mol.atoms.find((x) => x.id === n.id)?.el}${n.order === 1 ? "" : n.order === 2 ? "=" : n.order === 3 ? "≡" : "⋯"}`).join(", ") || "—"}</dd>
        <dt className="text-muted">Valentlik</dt>
        <dd className={st.status === "ok" ? "text-ok" : "text-accent"}>
          {st.used} / {st.allowed.join(" yoki ")} {st.status === "ok" ? "✓" : st.status === "over" ? "— ortiqcha!" : `— yana ${st.missing}`}
        </dd>
        <dt className="text-muted">Taqsimlanmagan juftlar</dt>
        <dd>{lonePairs(mol, a)}</dd>
        {neighbors(mol, a.id).length >= 2 && (
          <>
            <dt className="text-muted">Gibridlanish</dt>
            <dd>{hybridization(s)}</dd>
            <dt className="text-muted">Geometriya</dt>
            <dd>{geo}</dd>
          </>
        )}
        <dt className="text-muted">Formal zaryad</dt>
        <dd className="flex items-center gap-1">
          <button className="btn btn-ghost btn-sm !px-2 !py-0" onClick={() => onCharge(-1)} aria-label="Zaryadni kamaytirish">
            −
          </button>
          {a.charge > 0 ? `+${a.charge}` : a.charge}
          <button className="btn btn-ghost btn-sm !px-2 !py-0" onClick={() => onCharge(1)} aria-label="Zaryadni oshirish">
            +
          </button>
        </dd>
      </dl>
    </section>
  );
}

function ComparePanel({ a, b, aName, bName }: { a: SMol; b: SMol; aName: string; bName: string }) {
  const ca = counts(a);
  const cb = counts(b);
  const els = [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort();
  const bondsOf = (m: SMol) => {
    const r = { 1: 0, 2: 0, 3: 0, 1.5: 0 } as Record<string, number>;
    m.bonds.forEach((x) => (r[String(x.order)] += 1));
    return r;
  };
  const ba = bondsOf(a);
  const bb = bondsOf(b);
  const same = formula(a) === formula(b);
  return (
    <section>
      <p className="label">Taqqoslash</p>
      <table className="w-full text-xs">
        <thead className="text-muted">
          <tr>
            <th className="text-left" />
            <th className="text-left">A: {aName}</th>
            <th className="text-left">B: {bName}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-hair">
            <td className="py-0.5 text-muted">Formula</td>
            <td className="font-mono">{formula(a)}</td>
            <td className="font-mono">{formula(b)}</td>
          </tr>
          <tr className="border-t border-hair">
            <td className="py-0.5 text-muted">M, g/mol</td>
            <td>{fmt(molarMass(a))}</td>
            <td>{fmt(molarMass(b))}</td>
          </tr>
          {els.map((e) => (
            <tr key={e} className="border-t border-hair">
              <td className="py-0.5 text-muted">{e} atomlari</td>
              <td>{ca[e] ?? 0}</td>
              <td>{cb[e] ?? 0}</td>
            </tr>
          ))}
          {(["1", "2", "3", "1.5"] as const).map((k) => (
            <tr key={k} className="border-t border-hair">
              <td className="py-0.5 text-muted">{{ "1": "Yakka", "2": "Qo‘sh", "3": "Uchlamchi", "1.5": "Aromatik" }[k]} bog‘lar</td>
              <td>{ba[k]}</td>
              <td>{bb[k]}</td>
            </tr>
          ))}
          <tr className="border-t border-hair align-top">
            <td className="py-0.5 text-muted">Guruhlar</td>
            <td>{functionalGroups(a).join(", ") || "—"}</td>
            <td>{functionalGroups(b).join(", ") || "—"}</td>
          </tr>
        </tbody>
      </table>
      {same && <p className="mt-1 text-xs text-ok">Formulalar bir xil, tuzilishlar turlicha — bular izomerlar.</p>}
    </section>
  );
}

/** 2D structural formula: projection onto the best-fit plane (drops the flattest axis). */
function Structure2D({ mol }: { mol: SMol }) {
  if (!mol.atoms.length) return <p className="grid h-full place-items-center text-sm text-muted">Bo‘sh</p>;
  const P = mol.atoms.map((a) => a.pos);
  const varOf = (k: number) => {
    const m = P.reduce((s, p) => s + p[k], 0) / P.length;
    return P.reduce((s, p) => s + (p[k] - m) ** 2, 0);
  };
  const vars = [0, 1, 2].map(varOf);
  const drop = vars.indexOf(Math.min(...vars));
  const [ax, ay] = [0, 1, 2].filter((k) => k !== drop);
  const xs = P.map((p) => p[ax]);
  const ys = P.map((p) => -p[ay]);
  const W = 520;
  const H = 420;
  const sc = Math.min((W - 60) / (Math.max(...xs) - Math.min(...xs) || 1), (H - 60) / (Math.max(...ys) - Math.min(...ys) || 1), 70);
  const cx0 = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy0 = (Math.max(...ys) + Math.min(...ys)) / 2;
  const at = (i: number) => [W / 2 + (xs[i] - cx0) * sc, H / 2 + (ys[i] - cy0) * sc];
  const index = new Map(mol.atoms.map((a, i) => [a.id, i]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full bg-card text-ink" role="img" aria-label="Struktura formula">
      {mol.bonds.map((b, k) => {
        const [x1, y1] = at(index.get(b.a)!);
        const [x2, y2] = at(index.get(b.b)!);
        const L = Math.hypot(x2 - x1, y2 - y1) || 1;
        const nx = (-(y2 - y1) / L) * 3.5;
        const ny = ((x2 - x1) / L) * 3.5;
        const lines = b.order === 1 ? [0] : b.order === 2 ? [-0.5, 0.5] : b.order === 3 ? [-1, 0, 1] : [0, 1];
        return lines.map((t) => <line key={`${k}-${t}`} x1={x1 + nx * t} y1={y1 + ny * t} x2={x2 + nx * t} y2={y2 + ny * t} stroke="currentColor" strokeWidth={1.8} strokeDasharray={b.order === 1.5 && t === 1 ? "4 3" : undefined} />);
      })}
      {mol.atoms.map((a, i) => {
        const [x, y] = at(i);
        const show = a.el !== "C" || mol.atoms.length <= 3;
        return (
          <g key={a.id}>
            {show && <circle cx={x} cy={y} r={11} fill="var(--color-card)" stroke={BY_SYMBOL[a.el]?.color} strokeWidth={a.el === "H" ? 1 : 2.2} />}
            {show && (
              <text x={x} y={y + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="currentColor">
                {a.el}
              </text>
            )}
            {a.charge !== 0 && (
              <text x={x + 10} y={y - 8} fontSize={10} fill="currentColor">
                {Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ""}
                {a.charge > 0 ? "+" : "−"}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
