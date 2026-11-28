"use client";

import { useMemo, useState } from "react";
import { CHI_CRIT, genotypesOf, punnett, ratio, sample, TRAITS, type Trait } from "@/lib/lab/bio/genetics";
import { cx } from "@/lib/format-utils";

const pct = (p: number) => `${(p * 100).toFixed(p * 100 % 1 ? 2 : 0).replace(".", ",")} %`;

export default function GeneticsView() {
  const [traitIds, setTraitIds] = useState<string[]>(["pea-colour", "pea-shape"]);
  const traits = traitIds.map((id) => TRAITS.find((t) => t.id === id)!);
  const [mother, setMother] = useState<string[]>(["Aa", "Bb"]);
  const [father, setFather] = useState<string[]>(["Aa", "Bb"]);
  const [n, setN] = useState(100);
  const [seed, setSeed] = useState(1);

  const setTrait = (slot: number, id: string) => {
    const next = [...traitIds];
    if (id === "") next.splice(slot, 1);
    else next[slot] = id;
    const uniq = [...new Set(next)].slice(0, 2);
    // only one X-linked trait at a time and it must be the only trait (sex determination)
    const t = uniq.map((x) => TRAITS.find((y) => y.id === x)!);
    const final = t.some((x) => x.mode === "xlinked") ? [t.find((x) => x.mode === "xlinked")!.id] : uniq;
    setTraitIds(final);
    const tt = final.map((x) => TRAITS.find((y) => y.id === x)!);
    setMother(tt.map((x) => genotypesOf(x, "♀")[1] ?? genotypesOf(x, "♀")[0]));
    setFather(tt.map((x) => genotypesOf(x, "♂")[x.mode === "xlinked" ? 0 : 1] ?? genotypesOf(x, "♂")[0]));
  };

  const res = useMemo(() => punnett({ traits, mother, father }), [traits, mother, father]);
  const smp = useMemo(() => sample(res.phenotypes, n, seed), [res, n, seed]);
  const crit = CHI_CRIT[Math.min(8, smp.df)] ?? 0;
  const colourOf = (phen: string) => {
    const parts = phen.split(", ");
    return traits[0].colour(parts[0]);
  };

  return (
    <div className="grid gap-4 p-3 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
      <aside className="space-y-3 text-sm">
        <p className="label">Belgilar (1 yoki 2 gen)</p>
        {[0, 1].map((slot) => (
          <select key={slot} className="field" value={traitIds[slot] ?? ""} onChange={(e) => setTrait(slot, e.target.value)} disabled={slot === 1 && traits.some((t) => t.mode === "xlinked")}>
            {slot === 1 && <option value="">— ikkinchi gen yo‘q (monogibrid) —</option>}
            {TRAITS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.uz}
              </option>
            ))}
          </select>
        ))}
        {traits.map((t, k) => (
          <div key={t.id} className="rounded-lg border border-hair p-2">
            <p className="text-xs font-semibold">{t.uz}</p>
            <p className="text-[11px] text-muted">{t.note}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Parent label="♀ Ona" options={genotypesOf(t, "♀")} value={mother[k]} onChange={(g) => setMother((m) => m.map((x, i) => (i === k ? g : x)))} trait={t} sex="♀" />
              <Parent label="♂ Ota" options={genotypesOf(t, "♂")} value={father[k]} onChange={(g) => setFather((m) => m.map((x, i) => (i === k ? g : x)))} trait={t} sex="♂" />
            </div>
          </div>
        ))}
      </aside>

      <div className="min-w-0">
        <p className="label">Punnet katakchasi</p>
        <div className="overflow-x-auto">
          <table className="border-collapse text-center text-xs">
            <thead>
              <tr>
                <th className="p-1 text-muted">♀ \ ♂</th>
                {res.fg.map((g, j) => (
                  <th key={j} className="min-w-16 border border-hair bg-paper-2 p-1 font-mono">
                    {g.alleles.join("")}
                    <span className="block text-[10px] font-normal text-muted">{pct(g.p)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {res.grid.map((row, i) => (
                <tr key={i}>
                  <th className="border border-hair bg-paper-2 p-1 font-mono">
                    {res.mg[i].alleles.join("")}
                    <span className="block text-[10px] font-normal text-muted">{pct(res.mg[i].p)}</span>
                  </th>
                  {row.map((c, j) => (
                    <td key={j} className="border border-hair p-1" style={{ background: `${colourOf(c.phenotype)}33` }}>
                      <span className="block font-mono font-semibold">{c.genotype.join(" ")}</span>
                      <span className="block text-[10px] text-ink-2">{c.phenotype}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-hair p-3">
            <p className="label">Fenotiplar (kutilgan)</p>
            {res.phenotypes.map(([p, q]) => (
              <div key={p} className="mb-1">
                <div className="flex justify-between text-xs">
                  <span>{p}</span>
                  <span className="font-mono">{pct(q)}</span>
                </div>
                <div className="h-2 rounded bg-paper-2">
                  <div className="h-2 rounded" style={{ width: `${q * 100}%`, background: colourOf(p) }} />
                </div>
              </div>
            ))}
            <p className="mt-1 text-xs">
              Nisbat: <b className="font-mono">{ratio(res.phenotypes.map(([, q]) => q))}</b>
            </p>
          </div>
          <div className="rounded-lg border border-hair p-3">
            <p className="label">Genotiplar (kutilgan)</p>
            <ul className="space-y-0.5 text-xs">
              {res.genotypes.map(([g, q]) => (
                <li key={g} className="flex justify-between font-mono">
                  <span>{g}</span>
                  <span>{pct(q)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs">
              Nisbat: <b className="font-mono">{ratio(res.genotypes.map(([, q]) => q))}</b>
            </p>
          </div>
        </div>
      </div>

      <aside className="space-y-3 text-sm">
        <p className="label">Tajriba: {n} ta avlod</p>
        <input type="range" min={10} max={2000} step={10} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full" aria-label="Avlodlar soni" />
        <button className="btn btn-sm" onClick={() => setSeed((s) => s + 1)}>
          🎲 Qayta chatishtirish
        </button>
        <table className="w-full text-xs">
          <thead className="text-muted">
            <tr>
              <th className="text-left">Fenotip</th>
              <th>Kuzatilgan</th>
              <th>Kutilgan</th>
            </tr>
          </thead>
          <tbody>
            {res.phenotypes.map(([p, q]) => (
              <tr key={p} className="border-t border-hair">
                <td>{p}</td>
                <td className="text-center font-mono">{smp.counts.get(p)}</td>
                <td className="text-center font-mono">{(q * n).toFixed(1).replace(".", ",")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={cx("text-xs", smp.chi <= crit ? "text-ok" : "text-accent")}>
          χ² = {smp.chi.toFixed(2).replace(".", ",")} (erkinlik darajasi {smp.df}, 5 % chegara {crit.toString().replace(".", ",")}) — {smp.chi <= crit ? "farq tasodifiy, kutilgan nisbatga mos." : "farq katta — kamdan-kam tasodif yoki noto‘g‘ri gipoteza."}
        </p>
        <p className="border-t border-hair pt-2 text-[11px] text-muted">
          Ishonchlilik: <b>2-daraja — qoidaga asoslangan model</b>. Faraz: genlar mustaqil taqsimlanadi (birikish yo‘q), barcha gametalar teng hayotchan, mutatsiya yo‘q. Tasodifiy namuna — avlodlar soni kam bo‘lganda kutilgan nisbatdan chetlanishni ko‘rsatish uchun.
        </p>
      </aside>
    </div>
  );
}

function Parent({ label, options, value, onChange, trait, sex }: { label: string; options: string[]; value: string; onChange: (g: string) => void; trait: Trait; sex: "♀" | "♂" }) {
  return (
    <label className="block text-xs">
      <span className="text-muted">{label}</span>
      <select className="field !py-1 font-mono text-xs" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((g) => (
          <option key={g} value={g}>
            {g} — {trait.phenotype(g, sex)}
          </option>
        ))}
      </select>
    </label>
  );
}
