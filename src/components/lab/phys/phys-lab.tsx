"use client";

/* Physics lab workspace: experiment library, 3D real-time scene, parameters, charts and notes. */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PHYS_BY_ID, PHYS_EXPERIMENTS } from "@/lib/lab/phys/models";
import { cx } from "@/lib/format-utils";
import { detectDevice, QUALITY, type DeviceInfo, type Quality } from "../lab-runtime";
import type { SavedExperiment, VizArgs } from "../bio/experiment-view";
import { ExperimentPicker } from "../experiment-picker";
import "../lab.css";

const Loading = () => <div className="grid h-full place-items-center text-sm text-muted">3D sahna yuklanmoqda…</div>;
const ExperimentView = dynamic(() => import("../bio/experiment-view"), { ssr: false, loading: Loading });
const PhysScene = dynamic(() => import("./phys-scenes"), { ssr: false, loading: Loading });

const GROUPS: [string, string[]][] = [
  ["Mexanika", ["incline", "projectile", "collision", "buoyancy"]],
  ["Tebranishlar va to‘lqinlar", ["pendulum", "spring", "waves"]],
  ["Elektr", ["circuit", "rc"]],
  ["Optika", ["refraction", "lens"]],
  ["Termodinamika", ["gas"]],
  ["Fizika dvigateli (Rapier)", ["rolling", "bounce"]],
];
const HISTORY_KEY = "mm-phys-history";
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

export default function PhysLab() {
  const root = useRef<HTMLDivElement>(null);
  const [expId, setExpId] = useState("pendulum");
  const [loaded, setLoaded] = useState<SavedExperiment | null>(null);
  const [history, setHistory] = useState<SavedExperiment[]>([]);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [quality, setQuality] = useState<Quality>("medium");
  const [dark, setDark] = useState(false);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    const d = detectDevice();
    const s = read<{ quality?: Quality; dark?: boolean }>(SETTINGS_KEY, {});
    /* eslint-disable react-hooks/set-state-in-effect -- one-time client-only initialisation */
    setDevice(d);
    setQuality(s.quality ?? d.recommended);
    setDark(s.dark ?? false);
    setHistory(read<SavedExperiment[]>(HISTORY_KEY, []));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    if (device) write(SETTINGS_KEY, { ...read(SETTINGS_KEY, {}), quality, dark });
  }, [quality, dark, device]);

  const exp = PHYS_BY_ID[expId];
  const q = QUALITY[quality];
  const renderViz = ({ result, params, clock }: VizArgs) =>
    device?.webgl === false ? (
      <p className="grid h-full place-items-center p-6 text-center text-sm">Brauzeringiz WebGL’ni qo‘llamaydi — grafiklar va hisob-kitoblar ishlayveradi.</p>
    ) : (
      <PhysScene scene={exp.scene} result={result} params={params} clock={clock} q={q} dark={dark} />
    );

  return (
    <div ref={root} className={cx("lab-root text-ink", dark && "lab-dark")}>
      <div className="flex flex-wrap items-center gap-2 border-b border-hair bg-card px-3 py-2">
        <Link href="/lab" className="inline-flex min-h-10 min-w-10 items-center text-sm font-bold sm:min-w-0" aria-label="Laboratoriyalar ro‘yxati">
          <span className="sm:hidden" aria-hidden>←</span>
          <span className="hidden sm:inline">
            Best <span className="text-muted">·</span> <span className="text-accent">Virtual laboratoriya</span>
          </span>
        </Link>
        <span className="chip chip-info">Fizika<span className="hidden sm:inline"> laboratoriyasi</span></span>
        <div className="relative ml-auto">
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
                <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Qorong‘i mavzu
              </label>
            </div>
          )}
        </div>
      </div>
      <ExperimentPicker
        groups={GROUPS.map(([g, ids]) => ({ label: g, items: ids.map((id) => ({ id, label: `${PHYS_BY_ID[id].icon} ${PHYS_BY_ID[id].title}` })) }))}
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
      <div className="grid lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="hidden border-hair bg-card p-2 lg:block lg:border-r">
          {GROUPS.map(([g, ids]) => (
            <div key={g} className="mb-2">
              <p className="label px-2">{g}</p>
              <ul className="space-y-0.5">
                {ids.map((id) => {
                  const e = PHYS_BY_ID[id];
                  return (
                    <li key={id}>
                      <button
                        className={cx("w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-paper-2", expId === id && !loaded && "bg-paper-2 font-semibold")}
                        onClick={() => {
                          setExpId(id);
                          setLoaded(null);
                        }}
                      >
                        {e.icon} {e.title}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <p className="label mt-3 px-2">Saqlangan tajribalar</p>
          {history.length === 0 && <p className="px-2 text-xs text-muted">Hali yo‘q.</p>}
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
          <p className="mt-3 px-2 text-[11px] text-muted">Jami {PHYS_EXPERIMENTS.length} ta tajriba. Harakat real vaqtda va haqiqiy tenglamalar bo‘yicha hisoblanadi.</p>
        </aside>
        <ExperimentView
          key={`${expId}-${loaded?.at ?? "new"}`}
          exp={exp}
          q={q}
          dark={dark}
          initial={loaded}
          realtime={!!exp.realtime}
          renderViz={renderViz}
          onSave={(s) => {
            const next = [s, ...history].slice(0, 40);
            setHistory(next);
            write(HISTORY_KEY, next);
          }}
        />
      </div>
    </div>
  );
}
