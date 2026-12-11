"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { cleanSequence, complement } from "@/lib/lab/bio/dna";
import { defaults, type Experiment } from "@/lib/lab/bio/experiments";
import { SOURCES } from "@/lib/lab/sources";
import { cx } from "@/lib/format-utils";
import { LabClock, type QualityPreset } from "../lab-runtime";
import { LineChart } from "./chart";
import { ExperimentViz } from "./exp-viz";
import { BASE_COLOR } from "./dna-colors";

const DnaScene = dynamic(() => import("./dna-scene"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-muted">3D DNK yuklanmoqda…</div> });

export interface SavedExperiment {
  expId: string;
  title: string;
  params: Record<string, number>;
  text?: string;
  notes: string;
  summary: { label: string; value: string }[];
  at: number;
}

const STAGES = ["Kirish va maqsad", "Parametrlar", "Simulyatsiya", "Kuzatuvlar", "Xulosa va saqlash"];
const fmtNum = (v: number, step: number) => (step < 1 ? v.toFixed(step < 0.1 ? 2 : 1) : String(Math.round(v))).replace(".", ",");

export interface VizArgs {
  result: ReturnType<Experiment["run"]>;
  params: Record<string, number>;
  clock: LabClock;
  p: number;
  t: number;
}

export default function ExperimentView({
  exp,
  q,
  dark,
  initial,
  onSave,
  renderViz,
  realtime = false,
}: {
  exp: Experiment;
  q: QualityPreset;
  dark: boolean;
  initial?: SavedExperiment | null;
  onSave: (s: SavedExperiment) => void;
  /** custom (e.g. 3D) visualisation; defaults to the 2D biology visuals */
  renderViz?: (a: VizArgs) => React.ReactNode;
  /** play back in real time: the clock runs for the simulated duration in seconds */
  realtime?: boolean;
}) {
  const [params, setParams] = useState<Record<string, number>>(() => initial?.params ?? defaults(exp));
  const [text, setText] = useState(() => initial?.text ?? exp.text?.value ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [clock] = useState(() => {
    const c = new LabClock();
    c.rewind(exp.id === "circulation" ? 10 : 12);
    return c;
  });
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const result = useMemo(() => exp.run(params, text), [exp, params, text]);
  const simDuration = (result.viz.duration as number | undefined) ?? exp.duration;
  // real-time experiments: the playback lasts exactly as long as the simulated motion
  useEffect(() => {
    if (!realtime) return;
    clock.rewind(Math.max(0.5, simDuration));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- keep the UI clock in sync after a parameter change
    setT(0);
    setPlaying(false);
  }, [realtime, simDuration, clock]);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      if (clock.advance(dt)) setPlaying(false);
      setT(clock.t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [clock]);

  const p = clock.duration ? t / clock.duration : 0;
  const finished = t >= clock.duration - 1e-6 && t > 0;
  const stage = exp.id === "dna-structure" ? (touched ? 4 : 1) : finished ? 4 : t > 0 ? (playing ? 2 : 3) : touched ? 1 : 0;
  const set = (id: string, v: number) => {
    setParams((s) => ({ ...s, [id]: v }));
    setTouched(true);
    setSaved(false);
  };
  const seq = cleanSequence(text).seq;

  return (
    // Phones/tablets: scene + playback first, then parameters, charts, results. xl: three columns.
    <div className="grid gap-3 p-3 xl:grid-cols-[280px_minmax(0,1fr)_300px] xl:grid-rows-[auto_1fr]">
      {/* left: intro + params */}
      <div className="order-2 space-y-3 text-sm xl:order-none xl:col-start-1 xl:row-span-2 xl:row-start-1">
        <ol className="flex flex-wrap gap-1 text-[10px]">
          {STAGES.map((s, i) => (
            <li key={s} className={cx("rounded-full border px-2 py-0.5", i === stage ? "border-ink bg-ink text-paper" : i < stage ? "border-ok text-ok" : "border-hair text-muted")}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>
        <div>
          <h2 className="text-lg font-semibold">
            {exp.icon} {exp.title} <span className="text-xs font-normal text-muted">({exp.en})</span>
          </h2>
          <p className="mt-1 text-ink-2">{exp.intro}</p>
          <p className="mt-2">
            <b>Maqsad:</b> {exp.objective}
          </p>
          <p className="mt-1">
            <b>Boshlang‘ich sharoit:</b> {exp.initial}
          </p>
          <p className="mt-1 text-xs text-muted">
            <b>Model:</b> {exp.model}
          </p>
        </div>
        {exp.text && (
          <label className="block">
            <span className="label">{exp.text.label}</span>
            <textarea
              className="field font-mono text-sm uppercase"
              rows={3}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setTouched(true);
                setSaved(false);
              }}
              maxLength={400}
              spellCheck={false}
            />
          </label>
        )}
        {exp.params.map((d) => (
          <label key={d.id} className="block">
            <span className="flex justify-between text-xs">
              <span className="font-semibold">{d.label}</span>
              <span className="font-mono">
                {d.options ? d.options.find((o) => o.value === params[d.id])?.label : `${fmtNum(params[d.id], d.step)} ${d.unit}`}
              </span>
            </span>
            {d.options ? (
              <select className="field mt-1 !py-1 text-sm" value={params[d.id]} onChange={(e) => set(d.id, Number(e.target.value))}>
                {d.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input type="range" className="mt-1 w-full" min={d.min} max={d.max} step={d.step} value={params[d.id]} onChange={(e) => set(d.id, Number(e.target.value))} aria-label={d.label} />
            )}
            {d.hint && <span className="text-[10px] text-muted">{d.hint}</span>}
          </label>
        ))}
        {exp.params.length > 0 && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setParams(defaults(exp));
              setTouched(false);
            }}
          >
            Boshlang‘ich qiymatlar
          </button>
        )}
      </div>

      {/* centre: visualisation and playback */}
      <div className="order-1 min-w-0 space-y-3 xl:order-none xl:col-start-2 xl:row-start-1">
        <div className="lab-vp relative h-[min(340px,48svh)] min-h-[280px] overflow-hidden rounded-xl border border-hair bg-card sm:h-[380px]">
          {exp.id === "dna-structure" ? (
            seq.length ? <DnaScene seq={seq} comp={complement(seq)} q={q} dark={dark} spin={!playing} /> : <p className="grid h-full place-items-center text-sm text-muted">Ketma-ketlik kiriting (A, T, G, C).</p>
          ) : (
            renderViz ? renderViz({ result, params, clock, p, t }) : <ExperimentViz id={exp.id} result={result} params={params} p={p} t={t} duration={exp.duration} />
          )}
          <span className="pointer-events-none absolute top-2 left-2 hidden rounded bg-black/55 px-2 py-0.5 text-[10px] text-white sm:block">Model asosidagi vizualizatsiya</span>
        </div>
        {exp.id === "dna-structure" && seq.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-hair bg-card p-2 font-mono text-xs">
            <div>
              5′-{[...seq].map((b, i) => <span key={i} style={{ color: BASE_COLOR[b] }}>{b}</span>)}-3′
            </div>
            <div className="text-muted">{"   " + [...seq].map(() => "|").join("")}</div>
            <div>
              3′-{[...complement(seq)].map((b, i) => <span key={i} style={{ color: BASE_COLOR[b] }}>{b}</span>)}-5′
            </div>
          </div>
        )}
        {exp.id !== "dna-structure" && (
          <div className="rounded-xl border border-hair bg-card px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {playing ? (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    clock.pause();
                    setPlaying(false);
                  }}
                >
                  ⏸ Pauza
                </button>
              ) : (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    clock.play(speed);
                    setPlaying(true);
                  }}
                >
                  ▶ {t > 0 && !finished ? "Davom etish" : "Boshlash"}
                </button>
              )}
              <button
                className="btn btn-sm"
                onClick={() => {
                  clock.rewind();
                  setPlaying(false);
                  setT(0);
                }}
              >
                ↺ Qayta
              </button>
              <select
                className="field !w-auto !py-0.5 text-xs"
                value={speed}
                onChange={(e) => {
                  setSpeed(Number(e.target.value));
                  clock.setSpeed(Number(e.target.value));
                }}
                aria-label="Tezlik"
              >
                <option value={0.25}>0.25× (sekin)</option>
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
              </select>
              <span className="ml-auto font-mono text-xs text-muted">
                {realtime ? `${fmtNum(t, 0.01)} / ${fmtNum(simDuration, 0.01)} s (real vaqt)` : exp.timeUnit ? `${fmtNum(p * exp.duration, exp.duration <= 1 ? 0.01 : exp.duration < 20 ? 0.1 : 1)} / ${exp.duration} ${exp.timeUnit}` : ""}
              </span>
            </div>
            <input
              type="range"
              className="mt-2 w-full"
              min={0}
              max={clock.duration}
              step={0.02}
              value={t}
              onChange={(e) => {
                clock.pause();
                setPlaying(false);
                clock.set(Number(e.target.value));
                setT(clock.t);
              }}
              aria-label="Tajriba vaqt shkalasi"
            />
          </div>
        )}
      </div>

      {/* centre: charts */}
      <div className="order-3 grid min-w-0 content-start gap-3 md:grid-cols-2 xl:order-none xl:col-start-2 xl:row-start-2">
        {result.charts.map((c) => (
          <LineChart key={c.title} chart={c} playhead={p} />
        ))}
      </div>

      {/* right: results */}
      <div className="order-4 space-y-3 text-sm xl:order-none xl:col-start-3 xl:row-span-2 xl:row-start-1">
        <section>
          <h3 className="label">Natijalar (model hisobi)</h3>
          <dl className="space-y-1">
            {result.summary.map((s) => (
              <div key={s.label} className="flex justify-between gap-2 border-b border-hair py-1">
                <dt className="text-muted">{s.label}</dt>
                <dd className="text-right font-semibold">{s.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h3 className="label">Kuzatuvlar</h3>
          <ul className="list-disc space-y-1 pl-4">
            {result.observations.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </section>
        <section className={cx(stage < 4 && exp.id !== "dna-structure" && "opacity-60")}>
          <h3 className="label">Ilmiy xulosa</h3>
          <p>{stage >= 4 || exp.id === "dna-structure" ? result.conclusion : "Simulyatsiyani oxirigacha kuzating — xulosa shu yerda ochiladi."}</p>
        </section>
        <section>
          <h3 className="label">Mening kuzatuvlarim</h3>
          <textarea className="field text-sm" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Gipoteza va kuzatuvlaringizni yozing…" maxLength={2000} />
          <button
            className="btn btn-sm mt-2"
            onClick={() => {
              onSave({ expId: exp.id, title: exp.title, params, text: exp.text ? text : undefined, notes, summary: result.summary, at: Date.now() });
              setSaved(true);
            }}
          >
            💾 Tajribani saqlash
          </button>
          {saved && <span className="ml-2 text-xs text-ok">Shu qurilmada saqlandi</span>}
        </section>
        <p className="text-[11px] text-muted">
          Soddalashtirilgan ilmiy model: raqamlar o‘quv hisob-kitobi, o‘lchov natijasi emas. Manba:{" "}
          {exp.refs.map((r) => (
            <a key={r} className="link" href={SOURCES[r]?.url} target="_blank" rel="noreferrer">
              {SOURCES[r]?.title ?? r}
            </a>
          ))}
        </p>
      </div>
    </div>
  );
}
