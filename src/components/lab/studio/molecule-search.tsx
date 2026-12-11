"use client";

/*
 * MOLECULAR STUDIO · Search. Name / formula / SMILES / InChI / InChIKey / CAS / CID / PDB id →
 * PubChem or RCSB identity → retrieved (or honestly labelled computed) structure → validation →
 * complete interactive 3D model with atom/bond inspection. No AI service is involved.
 */

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BY_SYMBOL } from "@/lib/lab/elements";
import { prettyFormula } from "@/lib/lab/formula";
import { cx } from "@/lib/format-utils";
import {
  KIND_UZ,
  loadCompound,
  loadMacro,
  METHOD_UZ,
  resolve,
  SourceError,
  type CompoundProps,
  type LoadedCompound,
  type LoadedMacro,
  type MacroSummary,
  type Resolution,
} from "@/lib/lab/chem/resolver";
import { adjacency, dist, elementCounts, hill, type Check, type Structure } from "@/lib/lab/chem/structure";
import type { SMol } from "@/lib/lab/molstudio";
import { detectDevice, QUALITY, type DeviceInfo, type Quality } from "../lab-runtime";
import type { ColorBy, Pick, ViewMode } from "./molecule-viewer";
import { MOL3D_UZ, type Mol3dStyle } from "./mol3d-view";
import Structure2D from "./structure-2d";

const MoleculeViewer = dynamic(() => import("./molecule-viewer"), { ssr: false, loading: () => <Loading text="3D ko‘rinish yuklanmoqda…" /> });
const Mol3dView = dynamic(() => import("./mol3d-view"), { ssr: false, loading: () => <Loading text="3Dmol.js yuklanmoqda…" /> });

const HISTORY_KEY = "mm-molsearch-history";
const EXAMPLES = ["Suv", "Etanol", "Glyukoza", "Kofein", "Aspirin", "Benzol", "Xolesterin", "Osh tuzi", "Sirka kislota", "ATP", "Saxaroza", "Nikotin", "Gemoglobin", "DNK", "50-78-2", "C2H6O", "c1ccccc1O"];

type Loaded = LoadedCompound | LoadedMacro;
type Engine = "atlas" | "3dmol" | "2d";

const fmt = (x: number, d = 2) => x.toFixed(d).replace(".", ",");
const readLS = <T,>(k: string, f: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : f;
  } catch {
    return f;
  }
};
const writeLS = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* ignore */
  }
};

function Loading({ text }: { text: string }) {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex flex-col items-center gap-3 text-sm text-muted">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-hair border-t-accent motion-reduce:animate-none" />
        {text}
      </div>
    </div>
  );
}

export default function MoleculeSearch({ onOpenBuilder }: { onOpenBuilder: (m: SMol, name: string) => void }) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<"" | "resolve" | "load">("");
  const [res, setRes] = useState<Resolution | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [pick, setPick] = useState<Pick>({});
  const [mode, setMode] = useState<ViewMode>("ball");
  const [colorBy, setColorBy] = useState<ColorBy>("element");
  const [labels, setLabels] = useState(false);
  const [engine, setEngine] = useState<Engine>("atlas");
  const [m3, setM3] = useState<Mol3dStyle>("surface-vdw");
  const [spin, setSpin] = useState(false);
  const [frame, setFrame] = useState(0);
  const [history, setHistory] = useState<string[]>([]);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [quality, setQuality] = useState<Quality>("medium");
  const [dark, setDark] = useState(false);
  const [copied, setCopied] = useState("");
  const seq = useRef(0);
  const viewport = useRef<HTMLDivElement>(null);
  const m3api = useRef<{ png: () => string } | null>(null);

  useEffect(() => {
    const d = detectDevice();
    const s = readLS<{ quality?: Quality; dark?: boolean }>("mm-lab-settings", {});
    /* eslint-disable react-hooks/set-state-in-effect -- one-time client-only initialisation */
    setDevice(d);
    setQuality(s.quality ?? d.recommended);
    setDark(s.dark ?? false);
    setHistory(readLS(HISTORY_KEY, []));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const remember = (q: string) => {
    setHistory((h) => {
      const next = [q, ...h.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 12);
      writeLS(HISTORY_KEY, next);
      return next;
    });
  };

  const show = (l: Loaded) => {
    setLoaded(l);
    setPick({});
    setFrame((n) => n + 1);
    const big = l.structure.atoms.length;
    if (l.type === "macro") {
      setMode(big > 2500 ? "trace" : "stick");
      setColorBy("chain");
      setM3("cartoon");
    } else {
      setMode("ball");
      setColorBy("element");
      setM3("surface-vdw");
    }
    if (l.type === "compound" && l.method === "flat-2d") setEngine("2d");
    else if (engine === "2d" && l.type === "macro") setEngine("atlas");
  };

  const loadOne = async (c: { cid?: number; props?: CompoundProps; macro?: MacroSummary }, my: number) => {
    setBusy("load");
    try {
      const l = c.macro ? await loadMacro(c.macro.id, fetch, c.macro) : await loadCompound(c.cid!, fetch, c.props);
      if (my !== seq.current) return;
      show(l);
    } catch (e) {
      if (my !== seq.current) return;
      setError(e instanceof SourceError ? e.message : `Tuzilmani o‘qib bo‘lmadi: ${(e as Error).message}`);
    } finally {
      if (my === seq.current) setBusy("");
    }
  };

  const search = async (raw: string) => {
    const q = raw.trim();
    const my = ++seq.current;
    setError("");
    setRes(null);
    setLoaded(null);
    setPick({});
    if (!q) {
      setError("So‘rov bo‘sh. Modda nomi, formula, SMILES, CAS yoki CID kiriting.");
      return;
    }
    setQuery(q);
    setBusy("resolve");
    try {
      const r = await resolve(q);
      if (my !== seq.current) return;
      setRes(r);
      if (r.type === "none") {
        setBusy("");
        return;
      }
      remember(q);
      if (r.type === "compounds" && r.candidates.length === 1) await loadOne({ cid: r.candidates[0].CID, props: r.candidates[0] }, my);
      else if (r.type === "macro" && r.candidates.length === 1) await loadOne({ macro: r.candidates[0] }, my);
      else setBusy("");
    } catch (e) {
      if (my !== seq.current) return;
      setError(e instanceof SourceError ? e.message : `Kutilmagan xato: ${(e as Error).message}`);
      setBusy("");
    }
  };

  // deep link from the homepage: /lab/molekula?q=kofein starts that search right away (once)
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current) return;
    deepLinked.current = true;
    const q = new URLSearchParams(window.location.search).get("q")?.trim().slice(0, 200);
    // reading the URL is an external input; this runs once on mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (q) void search(q);
    // search() is recreated every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (c: { cid?: number; props?: CompoundProps; macro?: MacroSummary }) => {
    const my = ++seq.current;
    setError("");
    void loadOne(c, my);
  };

  const download = (name: string, href: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    a.click();
  };
  const exportRaw = () => {
    if (!loaded) return;
    const url = URL.createObjectURL(new Blob([loaded.raw], { type: "chemical/x-mdl-sdfile" }));
    download(loaded.rawName, url);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const exportPng = () => {
    if (!loaded) return;
    const name = `${loaded.type === "compound" ? (loaded.props.Title ?? `CID_${loaded.props.CID}`) : loaded.meta.id}.png`.replace(/[^\w.-]+/g, "_");
    if (engine === "3dmol" && m3api.current) return download(name, m3api.current.png());
    const c = viewport.current?.querySelector("canvas");
    if (c) download(name, c.toDataURL("image/png"));
  };
  const fullscreen = () => {
    const el = viewport.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => undefined);
  };
  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      /* clipboard blocked */
    }
  };
  const toBuilder = () => {
    if (!loaded || loaded.type !== "compound") return;
    const s = loaded.structure;
    const m: SMol = {
      atoms: s.atoms.map((a) => ({ id: a.i, el: a.el, charge: a.charge, pos: [a.x, a.y, a.z] })),
      bonds: s.bonds.map((b) => ({ a: b.a, b: b.b, order: b.aromatic ? 1.5 : b.order })),
    };
    onOpenBuilder(m, loaded.props.Title ?? prettyFormula(loaded.props.MolecularFormula));
  };
  const onReady3 = useCallback((api: { png: () => string }) => {
    m3api.current = api;
  }, []);
  const on3dmolAtom = useCallback((i: number) => setPick({ atom: i }), []);

  const q = QUALITY[quality];
  const s = loaded?.structure ?? null;
  const macro = loaded?.type === "macro";
  const modes: [ViewMode, string][] = macro
    ? [
        ["trace", "Asosiy zanjir"],
        ["stick", "Tayoqcha"],
        ["ball", "Shar-tayoqcha"],
        ["space", "Fazoviy to‘ldirish"],
        ["wire", "Sim (wireframe)"],
      ]
    : [
        ["ball", "Shar-tayoqcha"],
        ["space", "Fazoviy to‘ldirish"],
        ["stick", "Tayoqcha"],
        ["wire", "Sim (wireframe)"],
      ];
  const m3options = (Object.keys(MOL3D_UZ) as Mol3dStyle[]).filter((k) => macro || (k !== "cartoon" && k !== "cartoon-surface"));

  return (
    <div className="text-ink">
      {/* search bar */}
      <div className="border-b border-hair bg-card px-3 py-3">
        <form
          className="mx-auto flex max-w-4xl flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void search(query);
          }}
          role="search"
        >
          <input
            className="field min-w-0 flex-1 !py-2.5 text-base"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Modda: nom, formula, SMILES, InChI, InChIKey, CAS, PubChem CID yoki PDB ID"
            aria-label="Modda qidirish"
            maxLength={2000}
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn btn-primary px-6" disabled={!!busy}>
            {busy ? "Qidirilmoqda…" : "🔎 Qidirish"}
          </button>
        </form>
        <div className="mx-auto mt-2 flex max-w-4xl flex-wrap gap-1.5 text-xs">
          <span className="text-muted">Misollar:</span>
          {EXAMPLES.map((x) => (
            <button key={x} className="rounded-full border border-hair px-2 py-0.5 hover:bg-paper-2" onClick={() => void search(x)} disabled={!!busy}>
              {x}
            </button>
          ))}
        </div>
        {history.length > 0 && (
          <div className="mx-auto mt-1.5 flex max-w-4xl flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted">Oxirgi qidiruvlar:</span>
            {history.map((x) => (
              <button key={x} className="rounded-full bg-paper-2 px-2 py-0.5 hover:underline" onClick={() => void search(x)} disabled={!!busy}>
                {x}
              </button>
            ))}
            <button
              className="text-muted underline"
              onClick={() => {
                setHistory([]);
                writeLS(HISTORY_KEY, []);
              }}
            >
              tozalash
            </button>
          </div>
        )}
      </div>

      {/* status: errors, candidates, suggestions */}
      {(error || (res && res.type !== "compounds" && res.type !== "macro") || (res && res.candidates.length > 1)) && (
        <div className="mx-auto max-w-5xl px-3 pt-3">
          {error && <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">⚠ {error}</div>}
          {res?.type === "none" && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {res.message}
              {res.suggestions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {res.suggestions.map((x) => (
                    <button key={x} className="rounded-full border border-amber-400 bg-white px-2 py-0.5 text-xs hover:bg-amber-100" onClick={() => void search(x)}>
                      {x}
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-1 text-xs text-amber-800">Hech qanday tuzilma taxmin qilib ko‘rsatilmaydi — faqat manbada mavjud moddalar.</p>
            </div>
          )}
          {res?.type === "compounds" && res.candidates.length > 1 && (
            <CandidateList
              title={`“${query}” (${KIND_UZ[res.query.kind]}) bo‘yicha ${res.total} ta modda topildi${res.total > res.candidates.length ? `, birinchi ${res.candidates.length} tasi` : ""}. Keraklisini tanlang:`}
              items={res.candidates.map((c) => ({ key: String(c.CID), title: c.Title ?? c.IUPACName ?? `CID ${c.CID}`, sub: `${res.matchedAs?.[c.CID] && new Set(Object.values(res.matchedAs)).size > 1 ? `${res.matchedAs[c.CID]} sifatida · ` : ""}${prettyFormula(c.MolecularFormula)} · ${c.MolecularWeight} g/mol · CID ${c.CID}`, active: loaded?.type === "compound" && loaded.props.CID === c.CID, onClick: () => choose({ cid: c.CID, props: c }) }))}
            />
          )}
          {res?.type === "macro" && res.candidates.length > 1 && (
            <CandidateList
              title={`“${query}” — makromolekula. RCSB PDB yozuvlari (birinchisi — darsliklarda keltiriladigan namunaviy yozuv):`}
              items={res.candidates.map((c) => ({
                key: c.id,
                title: `${c.id} — ${c.title}`,
                sub: [c.note, c.method, c.resolution ? `${fmt(c.resolution)} Å` : null, c.atoms ? `${c.atoms.toLocaleString("en-US").replace(/,/g, " ")} atom` : null].filter(Boolean).join(" · "),
                active: loaded?.type === "macro" && loaded.meta.id === c.id,
                onClick: () => choose({ macro: c }),
              }))}
            />
          )}
        </div>
      )}

      {!loaded && !busy && !res && !error && <EmptyState />}
      {busy && !loaded && (
        <div className="h-[50vh]">
          <Loading text={busy === "resolve" ? "Kimyoviy identifikatsiya: PubChem / RCSB…" : "Tuzilma yuklanmoqda va tekshirilmoqda…"} />
        </div>
      )}

      {loaded && s && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col">
            {/* toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-hair bg-card px-3 py-2 text-xs">
              <div className="flex overflow-hidden rounded-md border border-hair">
                {(
                  [
                    ["atlas", "ATLAS 3D"],
                    ["3dmol", macro ? "3Dmol: cartoon/sirt" : "3Dmol: sirtlar"],
                    ...(loaded.type === "compound" && loaded.flat ? [["2d", "2D formula"] as [Engine, string]] : []),
                  ] as [Engine, string][]
                ).map(([k, l]) => (
                  <button key={k} className={cx("px-2.5 py-1", engine === k ? "bg-ink text-paper" : "hover:bg-paper-2")} onClick={() => setEngine(k)} aria-pressed={engine === k}>
                    {l}
                  </button>
                ))}
              </div>
              {engine === "atlas" && (
                <>
                  <select className="field !w-auto !py-1 text-xs" value={mode} onChange={(e) => setMode(e.target.value as ViewMode)} aria-label="Ko‘rinish rejimi">
                    {modes.map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                  {macro && (
                    <select className="field !w-auto !py-1 text-xs" value={colorBy} onChange={(e) => setColorBy(e.target.value as ColorBy)} aria-label="Ranglash">
                      <option value="element">Element ranglari (CPK)</option>
                      <option value="chain">Zanjirlar bo‘yicha</option>
                    </select>
                  )}
                  {!macro && (
                    <label className="flex items-center gap-1">
                      <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Belgilar
                    </label>
                  )}
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={spin} onChange={(e) => setSpin(e.target.checked)} /> Aylantirish
                  </label>
                  <button className="btn btn-ghost btn-sm" onClick={() => setFrame((n) => n + 1)} title="Modelni markazlash">
                    ⌖ Markazlash
                  </button>
                </>
              )}
              {engine === "3dmol" && (
                <select className="field !w-auto !py-1 text-xs" value={m3options.includes(m3) ? m3 : m3options[0]} onChange={(e) => setM3(e.target.value as Mol3dStyle)} aria-label="3Dmol uslubi">
                  {m3options.map((k) => (
                    <option key={k} value={k}>
                      {MOL3D_UZ[k]}
                    </option>
                  ))}
                </select>
              )}
              <div className="ml-auto flex flex-wrap items-center gap-1">
                <select className="field !w-auto !py-1 text-xs" value={quality} onChange={(e) => setQuality(e.target.value as Quality)} aria-label="Grafika sifati">
                  {(Object.keys(QUALITY) as Quality[]).map((k) => (
                    <option key={k} value={k}>
                      {QUALITY[k].label}
                      {device?.recommended === k ? " (tavsiya)" : ""}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Qorong‘i
                </label>
                <button className="btn btn-ghost btn-sm" onClick={fullscreen} title="To‘liq ekran">
                  ⛶
                </button>
                <button className="btn btn-ghost btn-sm" onClick={exportPng} disabled={engine === "2d"}>
                  🖼 PNG
                </button>
                <button className="btn btn-ghost btn-sm" onClick={exportRaw}>
                  ⬇ {loaded.type === "macro" ? "PDB" : "SDF"}
                </button>
                {loaded.type === "compound" && s.atoms.length <= 150 && (
                  <button className="btn btn-sm" onClick={toBuilder} title="Konstruktorda tahrirlash">
                    🛠 Konstruktorda ochish
                  </button>
                )}
              </div>
            </div>

            <div ref={viewport} className={cx("lab-vp relative h-[62svh] min-h-[340px] lg:h-[74vh]", dark ? "bg-[#0a1018]" : "bg-[#f1f4f7]")}>
              {engine === "atlas" && <MoleculeViewer structure={s} mode={mode} colorBy={colorBy} labels={labels} q={q} dark={dark} pick={pick} onPick={setPick} frameSignal={frame} spin={spin} />}
              {engine === "3dmol" && <Mol3dView raw={loaded.raw} format={loaded.type === "macro" ? "pdb" : "sdf"} style={m3options.includes(m3) ? m3 : m3options[0]} dark={dark} onAtom={loaded.type === "compound" ? on3dmolAtom : undefined} onReady={onReady3} />}
              {engine === "2d" && loaded.type === "compound" && loaded.flat && (
                <div className="h-full p-6">
                  <Structure2D s={loaded.flat} dark={dark} highlight={pick.atom} onAtom={(i) => setPick({ atom: i })} />
                </div>
              )}
              {busy === "load" && (
                <div className="absolute inset-0 bg-card/60">
                  <Loading text="Yangi tuzilma yuklanmoqda…" />
                </div>
              )}
              <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex flex-wrap justify-between gap-2 text-[11px] text-muted">
                <span>
                  {s.atoms.length.toLocaleString("en-US").replace(/,/g, " ")} atom · {s.bonds.length.toLocaleString("en-US").replace(/,/g, " ")} bog‘ — hammasi ko‘rsatilgan
                  {macro && mode === "trace" && engine === "atlas" ? " (zanjir rejimi: ligandlar atomlari bilan, oqsil zanjiri — Cα/P izi)" : ""}
                </span>
                <span>{engine === "atlas" ? "Atom yoki bog‘ni bosing · sudrab aylantiring · g‘ildirak — kattalashtirish" : engine === "3dmol" ? "3Dmol.js · " + (loaded.type === "compound" ? "atomni bosing" : "sudrab aylantiring") : "PubChem 2D tasviri"}</span>
              </div>
            </div>
          </div>

          <aside className="space-y-3 border-hair bg-card p-3 text-sm lg:h-[calc(74vh+41px)] lg:overflow-auto lg:border-l">
            {(pick.atom !== undefined || pick.bond !== undefined) && <PickPanel s={engine === "2d" && loaded.type === "compound" && loaded.flat ? loaded.flat : s} pick={pick} onClose={() => setPick({})} />}
            {loaded.type === "compound" ? <CompoundPanel l={loaded} copy={copy} copied={copied} /> : <MacroPanel l={loaded} />}
            <Checks checks={loaded.checks} />
          </aside>
        </div>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mx-auto grid max-w-5xl gap-4 px-4 py-10 md:grid-cols-3">
      {[
        ["1 · Identifikatsiya", "So‘rov turi aniqlanadi (nom, CAS, SMILES, InChI, formula, CID yoki PDB) va PubChem yoki RCSB PDB orqali aniq modda topiladi. Bir nechta mos modda bo‘lsa — siz tanlaysiz."],
        ["2 · Tuzilma", "Avval manbadagi 3D tuzilma olinadi: PubChem3D konformeri yoki PDB’dagi eksperimental koordinatalar. Yo‘q bo‘lsa — 2D yozuvdan hisoblanadi va bu ochiq yoziladi."],
        ["3 · Tekshiruv", "Formula, element soni, zaryad, valentlik, bog‘ uzunliklari va to‘qnashuvlar tekshiriladi. Natija va manba har doim ko‘rsatiladi — taxminiy molekula hech qachon “tasdiqlangan” deb berilmaydi."],
      ].map(([t, d]) => (
        <div key={t} className="rounded-xl border border-hair bg-card p-4">
          <p className="font-bold">{t}</p>
          <p className="mt-1 text-sm text-muted">{d}</p>
        </div>
      ))}
    </div>
  );
}

function CandidateList({ title, items }: { title: string; items: { key: string; title: string; sub: string; active: boolean; onClick: () => void }[] }) {
  return (
    <div className="rounded-lg border border-hair bg-card p-3">
      <p className="text-sm font-semibold">{title}</p>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <button key={it.key} className={cx("rounded-md border px-2.5 py-1.5 text-left text-sm", it.active ? "border-ink bg-paper-2" : "border-hair hover:bg-paper-2")} onClick={it.onClick}>
            <span className="block truncate font-semibold">{it.title}</span>
            <span className="block truncate text-xs text-muted">{it.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-hair/60 py-1 last:border-0">
      <span className="text-muted">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  );
}

function Provenance({ method }: { method: keyof typeof METHOD_UZ }) {
  const m = METHOD_UZ[method];
  return (
    <div className={cx("rounded-lg border px-3 py-2", m.tone === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-amber-300 bg-amber-50 text-amber-900")}>
      <p className="text-xs font-bold uppercase tracking-wide">{m.label}</p>
      <p className="mt-0.5 text-xs">{m.detail}</p>
    </div>
  );
}

function CompoundPanel({ l, copy, copied }: { l: LoadedCompound; copy: (k: string, t: string) => void; copied: string }) {
  const p = l.props;
  const counts = elementCounts(l.structure.atoms);
  const ids: [string, string | undefined][] = [
    ["SMILES", p.SMILES],
    ["Bog‘lanish SMILES", p.ConnectivitySMILES !== p.SMILES ? p.ConnectivitySMILES : undefined],
    ["InChI", p.InChI],
    ["InChIKey", p.InChIKey],
  ];
  return (
    <>
      <div>
        <h2 className="text-lg font-bold leading-tight">{p.Title ?? `CID ${p.CID}`}</h2>
        {p.IUPACName && <p className="break-words text-xs text-muted">IUPAC: {p.IUPACName}</p>}
        <p className="mt-1 text-2xl font-semibold tracking-wide">{prettyFormula(p.MolecularFormula)}</p>
      </div>
      <Provenance method={l.method} />
      <div>
        <p className="label">Xossalar (PubChem)</p>
        <Row k="Molyar massa" v={`${p.MolecularWeight.replace(".", ",")} g/mol`} />
        {p.ExactMass && <Row k="Aniq massa" v={`${p.ExactMass.replace(".", ",")} Da`} />}
        <Row k="Atomlar (H bilan)" v={l.structure.atoms.length} />
        <Row k="Og‘ir atomlar" v={p.HeavyAtomCount ?? l.structure.atoms.filter((a) => a.el !== "H").length} />
        <Row k="Bog‘lar" v={`${l.structure.bonds.length} (aromatik ${l.structure.bonds.filter((b) => b.aromatic).length})`} />
        <Row k="Umumiy zaryad" v={(p.Charge ?? 0) > 0 ? `+${p.Charge}` : (p.Charge ?? 0)} />
        <Row k="Element tarkibi" v={hill(counts).replace(/([A-Z][a-z]?)(\d*)/g, (_, e: string, n: string) => `${e} ${n || 1}  `).trim()} />
        {p.XLogP !== undefined && <Row k="XLogP3 (hisoblangan)" v={fmt(p.XLogP, 1)} />}
        {p.TPSA !== undefined && <Row k="Qutbli sirt (TPSA)" v={`${fmt(p.TPSA, 1)} Å²`} />}
        {p.HBondDonorCount !== undefined && <Row k="H-bog‘ donor / akseptor" v={`${p.HBondDonorCount} / ${p.HBondAcceptorCount}`} />}
        {p.RotatableBondCount !== undefined && <Row k="Aylanuvchan bog‘lar" v={p.RotatableBondCount} />}
        <Row k="Stereomarkazlar (aniq / noaniq)" v={`${p.DefinedAtomStereoCount ?? 0} / ${p.UndefinedAtomStereoCount ?? 0}`} />
        {p.Complexity !== undefined && <Row k="Murakkablik" v={p.Complexity} />}
      </div>
      <div>
        <p className="label">Identifikatorlar</p>
        <Row
          k="PubChem CID"
          v={
            <a className="text-accent underline" href={`https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`} target="_blank" rel="noreferrer">
              {p.CID} ↗
            </a>
          }
        />
        {ids.map(([k, v]) =>
          v ? (
            <div key={k} className="border-b border-hair/60 py-1">
              <div className="flex items-center justify-between">
                <span className="text-muted">{k}</span>
                <button className="text-xs text-accent" onClick={() => copy(k, v)}>
                  {copied === k ? "✓ nusxalandi" : "nusxalash"}
                </button>
              </div>
              <code className="block break-all text-[11px]">{v}</code>
            </div>
          ) : null,
        )}
      </div>
      <div>
        <p className="label">Konformer</p>
        {l.conformerId && <Row k="PubChem konformer ID" v={<code className="text-[11px]">{l.conformerId}</code>} />}
        {l.mmffEnergy && <Row k="MMFF94 energiyasi (manba)" v={`${l.mmffEnergy.replace(".", ",")} kkal/mol`} />}
        <Row k="O‘lchamlilik" v={l.structure.dim === 3 ? "3D" : "2D"} />
        <Row k="Hill formulasi (tuzilmadan)" v={prettyFormula(hill(counts))} />
      </div>
      <p className="text-[11px] text-muted">Manba: PubChem (NCBI, NIH) — PUG REST. Xossalar PubChem tomonidan hisoblangan qiymatlar; tajriba qiymatlari emas.</p>
    </>
  );
}

function MacroPanel({ l }: { l: LoadedMacro }) {
  const s = l.structure;
  const chains = [...new Set(s.atoms.map((a) => a.chain))];
  const residues = new Set(s.atoms.filter((a) => !a.hetero).map((a) => `${a.chain}:${a.resSeq}`)).size;
  const ligands = [...new Set(s.atoms.filter((a) => a.hetero).map((a) => a.res))].filter(Boolean);
  return (
    <>
      <div>
        <h2 className="text-lg font-bold leading-tight">
          {l.meta.id} — {l.meta.title}
        </h2>
        {l.meta.note && <p className="text-xs text-muted">{l.meta.note}</p>}
      </div>
      <Provenance method="experimental" />
      <div>
        <p className="label">Yozuv (RCSB PDB)</p>
        <Row
          k="PDB ID"
          v={
            <a className="text-accent underline" href={`https://www.rcsb.org/structure/${l.meta.id}`} target="_blank" rel="noreferrer">
              {l.meta.id} ↗
            </a>
          }
        />
        {l.meta.method && <Row k="Usul" v={l.meta.method} />}
        {l.meta.resolution && <Row k="Aniqlik" v={`${fmt(l.meta.resolution)} Å`} />}
        <Row k="Ko‘rsatilgan atomlar" v={s.atoms.length.toLocaleString("en-US").replace(/,/g, " ")} />
        {l.meta.atoms && <Row k="Arxivdagi atomlar" v={l.meta.atoms.toLocaleString("en-US").replace(/,/g, " ")} />}
        <Row k="Suv molekulalari (yashirilgan)" v={l.waters} />
        <Row k="Bog‘lar (fayldan / masofadan)" v={`${s.bonds.filter((b) => !b.inferred).length} / ${s.bonds.filter((b) => b.inferred).length}`} />
        <Row k="Zanjirlar" v={chains.join(", ")} />
        <Row k="Qoldiqlar (aminokislota/nukleotid)" v={residues} />
        <Row k="Ligandlar / geteroguruhlar" v={ligands.length ? ligands.join(", ") : "—"} />
      </div>
      <p className="text-[11px] text-muted">
        Faqat 1-model va asosiy (A) muqobil joylashuvlar ko‘rsatiladi. Standart qoldiqlar ichidagi bog‘lar PDB faylida yo‘q, ular atomlararo masofadan aniqlanadi (Jmol/Mol* kabi). Manba: RCSB Protein Data Bank.
      </p>
    </>
  );
}

const CHECK_ICON = { pass: "✓", warn: "!", fail: "✕", skip: "–" };
const CHECK_CLS = { pass: "text-emerald-700", warn: "text-amber-700", fail: "text-red-700", skip: "text-muted" };

function Checks({ checks }: { checks: Check[] }) {
  const fails = checks.filter((c) => c.status === "fail").length;
  return (
    <div>
      <p className="label">Tuzilma tekshiruvi {fails ? <span className="text-red-700">· {fails} ta xato</span> : <span className="text-emerald-700">· xato yo‘q</span>}</p>
      <ul className="space-y-1">
        {checks.map((c) => (
          <li key={c.id} className="flex gap-2 text-xs">
            <span className={cx("w-3 font-bold", CHECK_CLS[c.status])}>{CHECK_ICON[c.status]}</span>
            <span>
              <b>{c.label}:</b> {c.detail}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function hybrid(s: Structure, i: number, adj: number[][]) {
  const el = s.atoms[i].el;
  if (!["C", "N", "O", "S", "P", "B"].includes(el) || s.kind === "macro") return null;
  const bs = s.bonds.filter((b) => b.a === i || b.b === i);
  const pi = bs.reduce((t, b) => t + (b.order - 1), 0) + (bs.some((b) => b.aromatic && b.order === 1) ? 1 : 0);
  const triple = bs.some((b) => b.order === 3);
  if (triple || pi >= 2) return "sp";
  if (pi === 1 || bs.some((b) => b.aromatic)) return "sp²";
  return adj[i].length ? "sp³" : null;
}

function PickPanel({ s, pick, onClose }: { s: Structure; pick: Pick; onClose: () => void }) {
  const adj = useMemo(() => adjacency(s), [s]);
  if (pick.atom !== undefined) {
    const a = s.atoms[pick.atom];
    if (!a) return null;
    const e = BY_SYMBOL[a.el];
    const nbs = adj[a.i];
    const h = hybrid(s, a.i, adj);
    return (
      <div className="rounded-lg border border-accent/40 bg-paper-2 p-3">
        <div className="flex items-center justify-between">
          <p className="font-bold">
            Atom {a.el}
            {a.i + 1} — {e?.uz ?? a.el}
          </p>
          <button className="text-xs text-muted" onClick={onClose} aria-label="Yopish">
            ✕
          </button>
        </div>
        <Row k="Element / tartib raqami" v={`${a.el} · Z = ${e?.z ?? "?"}`} />
        <Row k="Atom indeksi" v={a.i + 1} />
        <Row k="Formal zaryad" v={a.charge > 0 ? `+${a.charge}` : a.charge} />
        {h && <Row k="Gibridlanish (bog‘lardan)" v={h} />}
        {a.res && <Row k="Qoldiq / zanjir" v={`${a.res} ${a.resSeq} · ${a.chain}${a.hetero ? " (HETATM)" : ""}`} />}
        {a.name && <Row k="PDB atom nomi" v={a.name} />}
        {s.dim === 3 && <Row k="Koordinatalar, Å" v={`${fmt(a.x)}; ${fmt(a.y)}; ${fmt(a.z)}`} />}
        <p className="mt-1 text-xs text-muted">Bog‘langan atomlar ({nbs.length}):</p>
        <ul className="text-xs">
          {nbs.map((j) => {
            const b = s.bonds.find((x) => (x.a === a.i && x.b === j) || (x.b === a.i && x.a === j))!;
            return (
              <li key={j}>
                {s.atoms[j].el}
                {j + 1} — {b.aromatic ? "aromatik" : ["", "yakka", "qo‘sh", "uchlamchi"][b.order]}
                {s.dim === 3 ? `, ${fmt(dist(a, s.atoms[j]), 3)} Å` : ""}
              </li>
            );
          })}
          {!nbs.length && <li>— (ion yoki erkin atom)</li>}
        </ul>
      </div>
    );
  }
  const b = pick.bond !== undefined ? s.bonds[pick.bond] : null;
  if (!b) return null;
  const A = s.atoms[b.a];
  const B = s.atoms[b.b];
  return (
    <div className="rounded-lg border border-accent/40 bg-paper-2 p-3">
      <div className="flex items-center justify-between">
        <p className="font-bold">
          Bog‘ {A.el}
          {b.a + 1}–{B.el}
          {b.b + 1}
        </p>
        <button className="text-xs text-muted" onClick={onClose} aria-label="Yopish">
          ✕
        </button>
      </div>
      <Row k="Bog‘ tartibi" v={["", "yakka (1)", "qo‘sh (2)", "uchlamchi (3)"][b.order]} />
      <Row k="Aromatik" v={b.aromatic ? "ha (PubChem annotatsiyasi)" : "yo‘q"} />
      {s.dim === 3 && <Row k="Uzunlik" v={`${fmt(dist(A, B), 3)} Å`} />}
      <Row k="Kovalent radiuslar yig‘indisi" v={`${fmt((BY_SYMBOL[A.el]?.covalentRadius ?? 0) + (BY_SYMBOL[B.el]?.covalentRadius ?? 0), 2)} Å`} />
      <Row k="Manba" v={b.inferred ? "atomlararo masofadan aniqlangan" : "tuzilma faylidan"} />
      {A.res && <Row k="Qoldiqlar" v={`${A.res}${A.resSeq} – ${B.res}${B.resSeq}`} />}
    </div>
  );
}
