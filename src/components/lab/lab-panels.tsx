"use client";

import { useMemo, useState } from "react";
import { FIDELITY_UZ, SAFETY_UZ, theoreticalYield, type Analysis, type Species } from "@/lib/lab/analyze";
import { CATEGORY_UZ, BY_SYMBOL } from "@/lib/lab/elements";
import { CLASS_UZ, HAZARD_UZ, SUBSTANCES, type Substance } from "@/lib/lab/compounds";
import { fmtOx, TYPE_UZ } from "@/lib/lab/reactions";
import { pubchemUrl, SOURCES } from "@/lib/lab/sources";
import { GEOMETRY_UZ, buildMolecule } from "@/lib/lab/molecule";
import { cx } from "@/lib/format-utils";
import { EquationView, F, StructuralFormula } from "./formula-text";
import { APPARATUS_BY_ID } from "./catalog";
import type { PickedAtom } from "./molecule-scene";

const STATE_UZ: Record<string, string> = { s: "qattiq", l: "suyuq", g: "gaz", aq: "eritma" };
const SOURCE_UZ: Record<Species["stateSource"], string> = { student: "siz yozgansiz", profile: "reaksiya profili", data: "modda ma’lumotlari", unknown: "noma’lum" };

export function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-b border-hair px-4 py-3 last:border-b-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-bold tracking-[0.12em] text-muted uppercase">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function FidelityBadge({ a }: { a: Analysis }) {
  const tone = { verified: "chip-ok", approximate: "chip-info", conceptual: "chip-warn", unsupported: "chip-ink" }[a.fidelity];
  return (
    <span className={cx("chip", tone)} title={FIDELITY_UZ[a.fidelity].hint}>
      {FIDELITY_UZ[a.fidelity].label}
    </span>
  );
}

export function ResultsPanel({ a }: { a: Analysis }) {
  const [masses, setMasses] = useState<Record<string, string>>({});
  const parsedMasses = useMemo(() => Object.fromEntries(Object.entries(masses).map(([k, v]) => [k, Number(v.replace(",", "."))])), [masses]);
  const yieldRes = a.status === "ok" ? theoreticalYield(a.species, parsedMasses) : null;
  if (a.status !== "ok" || !a.parsed || !a.check) return null;
  const R = a.species.filter((s) => s.side === "reactant");
  const P = a.species.filter((s) => s.side === "product");
  const charged = a.species.some((s) => s.formula.charge !== 0);
  return (
    <div>
      <Section title="Reaksiya">
        <p className="font-semibold">{a.profile?.title ?? (a.prediction ? "Bashorat qilingan reaksiya" : "Kiritilgan reaksiya")}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <FidelityBadge a={a} />
          {a.prediction && <span className="chip chip-warn">Bashorat — kafolatlangan natija emas</span>}
        </div>
        <p className="mt-2 text-xs text-muted">{FIDELITY_UZ[a.fidelity].hint}</p>
        {a.prediction && <p className="mt-1 text-xs text-muted">Qoida: {a.prediction.rule}</p>}
      </Section>

      <Section title="Massaning saqlanishi" aside={<span className="chip chip-ok">✓ Tenglashtirilgan</span>}>
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1 font-medium">Element</th>
              <th className="font-medium">Chapda</th>
              <th className="font-medium">O‘ngda</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {a.check.atoms.map((r) => (
              <tr key={r.element} className="border-t border-hair">
                <td className="py-1 font-semibold">{r.element}</td>
                <td>{r.left}</td>
                <td>{r.right}</td>
                <td className="text-right text-ok">{r.left === r.right ? "✓" : "✗"}</td>
              </tr>
            ))}
            {charged && (
              <tr className="border-t border-hair">
                <td className="py-1 font-semibold">Zaryad</td>
                <td>{a.check.charge.left}</td>
                <td>{a.check.charge.right}</td>
                <td className="text-right text-ok">✓</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">
          Stexiometrik nisbat: {a.species.map((s) => `n(${s.formula.text})`).join(" : ")} = {a.species.map((s) => s.coef).join(" : ")}
        </p>
      </Section>

      <Section title="Reaksiya turi">
        <ul className="space-y-1.5">
          {a.types.map((t) => (
            <li key={t.type} className="text-sm">
              <span className="font-semibold">{TYPE_UZ[t.type]}</span>
              <span className="block text-xs text-muted">{t.reason}</span>
            </li>
          ))}
          {!a.types.length && <li className="text-sm text-muted">Qoidalar bo‘yicha turini aniqlab bo‘lmadi.</li>}
        </ul>
      </Section>

      <Section title="Moddalar">
        <div className="space-y-2">
          {[...R, ...P].map((s) => (
            <div key={s.id} className="rounded-lg border border-hair bg-card px-3 py-2 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-base font-semibold">
                  {s.coef !== 1 && <span className="text-accent">{s.coef}</span>}
                  <F text={s.formula.text} />
                </span>
                <span className="text-[11px] text-muted">{s.side === "reactant" ? "reagent" : "mahsulot"}</span>
              </div>
              <div className="text-xs text-ink-2">{s.name}</div>
              <div className="mt-1 grid grid-cols-2 gap-x-2 text-[11px] text-muted">
                <span>M = {s.molarMass.toFixed(2)} g/mol</span>
                <span>
                  Holat: {s.state ? STATE_UZ[s.state] : "—"} <span className="opacity-70">({SOURCE_UZ[s.stateSource]})</span>
                </span>
                {s.className && <span>{s.className}</span>}
                <span>
                  Oks. daraja: {Object.entries(s.ox).map(([el, v]) => `${el} ${fmtOx(v)}`).join(", ") || "—"}
                </span>
              </div>
              {s.hazards.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {s.hazards.map((h) => (
                    <span key={h} className="chip chip-warn !px-1.5 !py-0 text-[10px]">
                      {HAZARD_UZ[h]}
                    </span>
                  ))}
                </div>
              )}
              {s.warning && <p className="mt-1 text-[11px] text-accent">{s.warning}</p>}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">M — atom massalaridan hisoblangan (IUPAC). Holat manbasi qavsda ko‘rsatilgan.</p>
      </Section>

      <Section title="Energiya (ΔH°)">
        {a.thermo.dH !== null ? (
          <>
            <p className="text-lg font-semibold tabular-nums">
              ΔH° = {a.thermo.dH > 0 ? "+" : ""}
              {String(a.thermo.dH).replace(".", ",")} kJ
            </p>
            <p className="text-xs text-muted">
              {a.thermo.dH < 0 ? "Ekzotermik — issiqlik ajraladi." : "Endotermik — issiqlik yutiladi."} Hisoblangan: ΔH° = ΣΔfH°(mahsulotlar) − ΣΔfH°(reagentlar), 298 K, ma’lumotnoma qiymatlari (NBS/CRC). Bu o‘lchov natijasi emas.
            </p>
          </>
        ) : (
          <p className="text-xs text-muted">Hisoblab bo‘lmaydi: {a.thermo.missing.join(", ")} uchun ΔfH° ma’lumoti bazada yo‘q. Qiymat o‘ylab topilmaydi.</p>
        )}
      </Section>

      <Section title="Nazariy unum kalkulyatori">
        <p className="mb-2 text-xs text-muted">Reagentlar massasini kiriting — cheklovchi reagent va mahsulotlarning nazariy massasi hisoblanadi.</p>
        <div className="space-y-1.5">
          {R.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <span className="w-20 shrink-0 font-mono">
                <F text={s.formula.text} />
              </span>
              <input inputMode="decimal" className="field !py-1 text-sm" placeholder="g" value={masses[s.id] ?? ""} onChange={(e) => setMasses((m) => ({ ...m, [s.id]: e.target.value }))} aria-label={`${s.formula.text} massasi, gramm`} />
              <span className="text-xs text-muted">g</span>
            </label>
          ))}
        </div>
        {yieldRes && (
          <div className="mt-3 rounded-lg bg-paper-2 p-3 text-sm">
            <p>
              Cheklovchi reagent:{" "}
              <b>
                <F text={a.species.find((s) => s.id === yieldRes.limiting)!.formula.text} />
              </b>
            </p>
            <ul className="mt-1 space-y-0.5 tabular-nums">
              {yieldRes.products.map((p) => (
                <li key={p.id}>
                  <F text={p.formula} />: {p.grams.toFixed(2)} g ({p.moles.toFixed(3)} mol)
                </li>
              ))}
              {yieldRes.leftovers
                .filter((l) => l.grams > 1e-6)
                .map((l) => (
                  <li key={l.id} className="text-muted">
                    Ortib qoladi: <F text={l.formula} /> {l.grams.toFixed(2)} g
                  </li>
                ))}
            </ul>
            <p className="mt-1 text-[11px] text-muted">Hisoblangan nazariy qiymat (100% unum). Amaldagi unum odatda kamroq bo‘ladi.</p>
          </div>
        )}
      </Section>
    </div>
  );
}

export function ExplainPanel({ a }: { a: Analysis }) {
  if (a.status !== "ok") return null;
  const refs = a.profile?.refs ?? ["openstax-4"];
  const qa: [string, string][] = [
    ["Nima sodir bo‘ladi?", a.explanation.what],
    ["Nega bu reaksiya boradi?", a.explanation.why],
    ["Molekulyar darajada", a.explanation.molecular],
    ["Qaysi ilmiy qonuniyat?", a.explanation.principle],
  ];
  return (
    <div>
      {qa.map(([q, text]) => (
        <Section key={q} title={q}>
          <p className="text-sm leading-relaxed">{text}</p>
        </Section>
      ))}
      <Section title="Kuzatiladigan o‘zgarishlar">
        <ul className="list-disc space-y-1 pl-4 text-sm">
          {a.observations.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-muted">3D sahnadagi rang, pufakcha, cho‘kma va harorat ko‘rsatkichi — vizual tasvir, o‘lchangan natija emas.</p>
      </Section>
      {a.warnings.length > 0 && (
        <Section title="Eslatmalar">
          <ul className="list-disc space-y-1 pl-4 text-sm text-ink-2">
            {a.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Manbalar">
        <ul className="space-y-1 text-xs">
          {refs.map((r) => (
            <li key={r}>
              <a className="link" href={SOURCES[r]?.url} target="_blank" rel="noreferrer">
                {SOURCES[r]?.title ?? r}
              </a>
            </li>
          ))}
          <li>
            <a className="link" href={SOURCES.iupac.url} target="_blank" rel="noreferrer">
              {SOURCES.iupac.title}
            </a>
          </li>
        </ul>
      </Section>
    </div>
  );
}

export function SafetyPanel({ a }: { a: Analysis }) {
  if (a.status !== "ok") return null;
  const tone = { low: "chip-ok", caution: "chip-info", danger: "chip-warn", restricted: "chip-ink" }[a.safety.level];
  return (
    <div>
      <Section title="Xavfsizlik darajasi">
        <span className={cx("chip", tone)}>{SAFETY_UZ[a.safety.level]}</span>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
          {a.safety.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
          {!a.safety.notes.length && <li>Bazadagi ma’lumotlarga ko‘ra alohida xavf belgilari yo‘q.</li>}
        </ul>
      </Section>
      <Section title="Muhim">
        <p className="text-sm leading-relaxed text-ink-2">
          Bu virtual o‘quv simulyatsiyasi. U haqiqiy jihozlarga ulanmaydi va real laboratoriya uchun ko‘rsatma emas. Har qanday real tajriba faqat o‘qituvchi nazoratida, himoya vositalari bilan bajariladi.
        </p>
      </Section>
    </div>
  );
}

export function SubstanceCard({ s, onAdd }: { s: Substance; onAdd?: () => void }) {
  const mol = buildMolecule(s.smiles);
  return (
    <div>
      <Section title="Modda">
        <p className="font-mono text-xl font-semibold">
          <F text={s.formula} />
        </p>
        <p className="text-sm">{s.uz}</p>
        <p className="text-xs text-muted">{s.en}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          <span className="chip">{CLASS_UZ[s.cls]}</span>
          <span className="chip">Standart holat: {STATE_UZ[s.std]}</span>
          <span className="chip">Suvda: {{ s: "eriydi", sl: "kam eriydi", i: "erimaydi", r: "reaksiyaga kirishadi", m: "aralashadi" }[s.sol]}</span>
        </div>
        {onAdd && (
          <button className="btn btn-sm mt-3" onClick={onAdd}>
            + Tenglamaga qo‘shish
          </button>
        )}
      </Section>
      <Section title="Struktura formula">
        <div className="flex justify-center text-ink">
          <StructuralFormula smiles={s.smiles} />
        </div>
        {mol.ionic && <p className="text-[11px] text-muted">Ion birikma: bitta formula birligi ko‘rsatilgan (haqiqatda kristall panjara).</p>}
      </Section>
      <Section title="Ma’lumotlar">
        <ul className="space-y-0.5 text-xs">
          {Object.entries(s.dHf).map(([st, v]) => (
            <li key={st}>
              ΔfH°({st}) = {v} kJ/mol <span className="text-muted">(NBS/CRC)</span>
            </li>
          ))}
          {s.haz.map((h) => (
            <li key={h} className="text-accent">
              ⚠ {HAZARD_UZ[h]}
            </li>
          ))}
          <li>
            <a className="link" href={pubchemUrl(s.en)} target="_blank" rel="noreferrer">
              PubChem’da ko‘rish ↗
            </a>
          </li>
        </ul>
      </Section>
    </div>
  );
}

export function AtomCard({ atom, a }: { atom: PickedAtom; a: Analysis }) {
  const e = BY_SYMBOL[atom.el];
  const sp = a.species[atom.species];
  const ox = sp?.ox[atom.el];
  const mol = sp?.sub ? buildMolecule(sp.sub.smiles) : null;
  const lp = mol?.atoms.find((x) => x.el === atom.el && x.degree === atom.degree)?.lonePairs ?? 0;
  const geo = atom.degree >= 2 ? GEOMETRY_UZ[`${atom.degree}-${lp}`] : null;
  const role = atom.degree === 0 ? (atom.charge ? "Ion (alohida zarracha)" : "Alohida atom") : atom.degree >= 2 ? `Markaziy atom — ${atom.degree} ta bog‘` : "Chetki atom — 1 ta bog‘";
  return (
    <div>
      <Section title="Tanlangan atom">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-full text-lg font-bold text-black" style={{ background: e?.color }}>
            {atom.el}
          </span>
          <div>
            <p className="font-semibold">
              {e?.uz} <span className="text-xs text-muted">({e?.en})</span>
            </p>
            <p className="text-xs text-muted">{e ? CATEGORY_UZ[e.category] : ""}</p>
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted">Tartib raqami</dt>
          <dd>{e?.z}</dd>
          <dt className="text-muted">Atom massasi</dt>
          <dd>
            {e?.mass}
            {e?.estimatedMass && " (massa soni)"}
          </dd>
          <dt className="text-muted">Davr / guruh</dt>
          <dd>
            {e?.period} / {e?.group ?? "f-blok"}
          </dd>
          <dt className="text-muted">Elektromanfiylik</dt>
          <dd>{e?.electronegativity ?? "—"}</dd>
          <dt className="text-muted">Molekulada</dt>
          <dd>
            <F text={sp?.formula.text ?? ""} />
          </dd>
          <dt className="text-muted">Oksidlanish darajasi</dt>
          <dd>{ox !== undefined ? fmtOx(ox) : "—"}</dd>
        </dl>
        <p className="mt-2 text-sm">{role}</p>
        {geo && <p className="text-xs text-muted">Atrof geometriyasi (VSEPR): {geo}</p>}
      </Section>
    </div>
  );
}

export function ApparatusCard({ id, onMove, onRotate, onReset }: { id: string; onMove: (dx: number, dz: number) => void; onRotate: () => void; onReset: () => void }) {
  const info = APPARATUS_BY_ID[id.split(":")[0]];
  if (!info) return null;
  return (
    <div>
      <Section title="Tanlangan jihoz">
        <p className="font-semibold">{info.uz}</p>
        <p className="text-xs text-muted">{info.en}</p>
        <p className="mt-2 text-sm">{info.use}</p>
        <p className="mt-1 text-xs text-muted">Material: {info.material}</p>
      </Section>
      <Section title="Joylashuv">
        <div className="grid w-36 grid-cols-3 gap-1">
          <span />
          <button className="btn btn-sm" aria-label="Orqaga surish" onClick={() => onMove(0, -0.03)}>
            ↑
          </button>
          <span />
          <button className="btn btn-sm" aria-label="Chapga surish" onClick={() => onMove(-0.03, 0)}>
            ←
          </button>
          <button className="btn btn-sm" aria-label="45° burish" onClick={onRotate}>
            ⟲
          </button>
          <button className="btn btn-sm" aria-label="O‘ngga surish" onClick={() => onMove(0.03, 0)}>
            →
          </button>
          <span />
          <button className="btn btn-sm" aria-label="Oldinga surish" onClick={() => onMove(0, 0.03)}>
            ↓
          </button>
          <span />
        </div>
        <button className="btn btn-ghost btn-sm mt-2" onClick={onReset}>
          Joyiga qaytarish
        </button>
      </Section>
    </div>
  );
}

export function SubstanceList({ onPick }: { onPick: (s: Substance) => void }) {
  const [q, setQ] = useState("");
  const list = SUBSTANCES.filter((s) => {
    const k = q.trim().toLowerCase();
    return !k || s.formula.toLowerCase().includes(k) || s.uz.toLowerCase().includes(k) || s.en.toLowerCase().includes(k);
  });
  return (
    <div className="p-3">
      <input className="field mb-2 !py-1.5 text-sm" placeholder="Qidirish: NaCl, sulfat, kislota…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Moddalarni qidirish" />
      <ul className="space-y-0.5">
        {list.map((s) => (
          <li key={s.formula}>
            <button className="flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-paper-2" onClick={() => onPick(s)}>
              <span className="w-20 shrink-0 font-mono font-semibold">
                <F text={s.formula} />
              </span>
              <span className="truncate text-xs text-ink-2">{s.uz}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="px-2 text-xs text-muted">Topilmadi. Bazada {SUBSTANCES.length} ta modda bor.</li>}
      </ul>
    </div>
  );
}

export { EquationView };
