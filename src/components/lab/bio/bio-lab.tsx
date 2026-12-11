"use client";

/* Biology lab workspace: bench, 3D cell explorer, virtual microscope, anatomy, brain, experiments. */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CELL_TYPES, compareCells, ORGANELLE_BY_ID, organellesOf, type CellType } from "@/lib/lab/bio/cells";
import { BRAIN_BY_ID, BRAIN_PARTS, ORGAN_BY_ID, ORGANS, SYSTEMS, type BodySystem } from "@/lib/lab/bio/anatomy";
import { EXPERIMENTS, EXPERIMENT_BY_ID } from "@/lib/lab/bio/experiments";
import { SOURCES } from "@/lib/lab/sources";
import { cx } from "@/lib/format-utils";
import { detectDevice, QUALITY, type DeviceInfo, type Quality } from "../lab-runtime";
import { BIO_APPARATUS, BIO_APPARATUS_BY_ID, BIO_CATEGORY_UZ, BIO_VIEWS, type BioCategory, type BioView } from "./bio-bench-data";
import type { SavedExperiment } from "./experiment-view";
import { ExperimentPicker } from "../experiment-picker";
import "../lab.css";

const Loading = () => <div className="grid h-full place-items-center text-sm text-muted">3D sahna yuklanmoqda…</div>;
const BioBench = dynamic(() => import("./bio-bench"), { ssr: false, loading: Loading });
const CellScene = dynamic(() => import("./cell-scene"), { ssr: false, loading: Loading });
const AnatomyScene = dynamic(() => import("./anatomy-scene"), { ssr: false, loading: Loading });
const BrainScene = dynamic(() => import("./anatomy-scene").then((m) => m.BrainScene), { ssr: false, loading: Loading });
const MicroscopeView = dynamic(() => import("./microscope-view"), { ssr: false, loading: Loading });
const NucleicView = dynamic(() => import("./nucleic-view"), { ssr: false, loading: Loading });
const GeneticsView = dynamic(() => import("./genetics-view"), { ssr: false, loading: Loading });
const ExperimentView = dynamic(() => import("./experiment-view"), { ssr: false, loading: Loading });

type Tab = "lab" | "cell" | "nucleic" | "genetics" | "microscope" | "anatomy" | "brain" | "experiments";
const TABS: [Tab, string][] = [
  ["lab", "🧫 Laboratoriya"],
  ["cell", "🦠 Hujayra"],
  ["nucleic", "🧬 DNK va RNK"],
  ["genetics", "🧩 Genetika"],
  ["microscope", "🔬 Mikroskop"],
  ["anatomy", "🫀 Anatomiya"],
  ["brain", "🧠 Miya"],
  ["experiments", "🧪 Tajribalar"],
];
const HISTORY_KEY = "mm-bio-history";
const SETTINGS_KEY = "mm-lab-settings";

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

export default function BioLab() {
  const root = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("lab");
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [quality, setQuality] = useState<Quality>("medium");
  const [dark, setDark] = useState(false);
  const [settings, setSettings] = useState(false);
  const [reset, setReset] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  // bench
  const [benchSel, setBenchSel] = useState<string | null>(null);
  const [bioView, setBioView] = useState<BioView>("bench");
  const [viewNonce, setViewNonce] = useState(0);
  const pickView = (v: BioView) => {
    setBioView(v);
    setViewNonce((n) => n + 1);
  };
  // cell
  const [cellType, setCellType] = useState<CellType>("animal");
  const [organelle, setOrganelle] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [cellView, setCellView] = useState<"normal" | "xray">("normal");
  const [section, setSection] = useState(0);
  const [labels, setLabels] = useState(true);
  const [showCompare, setShowCompare] = useState(false);
  // anatomy
  const [systems, setSystems] = useState<Set<BodySystem>>(new Set(["skeletal", "cardiovascular", "respiratory", "digestive"]));
  const [skin, setSkin] = useState(0.35);
  const [variant, setVariant] = useState<"female" | "male">("female");
  const [organ, setOrgan] = useState<string | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [xray, setXray] = useState(false);
  const [bodySection, setBodySection] = useState(0);
  // brain
  const [brainSel, setBrainSel] = useState<string | null>(null);
  const [hideLeft, setHideLeft] = useState(false);
  // experiments
  const [expId, setExpId] = useState(EXPERIMENTS[0].id);
  const [loaded, setLoaded] = useState<SavedExperiment | null>(null);
  const [history, setHistory] = useState<SavedExperiment[]>([]);

  useEffect(() => {
    const d = detectDevice();
    const s = read<{ quality?: Quality; dark?: boolean }>(SETTINGS_KEY, {});
    /* eslint-disable react-hooks/set-state-in-effect -- one-time client-only initialisation */
    setDevice(d);
    setQuality(s.quality ?? d.recommended);
    setDark(s.dark ?? false);
    setHistory(read<SavedExperiment[]>(HISTORY_KEY, []));
    const hash = window.location.hash.slice(1) as Tab;
    if (TABS.some(([t]) => t === hash)) setTab(hash);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    if (device) write(SETTINGS_KEY, { ...read(SETTINGS_KEY, {}), quality, dark });
  }, [quality, dark, device]);
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const go = (t: Tab) => {
    setTab(t);
    try {
      window.history.replaceState(null, "", `#${t}`);
    } catch {
      /* ignore */
    }
  };
  const q = QUALITY[quality];
  const supported = device?.webgl !== false;
  const no3d = (
    <div className="grid h-full place-items-center p-6 text-center text-sm">
      <p>Brauzeringiz WebGL’ni qo‘llab-quvvatlamaydi. Mikroskop va tajribalar bo‘limlari 3D’siz ishlaydi.</p>
    </div>
  );

  const saveExp = (s: SavedExperiment) => {
    const next = [s, ...history].slice(0, 40);
    setHistory(next);
    write(HISTORY_KEY, next);
  };

  const toggleSet = <T,>(set: Set<T>, v: T) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    return n;
  };

  const viewport = "lab-vp h-[58svh] min-h-[340px] lg:h-[calc(78vh-60px)]";

  return (
    <div ref={root} className={cx("lab-root text-ink", dark && "lab-dark", fullscreen && "h-screen overflow-auto")}>
      <div className="flex flex-wrap items-center gap-2 border-b border-hair bg-card px-3 py-2">
        <Link href="/lab" className="inline-flex min-h-10 min-w-10 items-center text-sm font-bold sm:min-w-0" aria-label="Laboratoriyalar ro‘yxati">
          <span className="sm:hidden" aria-hidden>←</span>
          <span className="hidden sm:inline">
            Best <span className="text-muted">·</span> <span className="text-accent">Virtual laboratoriya</span>
          </span>
        </Link>
        <span className="chip chip-ok">Biologiya<span className="hidden sm:inline"> laboratoriyasi</span></span>
        <div className="ml-auto flex items-center gap-1">
          <button className="btn btn-ghost btn-sm" onClick={() => setReset((n) => n + 1)} title="Kamerani qaytarish">
            🎥
          </button>
          <button
            className="btn btn-ghost btn-sm"
            title="To‘liq ekran"
            onClick={async () => {
              try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await root.current?.requestFullscreen();
              } catch {
                /* not allowed */
              }
            }}
          >
            {fullscreen ? "⤡" : "⤢"}
          </button>
          <div className="relative">
            <button className="btn btn-ghost btn-sm" onClick={() => setSettings((o) => !o)} aria-expanded={settings} title="Sozlamalar">
              ⚙
            </button>
            {settings && (
              <div className="absolute right-0 z-20 mt-1 w-64 rounded-xl border border-hair bg-card p-3 text-sm shadow-xl">
                <p className="label">Grafika sifati</p>
                <div className="grid grid-cols-4 gap-1">
                  {(Object.keys(QUALITY) as Quality[]).map((k) => (
                    <button key={k} className={cx("rounded-md border px-1 py-1 text-xs", quality === k ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setQuality(k)}>
                      {QUALITY[k].label}
                    </button>
                  ))}
                </div>
                {device && <p className="mt-1 text-[11px] text-muted">Tavsiya: {QUALITY[device.recommended].label}</p>}
                <label className="mt-2 flex items-center gap-2">
                  <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Qorong‘i laboratoriya mavzusi
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-hair bg-paper px-2 py-1.5">
        {TABS.map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={cx("shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold", tab === t ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-2")} onClick={() => go(t)}>
            {l}
          </button>
        ))}
      </div>

      {tab === "microscope" && <MicroscopeView dark={dark} />}
      {tab === "nucleic" && <NucleicView q={q} dark={dark} resetSignal={reset} />}
      {tab === "genetics" && <GeneticsView />}

      {tab === "experiments" && (
        <div className="grid lg:grid-cols-[230px_minmax(0,1fr)]">
          <ExperimentPicker
            groups={[{ label: "Tajribalar", items: EXPERIMENTS.map((e) => ({ id: e.id, label: `${e.icon} ${e.title}` })) }]}
            value={expId}
            onPick={(id) => {
              setExpId(id);
              setLoaded(null);
            }}
            saved={history}
            savedAt={loaded?.at ?? null}
            onPickSaved={(at) => {
              const h = history.find((x) => x.at === at);
              if (!h) return;
              setExpId(h.expId);
              setLoaded(h);
            }}
          />
          <aside className="hidden border-hair bg-card p-2 lg:block lg:border-r">
            <p className="label px-2">Tajribalar</p>
            <ul className="space-y-0.5">
              {EXPERIMENTS.map((e) => (
                <li key={e.id}>
                  <button
                    className={cx("w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-paper-2", expId === e.id && !loaded && "bg-paper-2 font-semibold")}
                    onClick={() => {
                      setExpId(e.id);
                      setLoaded(null);
                    }}
                  >
                    {e.icon} {e.title}
                  </button>
                </li>
              ))}
            </ul>
            <p className="label mt-4 px-2">Saqlangan tajribalar</p>
            {history.length === 0 && <p className="px-2 text-xs text-muted">Hali yo‘q. Tajriba oynasidagi «Saqlash» tugmasini bosing.</p>}
            <ul className="space-y-0.5">
              {history.map((h) => (
                <li key={h.at}>
                  <button
                    className="w-full rounded-md px-2 py-1 text-left text-xs hover:bg-paper-2"
                    onClick={() => {
                      setExpId(h.expId);
                      setLoaded(h);
                    }}
                  >
                    <b>{h.title}</b>
                    <span className="block text-muted">{new Date(h.at).toLocaleString("uz-UZ")}</span>
                  </button>
                </li>
              ))}
            </ul>
            {history.length > 0 && (
              <button
                className="btn btn-ghost btn-sm mt-2"
                onClick={() => {
                  setHistory([]);
                  write(HISTORY_KEY, []);
                }}
              >
                Tozalash
              </button>
            )}
          </aside>
          <ExperimentView key={`${expId}-${loaded?.at ?? "new"}`} exp={EXPERIMENT_BY_ID[expId]} q={q} dark={dark} initial={loaded} onSave={saveExp} />
        </div>
      )}

      {["lab", "cell", "anatomy", "brain"].includes(tab) && (
        <div className="grid lg:grid-cols-[250px_minmax(0,1fr)_320px]">
          {/* left: controls */}
          <aside className="order-2 border-hair bg-card p-3 text-sm lg:order-1 lg:h-[78vh] lg:overflow-auto lg:border-r">
            {tab === "lab" && (
              <>
                <p className="label">Ko‘rinish</p>
                <div className="mb-3 grid grid-cols-2 gap-1">
                  {(Object.keys(BIO_VIEWS) as BioView[]).map((v) => (
                    <button key={v} className={cx("rounded-md border px-2 py-1 text-left text-xs", bioView === v ? "border-ink bg-ink text-paper" : "border-hair hover:bg-paper-2")} onClick={() => pickView(v)}>
                      {BIO_VIEWS[v].label}
                    </button>
                  ))}
                </div>
                <p className="mb-2 text-[11px] text-muted">Kashfiyot rejimi: jihozni ro‘yxatdan yoki sahnadan tanlang — kamera unga uchib boradi, o‘ngda ma’lumot kartasi ochiladi.</p>
                {(Object.keys(BIO_CATEGORY_UZ) as BioCategory[]).map((cat) => (
                  <div key={cat} className="mb-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{BIO_CATEGORY_UZ[cat]}</p>
                    <ul className="space-y-0.5">
                      {BIO_APPARATUS.filter((a) => a.category === cat).map((a) => (
                        <li key={a.id}>
                          <button className={cx("w-full rounded-md px-2 py-1 text-left hover:bg-paper-2", benchSel === a.id && "bg-paper-2 font-semibold")} onClick={() => setBenchSel(a.id)}>
                            {a.uz}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </>
            )}
            {tab === "cell" && (
              <>
                <p className="label">Hujayra turi</p>
                <div className="grid gap-1">
                  {CELL_TYPES.map((c) => (
                    <button
                      key={c.id}
                      className={cx("rounded-md border px-2 py-1.5 text-left", cellType === c.id ? "border-ink bg-ink text-paper" : "border-hair hover:bg-paper-2")}
                      onClick={() => {
                        setCellType(c.id);
                        setOrganelle(null);
                        setHidden(new Set());
                      }}
                    >
                      {c.uz} <span className="text-[10px] opacity-70">{c.size}</span>
                    </button>
                  ))}
                </div>
                <p className="label mt-3">Tuzilmalar (ko‘rsatish / yashirish)</p>
                <ul className="space-y-0.5">
                  {organellesOf(cellType).map((o) => (
                    <li key={o.id} className="flex items-center gap-2">
                      <input type="checkbox" checked={!hidden.has(o.id)} onChange={() => setHidden((h) => toggleSet(h, o.id))} aria-label={`${o.uz} ko‘rinishi`} />
                      <span className="inline-block size-2.5 rounded-full" style={{ background: o.color }} />
                      <button className={cx("flex-1 text-left hover:underline", organelle === o.id && "font-semibold")} onClick={() => setOrganelle(o.id)}>
                        {o.uz}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="label mt-3">Ko‘rinish</p>
                <div className="flex gap-1">
                  {(
                    [
                      ["normal", "Oddiy"],
                      ["xray", "Shaffof"],
                    ] as const
                  ).map(([v, l]) => (
                    <button key={v} className={cx("rounded-md border px-2 py-1 text-xs", cellView === v ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setCellView(v)}>
                      {l}
                    </button>
                  ))}
                </div>
                <label className="mt-3 block text-xs">
                  Kesim: {section ? "yoqilgan" : "o‘chiq"}
                  <input type="range" min={-0.9} max={0.9} step={0.05} value={section} onChange={(e) => setSection(Number(e.target.value))} className="w-full" aria-label="Kesim tekisligi" />
                </label>
                <button className="btn btn-ghost btn-sm" onClick={() => setSection(0)}>
                  Kesimni o‘chirish
                </button>
                <label className="mt-2 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Yorliqlar
                </label>
                <button className="btn btn-sm mt-3 h-auto w-full !whitespace-normal py-2 text-left" onClick={() => setShowCompare((s) => !s)}>
                  ⚖ Hayvon va o‘simlik hujayrasini taqqoslash
                </button>
              </>
            )}
            {tab === "anatomy" && (
              <>
                <p className="label">Tizimlar</p>
                <ul className="space-y-0.5">
                  {SYSTEMS.map((s) => (
                    <li key={s.id}>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={systems.has(s.id)} onChange={() => setSystems((x) => toggleSet(x, s.id))} />
                        <span className="inline-block size-2.5 rounded-full" style={{ background: s.color }} />
                        {s.uz}
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex gap-1">
                  <button className="btn btn-ghost btn-sm" onClick={() => setSystems(new Set(SYSTEMS.map((s) => s.id)))}>
                    Hammasi
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setSystems(new Set())}>
                    Hech biri
                  </button>
                </div>
                <label className="mt-3 block text-xs">
                  Teri shaffofligi
                  <input type="range" min={0} max={1} step={0.05} value={skin} onChange={(e) => setSkin(Number(e.target.value))} className="w-full" aria-label="Teri" />
                </label>
                <p className="label mt-2">Ko‘payish tizimi modeli</p>
                <div className="flex gap-1">
                  {(
                    [
                      ["female", "Ayol"],
                      ["male", "Erkak"],
                    ] as const
                  ).map(([v, l]) => (
                    <button key={v} className={cx("rounded-md border px-2 py-1 text-xs", variant === v ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setVariant(v)}>
                      {l}
                    </button>
                  ))}
                </div>
                <label className="mt-3 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} /> Rentgen (shaffof a’zolar)
                </label>
                <label className="mt-1 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Tanlangan a’zo yorlig‘i
                </label>
                <label className="mt-2 block text-xs">
                  Kesim
                  <input type="range" min={-0.6} max={0.6} step={0.02} value={bodySection} onChange={(e) => setBodySection(Number(e.target.value))} className="w-full" aria-label="Tana kesimi" />
                </label>
                <p className="label mt-3">A’zolar</p>
                <ul className="space-y-0.5">
                  {ORGANS.filter((o) => systems.has(o.system) && (!o.variant || o.variant === variant)).map((o) => (
                    <li key={o.id}>
                      <button className={cx("w-full rounded px-1 text-left hover:bg-paper-2", organ === o.id && "bg-paper-2 font-semibold")} onClick={() => setOrgan(o.id)}>
                        {o.uz}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {tab === "brain" && (
              <>
                <p className="label">Miya qismlari</p>
                <ul className="space-y-0.5">
                  {BRAIN_PARTS.map((b) => (
                    <li key={b.id} className="flex items-center gap-2">
                      <span className="inline-block size-2.5 rounded-full" style={{ background: b.color }} />
                      <button className={cx("flex-1 text-left hover:underline", brainSel === b.id && "font-semibold")} onClick={() => setBrainSel(b.id)}>
                        {b.uz.split(" (")[0]}
                      </button>
                    </li>
                  ))}
                </ul>
                <label className="mt-3 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={hideLeft} onChange={(e) => setHideLeft(e.target.checked)} /> Chap yarim sharni yashirish (ichki tuzilmalar)
                </label>
                <label className="mt-1 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} /> Shaffof ko‘rinish
                </label>
                <label className="mt-1 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Yorliqlar
                </label>
                <label className="mt-2 block text-xs">
                  Kesim
                  <input type="range" min={-1} max={1} step={0.05} value={section} onChange={(e) => setSection(Number(e.target.value))} className="w-full" aria-label="Miya kesimi" />
                </label>
              </>
            )}
          </aside>

          {/* centre: 3D */}
          <div className={cx("order-1 min-w-0 bg-paper-2 lg:order-2", viewport)}>
            {!supported
              ? no3d
              : tab === "lab"
                ? <BioBench q={q} selected={benchSel} select={setBenchSel} resetSignal={reset} view={bioView} viewNonce={viewNonce} />
                : tab === "cell"
                  ? <CellScene type={cellType} q={q} selected={organelle} onSelect={setOrganelle} hidden={hidden} view={cellView} section={section} labels={labels} resetSignal={reset} dark={dark} />
                  : tab === "anatomy"
                    ? <AnatomyScene q={q} visible={systems} skin={skin} variant={variant} selected={organ} onSelect={setOrgan} section={bodySection} xray={xray} labels={labels} resetSignal={reset} dark={dark} />
                    : <BrainScene q={q} selected={brainSel} onSelect={setBrainSel} hideLeft={hideLeft} xray={xray} labels={labels} section={section} resetSignal={reset} dark={dark} />}
          </div>

          {/* right: info */}
          <aside className="order-3 border-hair bg-card p-4 text-sm lg:h-[78vh] lg:overflow-auto lg:border-l">
            {tab === "lab" &&
              (benchSel && BIO_APPARATUS_BY_ID[benchSel] ? (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">{BIO_CATEGORY_UZ[BIO_APPARATUS_BY_ID[benchSel].category]}</p>
                  <h3 className="font-semibold">{BIO_APPARATUS_BY_ID[benchSel].uz}</h3>
                  {BIO_APPARATUS_BY_ID[benchSel].en && <p className="text-xs text-muted">{BIO_APPARATUS_BY_ID[benchSel].en}</p>}
                  <p className="mt-2 text-ink-2">
                    <b>Nima uchun:</b> {BIO_APPARATUS_BY_ID[benchSel].use}
                  </p>
                  {BIO_APPARATUS_BY_ID[benchSel].how && (
                    <p className="mt-1.5 text-ink-2">
                      <b>Qanday ishlaydi:</b> {BIO_APPARATUS_BY_ID[benchSel].how}
                    </p>
                  )}
                  {BIO_APPARATUS_BY_ID[benchSel].units && <p className="mt-1.5 text-xs text-muted">O‘lchov / birlik: {BIO_APPARATUS_BY_ID[benchSel].units}</p>}
                  {BIO_APPARATUS_BY_ID[benchSel].experiments && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {BIO_APPARATUS_BY_ID[benchSel].experiments!.map((e) => (
                        <span key={e} className="chip chip-info">
                          {e}
                        </span>
                      ))}
                    </div>
                  )}
                  {BIO_APPARATUS_BY_ID[benchSel].safety && <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">⚠ {BIO_APPARATUS_BY_ID[benchSel].safety}</p>}
                  {BIO_APPARATUS_BY_ID[benchSel].opens && (
                    <button className="btn btn-primary btn-sm mt-3" onClick={() => go(BIO_APPARATUS_BY_ID[benchSel].opens as Tab)}>
                      Ochish →
                    </button>
                  )}
                </div>
              ) : (
                <div>
                  <h3 className="font-semibold">Biologiya laboratoriyasi</h3>
                  <p className="mt-1 text-ink-2">ATLAS BIO xonasi: steril ish shkafi, inkubator, −80 °C muzlatgich, PCR va elektroforez stoli, o‘simliklar javoni, anatomiya burchagi va DNK modeli. Sahnani aylantiring, «Ko‘rinish» tugmalaridan foydalaning va jihozlarni bosing.</p>
                  <ul className="mt-2 list-disc pl-4 text-xs text-ink-2">
                    <li>3D hujayra: hayvon, o‘simlik, bakteriya — {Object.keys(ORGANELLE_BY_ID).length} ta tuzilma</li>
                    <li>Virtual mikroskop: 7 ta preparat, 4 ta obyektiv</li>
                    <li>Anatomiya: 8 ta tizim, {ORGANS.length} ta a’zo va miya bo‘limi</li>
                    <li>{EXPERIMENTS.length} ta interaktiv tajriba, grafiklar bilan</li>
                  </ul>
                </div>
              ))}
            {tab === "cell" &&
              (showCompare ? (
                <CompareCells />
              ) : organelle && ORGANELLE_BY_ID[organelle] ? (
                <OrganelleCard id={organelle} />
              ) : (
                <div>
                  <h3 className="font-semibold">{CELL_TYPES.find((c) => c.id === cellType)!.uz}</h3>
                  <p className="mt-1 text-ink-2">{CELL_TYPES.find((c) => c.id === cellType)!.note}</p>
                  <p className="mt-2 text-xs text-muted">Organoidni bosing — u yorug‘ bo‘lib, vazifasi shu yerda chiqadi. Sxematik model: o‘lchamlar masshtabda emas.</p>
                </div>
              ))}
            {tab === "anatomy" && (
              <OrganPanel
                id={organ}
                compare={compare}
                onCompare={(id) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(-3)))}
              />
            )}
            {tab === "brain" &&
              (brainSel && BRAIN_BY_ID[brainSel] ? (
                <div>
                  <h3 className="font-semibold">{BRAIN_BY_ID[brainSel].uz}</h3>
                  <p className="text-xs text-muted">{BRAIN_BY_ID[brainSel].en}</p>
                  <p className="mt-2">{BRAIN_BY_ID[brainSel].fn}</p>
                </div>
              ) : (
                <div>
                  <h3 className="font-semibold">Bosh miya</h3>
                  <p className="mt-1 text-ink-2">Kattalarda massasi ≈ 1,3–1,4 kg. Katta yarim sharlar po‘stlog‘i bo‘laklarga bo‘linadi; miyacha harakatni muvofiqlashtiradi, miya ustuni hayotiy funksiyalarni boshqaradi.</p>
                  <p className="mt-2 text-xs text-muted">Qismni bosing. Ichki tuzilmalarni ko‘rish uchun chap yarim sharni yashiring yoki kesimdan foydalaning.</p>
                </div>
              ))}
            <p className="mt-4 border-t border-hair pt-2 text-[11px] text-muted">
              O‘quv vizualizatsiyasi; tibbiy tashxis vositasi emas. Manbalar:{" "}
              <a className="link" href={tab === "cell" ? SOURCES["openstax-bio-4"].url : SOURCES["openstax-ap"].url} target="_blank" rel="noreferrer">
                {tab === "cell" ? SOURCES["openstax-bio-4"].title : SOURCES["openstax-ap"].title}
              </a>
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

function OrganelleCard({ id }: { id: string }) {
  const o = ORGANELLE_BY_ID[id];
  const where = { animal: "hayvon", plant: "o‘simlik", bacteria: "bakteriya" };
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="inline-block size-4 rounded-full" style={{ background: o.color }} />
        <h3 className="font-semibold">{o.uz}</h3>
      </div>
      <p className="text-xs text-muted">{o.en}</p>
      <p className="label mt-3">Tuzilishi</p>
      <p>{o.structure}</p>
      <p className="label mt-3">Vazifasi</p>
      <p>{o.fn}</p>
      {o.fact && <p className="mt-2 text-xs text-ink-2">💡 {o.fact}</p>}
      <p className="mt-2 text-xs text-muted">Uchraydi: {o.cells.map((c) => where[c]).join(", ")} hujayralarida</p>
    </div>
  );
}

function CompareCells() {
  const rows = compareCells("animal", "plant");
  return (
    <div>
      <h3 className="font-semibold">Hayvon va o‘simlik hujayrasi</h3>
      <table className="mt-2 w-full text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1">Tuzilma</th>
            <th>Hayvon</th>
            <th>O‘simlik</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-hair">
              <td className="py-1">{r.uz}</td>
              <td>{r.a ? "✓" : "—"}</td>
              <td>{r.b ? "✓" : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted">Darslik sxemasi bo‘yicha; masalan, o‘simliklarda lizosomaga o‘xshash vazifani vakuol bajaradi.</p>
    </div>
  );
}

function OrganPanel({ id, compare, onCompare }: { id: string | null; compare: string[]; onCompare: (id: string) => void }) {
  const o = id ? ORGAN_BY_ID[id] : null;
  const sys = o ? SYSTEMS.find((s) => s.id === o.system) : null;
  return (
    <div>
      {o && sys ? (
        <>
          <h3 className="font-semibold">{o.uz}</h3>
          <p className="text-xs text-muted">
            {o.en}
            {o.latin ? ` · ${o.latin}` : ""}
          </p>
          <span className="chip mt-2" style={{ borderColor: sys.color }}>
            {sys.uz}
          </span>
          <p className="label mt-3">Vazifasi</p>
          <p>{o.fn}</p>
          {o.facts.length > 0 && (
            <ul className="mt-2 list-disc pl-4 text-xs text-ink-2">
              {o.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
          <button className="btn btn-sm mt-3" onClick={() => onCompare(o.id)}>
            {compare.includes(o.id) ? "Taqqoslashdan olib tashlash" : "⚖ Taqqoslashga qo‘shish"}
          </button>
        </>
      ) : (
        <div>
          <h3 className="font-semibold">Inson anatomiyasi</h3>
          <p className="mt-1 text-ink-2">A’zoni bosing — kamera unga yaqinlashadi va ma’lumot chiqadi. Tizimlarni chap paneldan yoqing yoki o‘chiring.</p>
        </div>
      )}
      {compare.length > 0 && (
        <div className="mt-4 border-t border-hair pt-3">
          <p className="label">Taqqoslash</p>
          <div className="space-y-2">
            {compare.map((cid) => {
              const c = ORGAN_BY_ID[cid];
              return (
                <div key={cid} className="rounded-lg border border-hair p-2 text-xs">
                  <b>{c.uz}</b> <span className="text-muted">({SYSTEMS.find((s) => s.id === c.system)?.uz})</span>
                  <p className="mt-1">{c.fn}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
