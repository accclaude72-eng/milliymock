"use client";

import { useState } from "react";
import { FIDELITY_UZ, SAFETY_UZ, type Analysis, type Species } from "@/lib/lab/analyze";
import { defaultAmount, fmtSig, MOLAR_VOLUME, type Amount, type QuantityResult } from "@/lib/lab/quantities";
import { CATEGORY_UZ, BY_SYMBOL } from "@/lib/lab/elements";
import { CLASS_UZ, HAZARD_UZ, SUBSTANCES, type Substance } from "@/lib/lab/compounds";
import { fmtOx, TYPE_UZ } from "@/lib/lab/reactions";
import { pubchemUrl, SOURCES } from "@/lib/lab/sources";
import { GEOMETRY_UZ, buildMolecule } from "@/lib/lab/molecule";
import { cx } from "@/lib/format-utils";
import { EquationView, F, StructuralFormula } from "./formula-text";
import { curve, MODEL_UZ, TEXTURE_UZ, type ReactionDynamics } from "@/lib/lab/dynamics";
import { APPARATUS_BY_ID, CATEGORY_UZ as APPARATUS_CATEGORY_UZ, isFixed } from "./catalog";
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

export function ResultsPanel({ a, amounts, setAmounts, qty }: { a: Analysis; amounts: Record<string, Amount>; setAmounts: (f: (m: Record<string, Amount>) => Record<string, Amount>) => void; qty: QuantityResult | null }) {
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

      {qty && <QuantitiesSection a={a} amounts={amounts} setAmounts={setAmounts} q={qty} />}
    </div>
  );
}

function NumField({ value, onChange, unit, label }: { value: number; onChange: (v: number) => void; unit: string; label: string }) {
  const [txt, setTxt] = useState(String(value).replace(".", ","));
  return (
    <label className="flex items-center gap-1 text-xs">
      <input
        inputMode="decimal"
        className="field !w-20 !py-1 text-sm"
        value={txt}
        aria-label={label}
        onChange={(e) => {
          setTxt(e.target.value);
          const v = Number(e.target.value.replace(",", "."));
          if (Number.isFinite(v) && v > 0 && v < 1e5) onChange(v);
        }}
      />
      <span className="text-muted">{unit}</span>
    </label>
  );
}

const KIND_UZ = { solution: "eritma", solid: "qattiq modda", gas: "gaz", liquid: "suyuqlik" } as const;

function QuantitiesSection({ a, amounts, setAmounts, q }: { a: Analysis; amounts: Record<string, Amount>; setAmounts: (f: (m: Record<string, Amount>) => Record<string, Amount>) => void; q: QuantityResult }) {
  const R = a.species.filter((s) => s.side === "reactant");
  const set = (id: string, patch: Partial<Amount>, s: Species) => setAmounts((m) => ({ ...m, [id]: { ...(m[id] ?? defaultAmount(s)), ...patch } }));
  const name = (id: string) => a.species.find((s) => s.id === id)?.formula.text ?? "";
  return (
    <Section title="Miqdorlar va real hisob">
      <p className="mb-2 text-xs text-muted">Laboratoriyadagi kabi miqdorlarni kiriting. Barcha natijalar shu miqdorlardan hisoblanadi va 3D stolda ham ko‘rsatiladi.</p>
      <div className="space-y-2">
        {R.map((s) => {
          const am = amounts[s.id] ?? defaultAmount(s);
          return (
            <div key={s.id} className="rounded-lg border border-hair p-2">
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <b className="font-mono">
                  <F text={s.formula.text} />
                </b>
                <span className="text-[11px] text-muted">{KIND_UZ[am.kind]}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {am.kind === "solution" && (
                  <>
                    <NumField key={`c${s.id}`} value={am.conc} unit="mol/L" label={`${s.formula.text} konsentratsiyasi`} onChange={(v) => set(s.id, { conc: v }, s)} />
                    <NumField key={`v${s.id}`} value={am.volume} unit="mL" label={`${s.formula.text} hajmi`} onChange={(v) => set(s.id, { volume: v }, s)} />
                  </>
                )}
                {am.kind === "solid" && <NumField value={am.mass} unit="g" label={`${s.formula.text} massasi`} onChange={(v) => set(s.id, { mass: v }, s)} />}
                {am.kind === "gas" && <NumField value={am.volume} unit="L (25 °C)" label={`${s.formula.text} hajmi`} onChange={(v) => set(s.id, { volume: v }, s)} />}
                {am.kind === "liquid" && <NumField value={am.volume} unit="mL" label={`${s.formula.text} hajmi`} onChange={(v) => set(s.id, { volume: v }, s)} />}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 space-y-1 rounded-lg bg-paper-2 p-3 text-sm tabular-nums">
        <p>
          Cheklovchi reagent:{" "}
          <b className="font-mono">
            <F text={name(q.limiting ?? "")} />
          </b>{" "}
          <span className="text-xs text-muted">(reaksiya darajasi ξ = {fmtSig(q.extent)} mol)</span>
        </p>
        {q.reactants
          .filter((r) => r.left > 1e-9)
          .map((r) => (
            <p key={r.id} className="text-xs text-muted">
              Ortib qoladi: <F text={r.formula} /> — {fmtSig(r.left)} mol
            </p>
          ))}
        <p className="pt-1 text-xs font-semibold text-ink-2">Hosil bo‘ladi:</p>
        <ul className="space-y-0.5 text-xs">
          {q.products.map((p) => (
            <li key={p.id}>
              <F text={p.formula} />: {fmtSig(p.moles)} mol = {fmtSig(p.grams)} g{p.gasLitres !== null ? ` = ${fmtSig(p.gasLitres)} L gaz` : ""}
            </li>
          ))}
        </ul>
        {q.gasLitres > 0 && <p className="text-xs">Ajraladigan gaz: <b>{fmtSig(q.gasLitres)} L</b> <span className="text-muted">(ideal gaz, 25 °C, 1 atm: {fmtSig(MOLAR_VOLUME, 4)} L/mol)</span></p>}
        {q.precipitateGrams > 0 && <p className="text-xs">Cho‘kma massasi: <b>{fmtSig(q.precipitateGrams)} g</b></p>}
        {q.heatKJ !== null && (
          <p className="text-xs">
            Issiqlik: <b>{q.heatKJ > 0 ? "ajraladi" : "yutiladi"} {fmtSig(Math.abs(q.heatKJ))} kJ</b>
          </p>
        )}
        {q.deltaT !== null && q.tEnd !== null && (
          <p className="text-xs">
            Eritma harorati: <b>{fmtSig(q.tStart, 3)} → {fmtSig(q.tEnd, 3)} °C</b> (ΔT = {q.deltaT > 0 ? "+" : ""}
            {fmtSig(q.deltaT, 2)} °C)
          </p>
        )}
        {q.pH && (
          <div className="text-xs">
            pH:{" "}
            {q.pH.before.map((b) => (
              <span key={b.id} className="mr-2">
                <F text={b.formula} /> eritmasi {fmtSig(b.pH, 2)}
              </span>
            ))}
            {q.pH.after !== null && (
              <span>
                → aralashmada <b>{fmtSig(q.pH.after, 2)}</b>
              </span>
            )}
          </div>
        )}
        <p className="pt-1 text-[11px] text-muted">Hisoblangan qiymatlar (100 % unum, ideal sharoit, issiqlik yo‘qotilmaydi, eritma zichligi ≈ 1 g/mL, solishtirma issiqlik sig‘imi 4,18 J/(g·K)). Haqiqiy tajribada natija biroz farq qiladi.</p>
      </div>
    </Section>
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
      {a.experiment && <DynamicsSection d={a.experiment.dynamics} />}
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

/** How this reaction unfolds: kinetic model, real duration, extent/rate curve, visual signature. */
function DynamicsSection({ d }: { d: ReactionDynamics }) {
  const pts = curve(d, 60);
  const W = 260;
  const H = 70;
  const path = (k: 1 | 2) => pts.map(([u, xi, r], i) => `${i ? "L" : "M"}${(u * W).toFixed(1)},${(H - (k === 1 ? xi : r) * (H - 6) - 3).toFixed(1)}`).join(" ");
  const m = MODEL_UZ[d.model];
  return (
    <Section title="Reaksiya dinamikasi">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="chip chip-info">{m.label}</span>
        <span className={cx("chip", d.source === "curated" ? "chip-ok" : "chip-warn")}>{d.source === "curated" ? "Shu reaksiya uchun profil" : "Qoidalar asosida chiqarilgan"}</span>
      </div>
      <p className="mt-2 text-sm">{d.signature}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Reaksiya darajasi va tezligi vaqt bo‘yicha">
        <rect x={0} y={0} width={W} height={H} rx={6} className="fill-paper-2" />
        <path d={path(2)} fill="none" stroke="#f59e0b" strokeWidth={1.6} strokeDasharray="4 3" />
        <path d={path(1)} fill="none" stroke="#2563eb" strokeWidth={2.2} />
      </svg>
      <p className="mt-1 flex gap-3 text-[11px] text-muted">
        <span><span className="text-[#2563eb]">━</span> reaksiya darajasi ξ</span>
        <span><span className="text-[#f59e0b]">┅</span> tezlik dξ/dt</span>
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted">Qonuniyat</dt>
        <dd>{m.law}</dd>
        <dt className="text-muted">Haqiqiy davomiylik</dt>
        <dd>{d.realTime} · sahnada {String(d.window).replace(".", ",")} s ga siqilgan</dd>
        {d.precipitate && (
          <>
            <dt className="text-muted">Cho‘kma</dt>
            <dd>{TEXTURE_UZ[d.precipitate.texture]}</dd>
          </>
        )}
        {d.gas && (
          <>
            <dt className="text-muted">Gaz pufakchalari</dt>
            <dd>
              {String(d.gas.size[0]).replace(".", ",")}–{String(d.gas.size[1]).replace(".", ",")} mm, {GAS_SITE_UZ[d.gas.site]}
              {d.gas.foam >= 0.3 ? ", ko‘pik hosil qiladi" : ""}
            </dd>
          </>
        )}
        {d.model === "equilibrium" && d.xiEq !== undefined && (
          <>
            <dt className="text-muted">Muvozanatda</dt>
            <dd>≈ {Math.round(d.xiEq * 100)} % aylanish</dd>
          </>
        )}
      </dl>
      <p className="mt-2 text-[11px] text-muted">Animatsiya tezligi shu modeldan olinadi; vaqt shkalasi ko‘rgazmali qilib siqilgan (1–2-daraja: qoidaga asoslangan model, o‘lchov emas).</p>
    </Section>
  );
}

const GAS_SITE_UZ: Record<string, string> = { metal: "metall sirtidan", solid: "qattiq modda sirtidan", catalyst: "katalizator sirtidan", bulk: "butun hajm bo‘ylab", tube: "probirka og‘zidan chiqadi" };

export function ApparatusCard({ id, onMove, onRotate, onReset }: { id: string; onMove: (dx: number, dz: number) => void; onRotate: () => void; onReset: () => void }) {
  const info = APPARATUS_BY_ID[id.split(":")[0]];
  if (!info) return null;
  const fixed = isFixed(id);
  return (
    <div>
      <Section title="Tanlangan jihoz">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">{APPARATUS_CATEGORY_UZ[info.category]}</p>
        <p className="font-semibold">{info.uz}</p>
        <p className="text-xs text-muted">{info.en}</p>
        <p className="mt-2 text-sm">
          <b>Nima uchun:</b> {info.use}
        </p>
        {info.how && (
          <p className="mt-1.5 text-sm">
            <b>Qanday ishlaydi:</b> {info.how}
          </p>
        )}
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {info.units && (
            <>
              <dt className="text-muted">O‘lchov / birlik</dt>
              <dd>{info.units}</dd>
            </>
          )}
          {info.size && (
            <>
              <dt className="text-muted">Real o‘lcham</dt>
              <dd>{info.size}</dd>
            </>
          )}
          <dt className="text-muted">Material</dt>
          <dd>{info.material}</dd>
        </dl>
        {info.experiments && info.experiments.length > 0 && (
          <div className="mt-2">
            <p className="text-xs text-muted">Qaysi tajribalarda ishlatiladi:</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {info.experiments.map((e) => (
                <span key={e} className="chip chip-info">
                  {e}
                </span>
              ))}
            </div>
          </div>
        )}
        {info.safety && <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">⚠ {info.safety}</p>}
      </Section>
      {fixed ? (
        <p className="px-3 pb-3 text-[11px] text-muted">Bu jihoz xonaga o‘rnatilgan — joyi o‘zgarmaydi. Kamera unga yaqinlashdi; atrofni sichqoncha bilan aylantirib ko‘ring.</p>
      ) : (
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
      )}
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
