"use client";

/*
 * Chemistry lab workspace: equation input → analysis → 3D bench + molecular viewer driven by one
 * simulation clock, with results / explanation / inspector / safety panels and a timeline.
 */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { computeQuantities, type Amount } from "@/lib/lab/quantities";
import { analyzeEquation, EXAMPLES, FIDELITY_UZ, type Analysis, type TimelineStep } from "@/lib/lab/analyze";
import { equationText } from "@/lib/lab/equation";
import type { Substance } from "@/lib/lab/compounds";
import { cx } from "@/lib/format-utils";
import { APPARATUS, CATEGORY_UZ, type ApparatusCategory } from "./catalog";
import { EquationView, F, StructuralFormula } from "./formula-text";
import { ApparatusCard, AtomCard, ExplainPanel, FidelityBadge, ResultsPanel, SafetyPanel, Section, SubstanceCard, SubstanceList } from "./lab-panels";
import { CAMERA_VIEWS, type CameraView } from "./bench-scene-views";
import { CanvasRegistry, detectDevice, LabClock, QUALITY, type DeviceInfo, type Quality } from "./lab-runtime";
import type { MolMode, PickedAtom } from "./molecule-scene";
import "./lab.css";

const Loading = () => <div className="grid h-full place-items-center text-sm text-muted">3D sahna yuklanmoqda…</div>;
const BenchScene = dynamic(() => import("./bench-scene"), { ssr: false, loading: Loading });
const MoleculeScene = dynamic(() => import("./molecule-scene"), { ssr: false, loading: Loading });

const HISTORY_KEY = "mm-lab-history";
const SETTINGS_KEY = "mm-lab-settings";

interface HistoryItem {
  input: string;
  balanced: boolean;
  title: string;
  fidelity: string;
  at: number;
}

const readJSON = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJSON = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode */
  }
};

const INITIAL = "HCl + NaOH -> NaCl + H2O";
const INSERTS = ["→", "⇌", "+", "↑", "↓", "(aq)", "(s)", "(l)", "(g)", "^2+", "^-", "·", "->[t]"];
type View = "bench" | "molecule" | "split";
type LeftTab = "examples" | "apparatus" | "substances" | "history";
type RightTab = "results" | "explain" | "inspect" | "safety";

export default function ChemLab() {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [canvases] = useState(() => new CanvasRegistry());

  const [input, setInput] = useState(INITIAL);
  const [analysis, setAnalysis] = useState<Analysis | null>(() => analyzeEquation(INITIAL));
  const [duration, setDuration] = useState(() => analysis?.experiment?.duration ?? 10);
  const [clock] = useState(() => {
    const c = new LabClock();
    c.rewind(duration);
    return c;
  });
  const [amounts, setAmounts] = useState<Record<string, Amount>>({});
  const qty = useMemo(() => (analysis ? computeQuantities(analysis, amounts) : null), [analysis, amounts]);
  const [undo, setUndo] = useState<{ stack: string[]; i: number }>({ stack: [INITIAL], i: 0 });
  // Coarse playback state only — it changes a few times per run. The running time itself is shown
  // by <ClockTime>/<ClockSlider>, which re-render on their own; re-rendering this whole page ~11×/s
  // during playback blocked the main thread for 60–170 ms per update (measured on Intel UHD).
  const [stepIdx, setStepIdx] = useState(-1);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);
  const stepsRef = useRef<TimelineStep[] | undefined>(undefined);
  const syncPhase = useCallback(() => {
    const ph = phaseOf(clock.t, stepsRef.current, clock.duration);
    setStepIdx(ph.idx);
    setStarted(ph.started);
    setDone(ph.done);
  }, [clock]);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [log, setLog] = useState<{ t: number; label: string }[]>([]);
  const [view, setView] = useState<View>("split");
  const [molMode, setMolMode] = useState<MolMode | "structural">("ball");
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [quality, setQuality] = useState<Quality>("medium");
  const [dark, setDark] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState<PickedAtom | null>(null);
  const [substance, setSubstance] = useState<Substance | null>(null);
  const [offsets, setOffsets] = useState<Record<string, { dx: number; dz: number; rot: number }>>({});
  const [leftTab, setLeftTab] = useState<LeftTab>("examples");
  const [rightTab, setRightTab] = useState<RightTab>("results");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [resetSignal, setResetSignal] = useState(0);
  const [camView, setCamView] = useState<CameraView>("overview");
  const [viewNonce, setViewNonce] = useState(0);
  const [dragMode, setDragMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [project, setProject] = useState("Mening tajribam");
  const [toast, setToast] = useState<string | null>(null);

  // device probe + saved settings (client only)
  useEffect(() => {
    const d = detectDevice();
    const saved = readJSON<{ quality?: Quality; dark?: boolean; reduced?: boolean }>(SETTINGS_KEY, {});
    /* eslint-disable react-hooks/set-state-in-effect -- one-time client-only initialisation */
    setDevice(d);
    setQuality(saved.quality ?? d.recommended);
    setDark(saved.dark ?? false);
    setReduced(saved.reduced ?? d.reducedMotion);
    setHistory(readJSON<HistoryItem[]>(HISTORY_KEY, []));
    if (window.innerWidth < 1100) setView("bench");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    if (device) writeJSON(SETTINGS_KEY, { quality, dark, reduced });
  }, [quality, dark, reduced, device]);

  // simulation loop (independent from the canvases so both views stay in sync)
  const lastStep = useRef<string | null>(null);
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    let lastUi = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      if (clock.advance(dt)) setPlaying(false);
      if (now - lastUi > 90) {
        lastUi = now;
        syncPhase(); // React skips the render when nothing changed
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [clock, syncPhase]);

  // event log: record each timeline step the first time it is reached
  const steps = analysis?.experiment?.steps;
  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);
  useEffect(() => {
    if (!steps || !started) return;
    const cur = steps[stepIdx] ?? (done ? steps[steps.length - 1] : undefined);
    if (cur && cur.id !== lastStep.current) {
      lastStep.current = cur.id;
      setLog((l) => (l.some((x) => x.label === cur.label) ? l : [...l, { t: cur.t0, label: cur.label }]));
    }
  }, [stepIdx, started, done, steps]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const run = (text: string, balanced = false, record = true) => {
      const a = analyzeEquation(text, { useBalanced: balanced });
      setAnalysis(a);
      setAmounts({});
      clock.rewind(a.experiment?.duration ?? 10);
      setDuration(clock.duration);
      setPlaying(false);
      setStepIdx(a.experiment ? 0 : -1);
      setStarted(false);
      setDone(false);
      setLog([]);
      lastStep.current = null;
      setPicked(null);
      setSelected(null);
      if (a.status === "ok" || a.status === "unbalanced") setRightTab("results");
      if (record) {
        setUndo((u) => {
          const stack = [...u.stack.slice(0, u.i + 1), text].slice(-50);
          return { stack, i: stack.length - 1 };
        });
      }
      return a;
  };

  const ok = analysis?.status === "ok";
  const play = () => {
    if (!ok) return;
    clock.play(speed);
    setPlaying(true);
  };
  const pause = () => {
    clock.pause();
    setPlaying(false);
  };
  const reset = () => {
    clock.rewind();
    setPlaying(false);
    syncPhase();
    setLog([]);
    lastStep.current = null;
  };
  const setSpeedBoth = (s: number) => {
    setSpeed(s);
    clock.setSpeed(s);
  };

  const saveToHistory = () => {
    if (!analysis || analysis.status !== "ok") return;
    const item: HistoryItem = { input: analysis.input, balanced: !!analysis.suggestion, title: project.trim() || analysis.profile?.title || "Tajriba", fidelity: analysis.fidelity, at: Date.now() };
    const next = [item, ...history.filter((h) => !(h.input === item.input && h.title === item.title))].slice(0, 40);
    setHistory(next);
    writeJSON(HISTORY_KEY, next);
    flash("Tajriba shu qurilmada saqlandi");
  };

  // finished run → automatic history entry
  const finished = ok && done;
  const autoSaved = useRef<string | null>(null);
  useEffect(() => {
    if (finished && analysis && autoSaved.current !== analysis.input + analysis.fidelity) {
      autoSaved.current = analysis.input + analysis.fidelity;
      const item: HistoryItem = { input: analysis.input, balanced: !!analysis.suggestion, title: analysis.profile?.title ?? "Tajriba", fidelity: analysis.fidelity, at: Date.now() };
      setHistory((h) => {
        const next = [item, ...h.filter((x) => x.input !== item.input)].slice(0, 40);
        writeJSON(HISTORY_KEY, next);
        return next;
      });
    }
  }, [finished, analysis]);

  const doUndo = (dir: -1 | 1) => {
    const i = undo.i + dir;
    if (i < 0 || i >= undo.stack.length) return;
    setUndo({ ...undo, i });
    setInput(undo.stack[i]);
    run(undo.stack[i], false, false);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen();
    } catch {
      flash("Brauzer to‘liq ekran rejimiga ruxsat bermadi");
    }
  };
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const screenshot = () => {
    const c = view === "molecule" ? canvases.get("mol") : (canvases.get("bench") ?? canvases.get("mol"));
    if (!c) return flash("Avval 3D sahna yuklansin");
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `best-lab-${Date.now()}.png`;
    a.click();
  };

  const insert = (s: string) => {
    const el = inputRef.current;
    if (!el) return setInput((v) => v + s);
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const next = input.slice(0, start) + s + input.slice(end);
    setInput(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + s.length, start + s.length);
    });
  };

  const q = QUALITY[reduced ? "low" : quality];
  const supported = device?.webgl !== false;
  const step = steps?.[stepIdx] ?? (finished ? steps?.[steps.length - 1] : undefined);
  const selectApparatus = (id: string | null) => {
    setSelected(id);
    if (id) {
      setPicked(null);
      setSubstance(null);
      setRightTab("inspect");
    }
  };

  const benchView = (
    <div className="relative h-full min-h-0">
      {supported ? (
        <BenchScene
          analysis={ok ? analysis : null}
          qty={ok ? qty : null}
          amounts={amounts}
          clock={clock}
          q={q}
          selected={selected}
          select={selectApparatus}
          offsets={offsets}
          reduced={reduced}
          resetSignal={resetSignal}
          onCanvas={(c) => canvases.set("bench", c)}
          view={camView}
          viewNonce={viewNonce}
          onMoveObject={dragMode ? (id, dx, dz) => setOffsets((o) => ({ ...o, [id]: { dx, dz, rot: o[id]?.rot ?? 0 } })) : undefined}
        />
      ) : (
        <NoWebGL />
      )}
      <span className="pointer-events-none absolute top-2 left-2 rounded bg-black/55 px-2 py-0.5 text-[11px] text-white">Laboratoriya stoli</span>
    </div>
  );
  const molView = (
    <div className="relative h-full min-h-0">
      {ok && analysis ? (
        molMode === "structural" ? (
          <div className="flex h-full flex-wrap content-center items-center justify-center gap-4 overflow-auto p-4 text-ink">
            {analysis.species.map((s) =>
              s.sub ? (
                <figure key={s.id} className="text-center">
                  <StructuralFormula smiles={s.sub.smiles} size={150} />
                  <figcaption className="font-mono text-sm">
                    <F text={s.formula.text} />
                  </figcaption>
                </figure>
              ) : (
                <figure key={s.id} className="w-[150px] text-center text-xs text-muted">
                  <p className="font-mono text-base text-ink">
                    <F text={s.formula.text} />
                  </p>
                  Bazada tuzilishi yo‘q — struktura chizilmaydi.
                </figure>
              ),
            )}
          </div>
        ) : supported ? (
          <MoleculeScene
            analysis={analysis}
            clock={clock}
            q={q}
            mode={molMode}
            resetSignal={resetSignal}
            onPick={(a) => {
              setPicked(a);
              if (a) {
                setSelected(null);
                setSubstance(null);
                setRightTab("inspect");
              }
            }}
            picked={picked?.index ?? null}
            dark={dark}
            onCanvas={(c) => canvases.set("mol", c)}
          />
        ) : (
          <NoWebGL />
        )
      ) : (
        <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">Tenglama to‘g‘ri va tenglashtirilgan bo‘lsa, molekulalar shu yerda paydo bo‘ladi.</div>
      )}
      <span className="pointer-events-none absolute top-2 left-2 rounded bg-black/55 px-2 py-0.5 text-[11px] text-white">Molekulyar ko‘rinish</span>
      {ok && (
        <div className="lab-chips absolute bottom-2 left-2 z-[6] flex max-w-[calc(100%-4.5rem)] gap-1 overflow-x-auto rounded-lg bg-card/90 p-1 text-xs shadow">
          {(
            [
              ["ball", "Shar-tayoqcha"],
              ["space", "Fazoviy"],
              ["structural", "Struktura"],
              ["particle", "Zarrachalar"],
            ] as const
          ).map(([m, l]) => (
            <button key={m} className={cx("shrink-0 rounded px-2 py-1", molMode === m ? "bg-ink text-paper" : "hover:bg-paper-2")} onClick={() => setMolMode(m)} aria-pressed={molMode === m}>
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div ref={rootRef} className={cx("lab-root text-ink", dark && "lab-dark", fullscreen && "h-screen overflow-auto")}>
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-hair bg-card px-3 py-2">
        <Link href="/lab" className="inline-flex min-h-10 min-w-10 items-center text-sm font-bold sm:min-w-0" aria-label="Laboratoriyalar ro‘yxati">
          <span className="sm:hidden" aria-hidden>←</span>
          <span className="hidden sm:inline">
            Best <span className="text-muted">·</span> <span className="text-accent">Virtual laboratoriya</span>
          </span>
        </Link>
        <span className="chip chip-info">Kimyo<span className="hidden sm:inline"> laboratoriyasi</span></span>
        <input className="field hidden !w-44 !py-1 text-sm sm:block" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Loyiha nomi" />
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <button className="btn btn-sm" onClick={saveToHistory} disabled={!ok} title="Tajribani tarixga saqlash">
            💾 Saqlash
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => doUndo(-1)} disabled={undo.i <= 0} title="Bekor qilish">
            ↶
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => doUndo(1)} disabled={undo.i >= undo.stack.length - 1} title="Qaytarish">
            ↷
          </button>
          <button className="btn btn-ghost btn-sm" onClick={screenshot} disabled={!supported} title="3D sahnani rasm sifatida yuklab olish">
            📷
          </button>
          <button className="btn btn-ghost btn-sm" onClick={toggleFullscreen} title="To‘liq ekran">
            {fullscreen ? "⤡" : "⤢"}
          </button>
          <div className="relative">
            <button className="btn btn-ghost btn-sm" onClick={() => setSettingsOpen((o) => !o)} aria-expanded={settingsOpen} title="Sozlamalar">
              ⚙
            </button>
            {settingsOpen && (
              <div className="absolute right-0 z-20 mt-1 w-72 rounded-xl border border-hair bg-card p-3 text-sm shadow-xl">
                <p className="label">Grafika sifati</p>
                <div className="grid grid-cols-4 gap-1">
                  {(Object.keys(QUALITY) as Quality[]).map((k) => (
                    <button key={k} className={cx("rounded-md border px-1 py-1 text-xs", quality === k ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setQuality(k)}>
                      {QUALITY[k].label}
                    </button>
                  ))}
                </div>
                {device && (
                  <p className="mt-1 text-[11px] text-muted">
                    Tavsiya: <b>{QUALITY[device.recommended].label}</b> {device.renderer ? `(${device.renderer.slice(0, 42)})` : ""}
                  </p>
                )}
                <label className="mt-3 flex items-center gap-2">
                  <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} /> Kam effekt rejimi
                </label>
                <label className="mt-1 flex items-center gap-2">
                  <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Qorong‘i laboratoriya mavzusi
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* equation bar */}
      <div className="border-b border-hair bg-paper px-3 py-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(input);
          }}
        >
          <input
            ref={inputRef}
            className="field min-w-0 flex-1 font-mono text-base"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tenglama yozing, masalan: 2H2 + O2 -> 2H2O   yoki faqat reagentlar: Zn + HCl"
            aria-label="Kimyoviy tenglama"
            spellCheck={false}
            autoComplete="off"
          />
          <button className="btn btn-primary shrink-0 !px-3 sm:!px-5" type="submit" aria-label="Tahlil qilish">
            <span className="sm:hidden">▶</span>
            <span className="hidden sm:inline">Tahlil qilish</span>
          </button>
        </form>
        <div className="lab-chips mt-2 flex gap-1 overflow-x-auto sm:flex-wrap">
          {INSERTS.map((s) => (
            <button key={s} type="button" className="shrink-0 rounded-md border border-hair bg-card px-2 py-0.5 font-mono text-xs hover:bg-paper-2" onClick={() => insert(s)} title={`“${s}” qo‘shish`}>
              {s}
            </button>
          ))}
          <span className="ml-1 hidden self-center text-[11px] text-muted sm:inline">Zaryad: SO4^2-, Fe^3+, Na+ · Kristallogidrat: CuSO4*5H2O · Shart: -&gt;[MnO2]</span>
        </div>
        {analysis && <StatusBar a={analysis} onBalance={() => run(input, true, false)} onEdit={() => inputRef.current?.focus()} />}
      </div>

      {/* main grid */}
      <div className="grid lg:grid-cols-[250px_minmax(0,1fr)_340px]">
        {/* left sidebar */}
        <aside className="order-3 border-hair bg-card lg:order-1 lg:h-[72vh] lg:overflow-auto lg:border-r">
          <Tabs
            value={leftTab}
            onChange={setLeftTab}
            items={[
              ["examples", "Misollar"],
              ["apparatus", "Jihozlar"],
              ["substances", "Moddalar"],
              ["history", "Tarix"],
            ]}
          />
          {leftTab === "examples" && (
            <ul className="space-y-1 p-2">
              {EXAMPLES.map((e) => (
                <li key={e.id}>
                  <button
                    className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-paper-2"
                    onClick={() => {
                      setInput(e.equation);
                      run(e.equation);
                    }}
                  >
                    <span className="block text-sm font-medium">{e.title}</span>
                    <span className="block truncate font-mono text-[11px] text-muted">{e.equation}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {leftTab === "apparatus" && (
            <div className="p-2">
              <p className="px-2 pb-2 text-[11px] text-muted">Kashfiyot rejimi: jihozni ro‘yxatdan yoki sahnadan tanlang — kamera unga uchib boradi va ma’lumot kartasi ochiladi.</p>
              {(Object.keys(CATEGORY_UZ) as ApparatusCategory[]).map((cat) => (
                <div key={cat} className="mb-2">
                  <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{CATEGORY_UZ[cat]}</p>
                  <ul className="space-y-0.5">
                    {APPARATUS.filter((ap) => ap.category === cat).map((ap) => (
                      <li key={ap.id}>
                        <button className={cx("w-full rounded-md px-2 py-1 text-left text-sm hover:bg-paper-2", selected === ap.id && "bg-paper-2 font-semibold")} onClick={() => selectApparatus(ap.id)}>
                          {ap.uz}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {leftTab === "substances" && (
            <SubstanceList
              onPick={(s) => {
                setSubstance(s);
                setSelected(null);
                setPicked(null);
                setRightTab("inspect");
              }}
            />
          )}
          {leftTab === "history" && (
            <div className="p-2">
              {history.length === 0 && <p className="p-2 text-sm text-muted">Hali saqlangan tajriba yo‘q. Simulyatsiya oxirigacha o‘tganda u avtomatik saqlanadi.</p>}
              <ul className="space-y-1">
                {history.map((h) => (
                  <li key={h.at}>
                    <button
                      className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-paper-2"
                      onClick={() => {
                        setInput(h.input);
                        run(h.input, h.balanced);
                      }}
                    >
                      <span className="block text-sm font-medium">{h.title}</span>
                      <span className="block truncate font-mono text-[11px] text-muted">{h.input}</span>
                      <span className="text-[10px] text-muted">{new Date(h.at).toLocaleString("uz-UZ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {history.length > 0 && (
                <button
                  className="btn btn-ghost btn-sm mt-2"
                  onClick={() => {
                    setHistory([]);
                    writeJSON(HISTORY_KEY, []);
                  }}
                >
                  Tarixni tozalash
                </button>
              )}
              <p className="mt-2 px-2 text-[11px] text-muted">Tarix faqat shu brauzerda saqlanadi.</p>
            </div>
          )}
        </aside>

        {/* centre: viewport */}
        <div className="order-1 flex min-w-0 flex-col lg:order-2">
          <div className="flex items-center gap-1 border-b border-hair bg-card px-2 py-1 text-xs">
            {(
              [
                ["bench", "🧪 Stol"],
                ["molecule", "⚛ Molekulalar"],
                ["split", "◧ Ikkalasi"],
              ] as const
            ).map(([v, l]) => (
              <button key={v} className={cx("rounded px-2 py-1", view === v ? "bg-ink text-paper" : "hover:bg-paper-2")} onClick={() => setView(v)} aria-pressed={view === v}>
                {l}
              </button>
            ))}
            {analysis?.status === "ok" && <span className="ml-auto truncate text-muted">{FIDELITY_UZ[analysis.fidelity].label}</span>}
          </div>
          <div className={cx("lab-vp grid h-[56svh] min-h-[340px] bg-paper-2 lg:h-[calc(72vh-150px)]", view === "split" && "grid-rows-2 md:grid-cols-2 md:grid-rows-1")}>
            {(view === "bench" || view === "split") && benchView}
            {(view === "molecule" || view === "split") && <div className={cx("min-h-0", view === "split" && "border-t border-hair md:border-t-0 md:border-l")}>{molView}</div>}
          </div>

          {/* bottom: controls + timeline + log */}
          <div className="border-t border-hair bg-card px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {playing ? (
                <button className="btn btn-sm" onClick={pause}>
                  ⏸ Pauza
                </button>
              ) : (
                <button className="btn btn-primary btn-sm" onClick={play} disabled={!ok}>
                  ▶ {started && !finished ? "Davom etish" : "Boshlash"}
                </button>
              )}
              <button className="btn btn-sm" onClick={reset} disabled={!ok}>
                ↺ Qayta
              </button>
              <label className="flex items-center gap-1 text-xs">
                Tezlik
                <select className="field !w-auto !py-0.5 text-xs" value={speed} onChange={(e) => setSpeedBoth(Number(e.target.value))}>
                  <option value={0.25}>0.25× (sekin)</option>
                  <option value={0.5}>0.5×</option>
                  <option value={1}>1×</option>
                  <option value={2}>2×</option>
                </select>
              </label>
              <button
                className="btn btn-sm"
                disabled={!ok}
                title="0,5 s oldinga (pauzada)"
                onClick={() => {
                  pause();
                  clock.set(clock.t + 0.5);
                  syncPhase();
                }}
              >
                ⏭ Qadam
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => setResetSignal((n) => n + 1)}>
                🎥 Kamera
              </button>
              <select className="field !w-auto !py-0.5 text-xs" value={camView} onChange={(e) => (setCamView(e.target.value as CameraView), setViewNonce((n) => n + 1))} aria-label="Kamera ko‘rinishi">
                {(Object.keys(CAMERA_VIEWS) as CameraView[]).map((k) => (
                  <option key={k} value={k}>
                    {CAMERA_VIEWS[k].label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-xs" title="Tanlangan jihozni stol ustida sichqoncha bilan suring (0,5 cm qadam bilan)">
                <input type="checkbox" checked={dragMode} onChange={(e) => setDragMode(e.target.checked)} /> Surish rejimi
              </label>
              <ClockTime clock={clock} duration={duration} />
            </div>
            <ClockSlider
              clock={clock}
              duration={duration}
              disabled={!ok}
              onScrub={(v) => {
                pause();
                clock.set(v);
                syncPhase();
              }}
            />
            {steps && (
              <ol className="mt-1 flex gap-1 overflow-x-auto text-[11px]">
                {steps.map((s, i) => (
                  <li key={s.id} className={cx("shrink-0 rounded-full border px-2 py-0.5", step?.id === s.id ? "border-ink bg-ink text-paper" : finished || (stepIdx >= 0 && i < stepIdx) ? "border-ok text-ok" : "border-hair text-muted")}>
                    {i + 1}. {s.label}
                  </li>
                ))}
              </ol>
            )}
            {log.length > 0 && (
              <div className="mt-1 max-h-14 overflow-auto font-mono text-[11px] text-muted">
                {log.map((l) => (
                  <div key={l.label}>
                    [{l.t.toFixed(1)} s] {l.label}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* right sidebar */}
        <aside className="order-2 border-hair bg-card lg:order-3 lg:h-[72vh] lg:overflow-auto lg:border-l">
          <Tabs
            value={rightTab}
            onChange={setRightTab}
            items={[
              ["results", "Natija"],
              ["explain", "Tushuntirish"],
              ["inspect", "Tanlangan"],
              ["safety", "Xavfsizlik"],
            ]}
          />
          {analysis && rightTab === "results" && (analysis.status === "ok" ? <ResultsPanel key={analysis.input + analysis.fidelity} a={analysis} amounts={amounts} setAmounts={setAmounts} qty={qty} /> : <p className="p-4 text-sm text-muted">{analysis.message}</p>)}
          {analysis && rightTab === "explain" && (analysis.status === "ok" ? <ExplainPanel a={analysis} /> : <p className="p-4 text-sm text-muted">Avval tenglamani to‘g‘rilang.</p>)}
          {rightTab === "inspect" &&
            (selected ? (
              <ApparatusCard
                id={selected}
                onMove={(dx, dz) => setOffsets((o) => ({ ...o, [selected]: { dx: (o[selected]?.dx ?? 0) + dx, dz: (o[selected]?.dz ?? 0) + dz, rot: o[selected]?.rot ?? 0 } }))}
                onRotate={() => setOffsets((o) => ({ ...o, [selected]: { dx: o[selected]?.dx ?? 0, dz: o[selected]?.dz ?? 0, rot: (o[selected]?.rot ?? 0) + Math.PI / 4 } }))}
                onReset={() =>
                  setOffsets((o) => {
                    const n = { ...o };
                    delete n[selected];
                    return n;
                  })
                }
              />
            ) : picked && analysis ? (
              <AtomCard atom={picked} a={analysis} />
            ) : substance ? (
              <SubstanceCard
                s={substance}
                onAdd={() => {
                  setInput((v) => (v.trim() ? `${v.trim()} + ${substance.formula}` : substance.formula));
                  inputRef.current?.focus();
                }}
              />
            ) : (
              <Section title="Tanlangan obyekt">
                <p className="text-sm text-muted">3D sahnadagi jihozni yoki molekuladagi atomni bosing, yoki chap paneldan modda tanlang.</p>
              </Section>
            ))}
          {analysis && rightTab === "safety" && (analysis.status === "ok" ? <SafetyPanel a={analysis} /> : <p className="p-4 text-sm text-muted">Tenglama tahlil qilingach ko‘rsatiladi.</p>)}
        </aside>
      </div>

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-paper shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div role="tablist" className="sticky top-0 z-10 flex border-b border-hair bg-card">
      {items.map(([v, l]) => (
        <button key={v} role="tab" aria-selected={value === v} className={cx("flex-1 px-2 py-2 text-xs font-semibold", value === v ? "border-b-2 border-accent text-ink" : "text-muted hover:text-ink")} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

function StatusBar({ a, onBalance, onEdit }: { a: Analysis; onBalance: () => void; onEdit: () => void }) {
  if (a.status === "error") {
    return (
      <div className="mt-3 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-sm" role="alert">
        <b>Xato:</b> {a.message}
      </div>
    );
  }
  if (a.status === "prediction-none") {
    return (
      <div className="mt-3 rounded-lg border border-hair bg-paper-2 px-3 py-2 text-sm" role="status">
        <b>Bashorat yo‘q:</b> {a.message}
      </div>
    );
  }
  if (a.status === "unbalanced") {
    const sug = a.suggestion;
    return (
      <div className="mt-3 rounded-lg border border-warn/50 bg-warn-soft px-3 py-2 text-sm" role="alert">
        <p className="font-semibold">✗ {a.message}</p>
        {a.parsed && (
          <p className="mt-1">
            Sizning tenglamangiz: <EquationView eq={a.parsed} className="font-mono" />
          </p>
        )}
        {a.check && (
          <p className="mt-1 text-xs text-ink-2">
            {a.check.atoms
              .filter((x) => x.left !== x.right)
              .map((x) => `${x.element}: chapda ${x.left}, o‘ngda ${x.right}`)
              .join(" · ")}
            {a.check.charge.left !== a.check.charge.right && ` · zaryad: ${a.check.charge.left} ≠ ${a.check.charge.right}`}
          </p>
        )}
        {sug && "error" in sug ? (
          <p className="mt-1 text-xs">{sug.error}</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm" onClick={onBalance}>
              ⚖ Avtomatik tenglashtirish
            </button>
            <button className="btn btn-sm" onClick={onEdit}>
              ✎ Qo‘lda tahrirlash
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="chip chip-ok">✓ Tenglashtirilgan</span>
      <FidelityBadge a={a} />
      {a.prediction && <span className="chip chip-warn">Bashorat</span>}
      {a.suggestion && a.input !== equationText(a.parsed!, false) && (
        <span className="text-xs text-muted">
          Asl tenglama: <span className="font-mono">{a.input}</span>
        </span>
      )}
      <span className="font-mono">{a.parsed && <EquationView eq={a.parsed} />}</span>
    </div>
  );
}

function NoWebGL() {
  return (
    <div className="grid h-full place-items-center p-6 text-center text-sm">
      <div>
        <p className="font-semibold">Brauzeringiz WebGL’ni qo‘llab-quvvatlamaydi</p>
        <p className="mt-1 text-muted">3D sahna o‘rniga tahlil, struktura formulalar va hisob-kitoblar ishlayveradi. Brauzerni yangilang yoki apparat tezlatishni yoqing.</p>
      </div>
    </div>
  );
}

/** Which timeline step is active at time t (−1 after the last step). */
function phaseOf(t: number, steps: TimelineStep[] | undefined, duration: number) {
  const idx = steps ? steps.findIndex((st) => t >= st.t0 && t < st.t1) : -1;
  return { idx, started: t > 0, done: t > 0 && t >= duration - 0.001 };
}

/** Reads the clock ~11×/s; only this tiny component re-renders. */
function useClockT(clock: LabClock) {
  const [t, setT] = useState(clock.t);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      if (now - last > 90) {
        last = now;
        setT(clock.t);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [clock]);
  return t;
}

function ClockTime({ clock, duration }: { clock: LabClock; duration: number }) {
  const t = useClockT(clock);
  return (
    <span className="ml-auto font-mono text-xs text-muted tabular-nums">
      {t.toFixed(1)} / {duration.toFixed(1)} s
    </span>
  );
}

function ClockSlider({ clock, duration, disabled, onScrub }: { clock: LabClock; duration: number; disabled: boolean; onScrub: (v: number) => void }) {
  const t = useClockT(clock);
  return (
    <input
      type="range"
      className="mt-2 w-full accent-[var(--color-accent)]"
      min={0}
      max={duration}
      step={0.05}
      value={t}
      disabled={disabled}
      onChange={(e) => onScrub(Number(e.target.value))}
      aria-label="Tajriba vaqt shkalasi"
    />
  );
}
