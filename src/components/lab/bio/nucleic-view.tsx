"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { AMINO, codonTable, HELIX_FORMS, NA_BY_ID, NA_TYPES, templateOf, transcribe, translate } from "@/lib/lab/bio/nucleic";
import { cleanSequence, gcContent } from "@/lib/lab/bio/dna";
import { cx } from "@/lib/format-utils";
import { LabClock, type QualityPreset } from "../lab-runtime";

const NucleicScene = dynamic(() => import("./nucleic-scene"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-muted">3D model yuklanmoqda…</div> });

const GROUPS: [string, string][] = [
  ["dna", "DNK turlari va tuzilmalari"],
  ["rna", "RNK turlari"],
  ["process", "Jarayonlar (animatsiya)"],
];

export default function NucleicView({ q, dark, resetSignal }: { q: QualityPreset; dark: boolean; resetSignal: number }) {
  const [type, setType] = useState("b-dna");
  const [raw, setRaw] = useState("ATGGCTTTCGGAAAGCTGTGGCACTAA");
  const [labels, setLabels] = useState(true);
  const [clock] = useState(() => {
    const c = new LabClock();
    c.rewind(14);
    return c;
  });
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const info = NA_BY_ID[type];
  const isProcess = info.group === "process";
  const { seq, bad } = cleanSequence(raw);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      if (clock.advance(dt)) setPlaying(false);
      setT((old) => (Math.abs(old - clock.t) > 0.05 ? clock.t : old));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [clock]);

  const mrna = transcribe(seq);
  const tr = translate(mrna);
  const form = type === "a-dna" ? HELIX_FORMS.A : type === "z-dna" ? HELIX_FORMS.Z : type === "b-dna" ? HELIX_FORMS.B : null;

  return (
    <div className="grid lg:grid-cols-[250px_minmax(0,1fr)_340px]">
      <aside className="order-2 border-hair bg-card p-3 text-sm lg:order-1 lg:h-[78vh] lg:overflow-auto lg:border-r">
        {GROUPS.map(([g, title]) => (
          <div key={g} className="mb-3">
            <p className="label">{title}</p>
            <ul className="space-y-0.5">
              {NA_TYPES.filter((n) => n.group === g).map((n) => (
                <li key={n.id}>
                  <button
                    className={cx("w-full rounded-md px-2 py-1 text-left hover:bg-paper-2", type === n.id && "bg-paper-2 font-semibold")}
                    onClick={() => {
                      setType(n.id);
                      clock.rewind();
                      setPlaying(false);
                      setT(0);
                    }}
                  >
                    {n.uz}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <label className="block">
          <span className="label">DNK ketma-ketligi (kodlovchi zanjir, 5′→3′)</span>
          <textarea className="field font-mono text-xs uppercase" rows={3} value={raw} onChange={(e) => setRaw(e.target.value)} maxLength={300} spellCheck={false} />
        </label>
        {bad.length > 0 && <p className="text-xs text-accent">E’tiborga olinmadi: {bad.join(", ")}</p>}
        <label className="mt-2 flex items-center gap-2 text-xs">
          <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Yorliqlar
        </label>
      </aside>

      <div className="order-1 min-w-0 lg:order-2">
        <div className="lab-vp h-[58svh] min-h-[340px] bg-paper-2 lg:h-[calc(78vh-60px)]">
          <NucleicScene type={type} q={q} clock={clock} seq={seq} labels={labels} dark={dark} resetSignal={resetSignal} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-hair bg-card px-3 py-2 text-xs">
          {isProcess ? (
            <>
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
                    clock.play(1);
                    setPlaying(true);
                  }}
                >
                  ▶ {t > 0 && t < clock.duration ? "Davom etish" : "Boshlash"}
                </button>
              )}
              <input
                type="range"
                min={0}
                max={clock.duration}
                step={0.05}
                value={t}
                onChange={(e) => {
                  clock.pause();
                  setPlaying(false);
                  clock.set(Number(e.target.value));
                  setT(clock.t);
                }}
                className="flex-1"
                aria-label="Jarayon vaqt shkalasi"
              />
            </>
          ) : (
            <span className="text-muted">Sichqoncha bilan aylantiring va yaqinlashtiring. 1 birlik = 1 nm.</span>
          )}
          <span className="ml-auto rounded bg-paper-2 px-2 py-0.5 text-[10px] text-muted">Geometriya o‘lchangan spiral parametrlaridan; katta komplekslar sxematik</span>
        </div>
      </div>

      <aside className="order-3 border-hair bg-card p-4 text-sm lg:h-[78vh] lg:overflow-auto lg:border-l">
        <h3 className="font-semibold">{info.uz}</h3>
        <p className="text-xs text-muted">{info.en}</p>
        <p className="mt-2">{info.summary}</p>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-ink-2">
          {info.facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <dl className="mt-3 grid grid-cols-[90px_1fr] gap-x-2 gap-y-1 text-xs">
          <dt className="text-muted">Qayerda</dt>
          <dd>{info.where}</dd>
          <dt className="text-muted">O‘lchami</dt>
          <dd>{info.size}</dd>
        </dl>

        {form && (
          <div className="mt-4">
            <p className="label">A-, B- va Z-DNK taqqoslash</p>
            <table className="w-full text-[11px]">
              <thead className="text-muted">
                <tr>
                  <th className="text-left">Belgisi</th>
                  {(["A", "B", "Z"] as const).map((k) => (
                    <th key={k} className={cx("text-left", form.id === k && "text-accent")}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Spiral", (f) => f.hand],
                    ["Juft/o‘ram", (f) => String(f.bpTurn)],
                    ["Ko‘tarilish, nm", (f) => f.rise.toFixed(2)],
                    ["Qadam, nm", (f) => f.pitch.toFixed(2)],
                    ["Diametr, nm", (f) => String(f.diameter)],
                    ["Qiyalik", (f) => `${f.tilt}°`],
                    ["Shakar", (f) => f.sugar],
                    ["Katta ariqcha", (f) => f.majorGroove],
                    ["Kichik ariqcha", (f) => f.minorGroove],
                  ] as [string, (f: (typeof HELIX_FORMS)["B"]) => string][]
                ).map(([n, get]) => (
                  <tr key={n} className="border-t border-hair align-top">
                    <td className="py-0.5 text-muted">{n}</td>
                    {(["A", "B", "Z"] as const).map((k) => (
                      <td key={k} className="py-0.5 pr-1">
                        {get(HELIX_FORMS[k]).replace(".", ",")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[11px] text-muted">{form.where}</p>
          </div>
        )}

        {(type === "transcription" || type === "translation" || type === "mrna") && (
          <div className="mt-4 space-y-2 text-xs">
            <p className="label">Sizning ketma-ketligingiz</p>
            <p className="break-all font-mono">
              DNK (kodlovchi): 5′-{seq}-3′
              <br />
              DNK (qolip): 3′-{templateOf(seq)}-5′
              <br />
              mRNK: 5′-{mrna}-3′
            </p>
            <p>GC ulushi: {(gcContent(seq) * 100).toFixed(1).replace(".", ",")} %</p>
            {tr ? (
              <>
                <p>
                  Start kodon: {tr.start + 1}-nukleotid · kodonlar: {tr.codons.length} · {tr.stoppedBy ? `stop: ${tr.stoppedBy}` : "stop kodon topilmadi (o‘qish ketma-ketlik oxirida to‘xtadi)"}
                </p>
                <p className="font-mono">Oqsil: {[...tr.protein].map((a) => AMINO[a]?.three).join("-")}</p>
              </>
            ) : (
              <p className="text-accent">AUG start kodon topilmadi — translyatsiya boshlanmaydi.</p>
            )}
          </div>
        )}

        {type === "translation" && <CodeTable highlight={tr?.codons.map((c) => c.codon) ?? []} />}
      </aside>
    </div>
  );
}

function CodeTable({ highlight }: { highlight: string[] }) {
  const rows = codonTable();
  const set = new Set(highlight);
  return (
    <div className="mt-4">
      <p className="label">Genetik kod (standart)</p>
      <div className="grid grid-cols-4 gap-0.5 font-mono text-[10px]">
        {rows.map((r) => (
          <span key={r.codon} className={cx("rounded px-1 py-0.5", set.has(r.codon) ? "bg-accent text-paper" : r.aa === "*" ? "bg-accent-soft" : r.codon === "AUG" ? "bg-ok-soft" : "bg-paper-2")} title={AMINO[r.aa]?.uz}>
            {r.codon} {AMINO[r.aa]?.three}
          </span>
        ))}
      </div>
    </div>
  );
}
