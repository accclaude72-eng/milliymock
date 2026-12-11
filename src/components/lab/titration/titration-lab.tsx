"use client";

/* Virtual titration: burette, Erlenmeyer flask on a stirrer, indicator colours, live pH curve. */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ANALYTES, curve, equivalenceVolume, indicatorColor, indicatorSuitable, INDICATORS, keyPoints, pHAt, titrantOf, type TitrationSetup } from "@/lib/lab/titration";
import { prettyFormula } from "@/lib/lab/formula";
import { cx } from "@/lib/format-utils";
import { LineChart } from "../bio/chart";
import { detectDevice, QUALITY, type DeviceInfo, type Quality } from "../lab-runtime";
import "../lab.css";

const TitrationScene = dynamic(() => import("./titration-scene"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-muted">3D sahna yuklanmoqda…</div> });

const BURETTE_ML = 50;
const fmt = (x: number, d = 2) => x.toFixed(d).replace(".", ",");

export default function TitrationLab() {
  const [analyteId, setAnalyteId] = useState("acetic");
  const [ca, setCa] = useState(0.1);
  const [va, setVa] = useState(25);
  const [ct, setCt] = useState(0.1);
  const [indId, setIndId] = useState("phenolphthalein");
  const [vt, setVt] = useState(0);
  const [rate, setRate] = useState(0);
  const [readings, setReadings] = useState<{ v: number; pH: number; note: string }[]>([]);
  const [prediction, setPrediction] = useState("");
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [quality, setQuality] = useState<Quality>("medium");
  const vtRef = useRef(0);

  useEffect(() => {
    const d = detectDevice();
    let q: Quality = d.recommended;
    try {
      q = (JSON.parse(localStorage.getItem("mm-lab-settings") ?? "{}") as { quality?: Quality }).quality ?? q;
    } catch {
      /* ignore */
    }
    /* eslint-disable react-hooks/set-state-in-effect -- one-time client-only initialisation */
    setDevice(d);
    setQuality(q);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const analyte = ANALYTES.find((a) => a.id === analyteId)!;
  const setup: TitrationSetup = useMemo(() => ({ analyte, ca, va, ct }), [analyte, ca, va, ct]);
  const ind = INDICATORS.find((i) => i.id === indId)!;
  const ve = equivalenceVolume(setup);
  const maxV = Math.min(BURETTE_ML, Math.max(ve * 2, ve + 5));
  const fullCurve = useMemo(() => curve(setup, maxV), [setup, maxV]);
  const kp = useMemo(() => keyPoints(setup), [setup]);
  const pH = pHAt(setup, vt);
  const colour = indicatorColor(ind, pH);
  const suitable = indicatorSuitable(setup, ind);
  const tit = titrantOf(analyte);

  // continuous dripping (drops of 0.05 mL)
  useEffect(() => {
    vtRef.current = vt;
  }, [vt]);
  useEffect(() => {
    if (!rate) return;
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const next = Math.min(BURETTE_ML, vtRef.current + rate * dt);
      vtRef.current = next;
      setVt(next);
      if (next >= BURETTE_ML) setRate(0);
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [rate]);

  const add = (ml: number) => setVt((v) => Math.min(BURETTE_ML, Math.round((v + ml) * 100) / 100));
  const resetRun = () => {
    setRate(0);
    setVt(0);
    setReadings([]);
  };
  const record = () => setReadings((r) => [...r, { v: vt, pH, note: colour.alpha > 0.15 ? "rang o‘zgargan" : "" }]);
  const exportCsv = () => {
    const rows = [["V (titrant), mL", "pH (model)", "Izoh"], ...readings.map((r) => [r.v.toFixed(2), r.pH.toFixed(2), r.note])];
    const csv = "﻿" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "titrlash.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const done = vt > ve * 1.05;
  return (
    <div className="lab-root text-ink">
      <div className="flex flex-wrap items-center gap-2 border-b border-hair bg-card px-3 py-2">
        <Link href="/lab" className="inline-flex min-h-10 min-w-10 items-center text-sm font-bold sm:min-w-0" aria-label="Laboratoriyalar ro‘yxati">
          <span className="sm:hidden" aria-hidden>←</span>
          <span className="hidden sm:inline">
            Best <span className="text-muted">·</span> <span className="text-accent">ATLAS LAB</span>
          </span>
        </Link>
        <span className="chip chip-info">Titrlash laboratoriyasi</span>
        <select className="field ml-auto !w-auto !py-1 text-xs" value={quality} onChange={(e) => setQuality(e.target.value as Quality)} aria-label="Grafika sifati">
          {(Object.keys(QUALITY) as Quality[]).map((k) => (
            <option key={k} value={k}>
              {QUALITY[k].label}
              {device?.recommended === k ? " (tavsiya)" : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="grid lg:grid-cols-[270px_minmax(0,1fr)_330px]">
        <aside className="order-2 space-y-3 border-hair bg-card p-3 text-sm lg:order-1 lg:border-r">
          <label className="block">
            <span className="label">Kolbadagi modda (analit)</span>
            <select className="field" value={analyteId} onChange={(e) => (setAnalyteId(e.target.value), resetRun())}>
              {ANALYTES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.uz}
                </option>
              ))}
            </select>
          </label>
          <Num label="Analit konsentratsiyasi" unit="mol/L" value={ca} min={0.01} max={1} step={0.01} onChange={(v) => (setCa(v), resetRun())} />
          <Num label="Analit hajmi" unit="mL" value={va} min={5} max={100} step={1} onChange={(v) => (setVa(v), resetRun())} />
          <Num label={`Titrant (${prettyFormula(tit.formula)}) konsentratsiyasi`} unit="mol/L" value={ct} min={0.01} max={1} step={0.01} onChange={(v) => (setCt(v), resetRun())} />
          <label className="block">
            <span className="label">Indikator</span>
            <select className="field" value={indId} onChange={(e) => setIndId(e.target.value)}>
              {INDICATORS.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.uz}
                </option>
              ))}
            </select>
          </label>
          {suitable !== null && <p className={cx("text-xs", suitable ? "text-ok" : "text-accent")}>{suitable ? "✓ Bu indikatorning o‘tish oralig‘i ekvivalentlik nuqtasidagi keskin sakrashga to‘g‘ri keladi." : "⚠ Bu indikator bu titrlash uchun mos emas: rang ekvivalentlik nuqtasidan uzoqda o‘zgaradi."}</p>}
          <label className="block">
            <span className="label">Gipoteza (oldindan bashorat)</span>
            <textarea className="field text-xs" rows={2} value={prediction} onChange={(e) => setPrediction(e.target.value)} placeholder="Ekvivalentlik nuqtasida pH qancha bo‘ladi deb o‘ylaysiz?" />
          </label>
          {prediction && done && (
            <p className="rounded bg-paper-2 p-2 text-xs">
              Model natijasi: ekvivalentlikda pH = <b>{fmt(kp.pHeq)}</b>. Bashoratingiz bilan solishtiring.
            </p>
          )}
        </aside>

        <div className="order-1 min-w-0 lg:order-2">
          <div className="lab-vp relative h-[52svh] min-h-[340px] bg-paper-2">
            {device?.webgl === false ? (
              <p className="grid h-full place-items-center text-sm">WebGL yo‘q — grafik va jadval ishlayveradi.</p>
            ) : (
              <TitrationScene q={QUALITY[quality]} vt={vt} capacity={BURETTE_ML} dripping={rate > 0} colour={colour.color} alpha={colour.alpha} vFlask={va + vt} analyte={analyte.formula} titrant={tit.formula} ca={ca} ct={ct} pH={pH} />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 border-t border-hair bg-card px-3 py-2 text-xs">
            <span className="font-semibold">Byuretkadan qo‘shish:</span>
            {[0.05, 0.1, 0.5, 1, 5].map((v) => (
              <button key={v} className="btn btn-sm" onClick={() => add(v)} disabled={vt >= BURETTE_ML}>
                +{fmt(v, v < 0.1 ? 2 : 1)} mL
              </button>
            ))}
            {rate ? (
              <button className="btn btn-sm" onClick={() => setRate(0)}>
                ⏸ Kranni yopish
              </button>
            ) : (
              <>
                <button className="btn btn-primary btn-sm" onClick={() => setRate(0.4)} disabled={vt >= BURETTE_ML}>
                  ▶ Tomchilatish (0,4 mL/s)
                </button>
                <button className="btn btn-sm" onClick={() => setRate(2)} disabled={vt >= BURETTE_ML}>
                  ⏩ Tez (2 mL/s)
                </button>
              </>
            )}
            <button className="btn btn-ghost btn-sm" onClick={resetRun}>
              ↺ Qayta
            </button>
            <span className="ml-auto font-mono">
              V = {fmt(vt)} mL · pH = {fmt(pH)}
            </span>
          </div>
          <div className="grid gap-3 p-3 md:grid-cols-2">
            <LineChart
              chart={{
                title: "Titrlash egri chizig‘i",
                x: `V(${tit.formula}), mL`,
                y: "pH",
                yMax: 14,
                series: [
                  { label: "Model (zaryad balansi)", color: "#2563eb", points: fullCurve },
                  ...(readings.length ? [{ label: "Sizning o‘lchashlaringiz", color: "#ea580c", points: readings.map((r) => [r.v, r.pH] as [number, number]) }] : []),
                ],
                marker: [vt, pH],
              }}
            />
            <div className="rounded-lg border border-hair bg-card p-2 text-xs">
              <div className="mb-1 flex items-center justify-between">
                <b>O‘lchashlar jurnali</b>
                <span className="flex gap-1">
                  <button className="btn btn-sm" onClick={record}>
                    ✎ Yozib olish
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={!readings.length}>
                    CSV
                  </button>
                </span>
              </div>
              <div className="max-h-48 overflow-auto">
                <table className="w-full tabular-nums">
                  <thead className="text-muted">
                    <tr>
                      <th className="text-left">V, mL</th>
                      <th className="text-left">pH</th>
                      <th className="text-left">Izoh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {readings.map((r, i) => (
                      <tr key={i} className="border-t border-hair">
                        <td>{fmt(r.v)}</td>
                        <td>{fmt(r.pH)}</td>
                        <td>{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!readings.length && <p className="text-muted">Titrant qo‘shib, «Yozib olish»ni bosing.</p>}
              </div>
            </div>
          </div>
        </div>

        <aside className="order-3 space-y-3 border-hair bg-card p-4 text-sm lg:border-l">
          <section>
            <p className="label">Hisob (model)</p>
            <dl className="grid grid-cols-[150px_1fr] gap-x-2 gap-y-1 text-xs">
              <dt className="text-muted">Analit miqdori</dt>
              <dd>{fmt((ca * va) / 1000 * 1000, 3)} mmol</dd>
              <dt className="text-muted">Ekvivalentlik hajmi</dt>
              <dd className="font-semibold">{fmt(ve)} mL</dd>
              <dt className="text-muted">Boshlang‘ich pH</dt>
              <dd>{fmt(kp.pH0)}</dd>
              <dt className="text-muted">Yarim ekvivalentlikda</dt>
              <dd>
                {fmt(kp.pHhalf)}
                {analyte.K !== Infinity && <span className="text-muted"> {analyte.kind === "acid" ? "(= pKa)" : "(= pKa(NH₄⁺))"}</span>}
              </dd>
              <dt className="text-muted">Ekvivalentlikda pH</dt>
              <dd className="font-semibold">{fmt(kp.pHeq)}</dd>
              <dt className="text-muted">Joriy pH</dt>
              <dd>{fmt(pH)}</dd>
              <dt className="text-muted">Kolbadagi hajm</dt>
              <dd>{fmt(va + vt, 1)} mL</dd>
            </dl>
          </section>
          <section className="text-xs leading-relaxed text-ink-2">
            <p className="label">Tushuntirish</p>
            {analyte.kind === "acid" && analyte.K === Infinity && <p>Kuchli kislota kuchli asos bilan titrlanganda ekvivalentlikda faqat NaCl va suv qoladi — pH = 7. Sakrash keng (≈ 4–10), shuning uchun fenolftalein ham, metiloranj ham yaroqli.</p>}
            {analyte.kind === "acid" && analyte.K !== Infinity && <p>Kuchsiz kislotada bufer sohasi hosil bo‘ladi (CH₃COOH / CH₃COO⁻). Ekvivalentlikda atsetat ioni gidrolizlanadi, shuning uchun pH &gt; 7 — indikator sifatida fenolftalein to‘g‘ri, metiloranj noto‘g‘ri.</p>}
            {analyte.kind === "base" && analyte.K === Infinity && <p>Kuchli asos kuchli kislota bilan titrlanganda ekvivalentlikda pH = 7.</p>}
            {analyte.kind === "base" && analyte.K !== Infinity && <p>Ammiak — kuchsiz asos. Ekvivalentlikda NH₄⁺ ioni kislotali muhit hosil qiladi (pH &lt; 7) — metil qizil yoki metiloranj mos.</p>}
          </section>
          <p className="border-t border-hair pt-2 text-[11px] text-muted">
            Ishonchlilik: <b>3-daraja — ma’lumotga asoslangan hisob</b>. pH zaryad balansi tenglamasini sonli yechish bilan topiladi (ideal suyultirilgan eritma, 25 °C, Kw = 10⁻¹⁴, aktivlik koeffitsiyentlari hisobga olinmagan). Indikator rangi — o‘tish oralig‘ida chiziqli aralashtirilgan illyustratsiya.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Num({ label, unit, value, min, max, step, onChange }: { label: string; unit: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-xs">
      <span className="flex justify-between">
        <span className="font-semibold">{label}</span>
        <span className="font-mono">
          {fmt(value, step < 1 ? 2 : 0)} {unit}
        </span>
      </span>
      <input type="range" className="w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </label>
  );
}
