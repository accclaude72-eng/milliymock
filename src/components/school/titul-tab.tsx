"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { cx } from "@/lib/format-utils";
import { interpret, type SheetRead } from "@/lib/omr/grade";
import { keyableSlots, OPTION_SETS, PRESETS, SEC_NAMES, sheetLayout, slotsOf, testMax, type Section, type TestSpec } from "@/lib/omr/layout";
import { grayOf, paintSheet } from "@/lib/omr/paint";
import { decideAll, readSheet } from "@/lib/omr/reader";

/*
 * Answer-sheet ("titul") tests in the web staff panel — same API as BA Teacher / BA Assistant:
 * build the test, enter one key per variant, print sheets, scan them (OMR runs here in the browser),
 * resolve doubtful answers and overrule verdicts, upload solutions, check Rasch and release.
 */

type Call = <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;
interface Group {
  id: string;
  name: string;
  subject?: string | null;
}
type Msg = { ok: boolean; t: string } | null;
const errText = (e: unknown) => (e instanceof Error ? e.message : "Xatolik yuz berdi.");
const KINDS = { topic: "Mavzu testi", daily: "Kundalik test", weekly: "Haftalik (yakshanba)" } as const;
const RMODES = { oddiy: "Oddiy", ikkala: "Oddiy + Rasch", rasch: "Faqat Rasch" } as const;

interface ListRow {
  id: string;
  title: string;
  kind: keyof typeof KINDS;
  rmode: keyof typeof RMODES;
  heldOn: string | null;
  variants: number;
  questions: number;
  keysReady: boolean[];
  solutionsReady: boolean[];
  sheets: number;
  review: number;
  done: number;
  average: number | null;
  releasedAt: string | null;
}
interface Stu {
  studentId: string;
  name: string;
  no: number | null;
  groupId: string;
  status: "review" | "done" | "pending" | "checking" | "error" | null;
  variant: number | null;
  omr: { answers: string[]; written: Record<string, number | null>; flags: string[] } | null;
  overrides: Record<string, boolean>;
  correct: number | null;
  total: number | null;
  score: number | null;
  maxScore: number | null;
  percent: number | null;
  reviewedBy: string | null;
  imageUrl: string | null;
}
interface Detail {
  id: string;
  title: string;
  kind: keyof typeof KINDS;
  rmode: keyof typeof RMODES;
  heldOn: string | null;
  spec: TestSpec;
  max: number;
  bubbles: Record<string, [number, number, number]>;
  slots: { lab: string; ty: string; o: string; p: number }[];
  written: { q: number; m: number; h: boolean }[];
  keys: (string[] | null)[];
  compactKeys: string[];
  solutions: string[];
  releasedAt: string | null;
  canRelease: boolean;
  groups: { id: string; name: string }[];
  students: Stu[];
}

export function TitulTab({ g, call, groups, teacher, api = "/api/school/teacher/titul" }: { g: Group; call: Call; groups: Group[]; teacher: string; api?: string }) {
  const API = api;
  const [rows, setRows] = useState<ListRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => {
    call<{ tests: ListRow[] }>(`${API}?groupId=${g.id}`).then((r) => setRows(r.tests), (e) => (setRows([]), setMsg({ ok: false, t: errText(e) })));
  }, [g.id, call, n]);
  const progress = async () => {
    if (!confirm("Har bir o‘quvchi va ota-onasiga o‘zlashtirish foizi, guruhdagi o‘rni va mavzular bo‘yicha natija yuborilsinmi (ilova + SMS)?")) return;
    try {
      const r = await call<{ students: number; sms: number; smsMissing: number }>(API, { method: "POST", body: { action: "progress", groupId: g.id } });
      setMsg({ ok: true, t: `${r.students} ta o‘quvchiga yuborildi. SMS navbatda: ${r.sms}${r.smsMissing ? ` (${r.smsMissing} ta ota-ona raqami yo‘q)` : ""}.` });
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  };
  if (open) return <TitulDetail id={open} call={call} g={g} teacher={teacher} api={api} onBack={() => (setOpen(null), setN((x) => x + 1))} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-lg font-semibold">Titul testlar · skaner · Rasch</h3>
        <button className="btn btn-sm ml-auto" onClick={() => setCreating((v) => !v)}>
          {creating ? "Yopish" : "+ Yangi test"}
        </button>
        <button className="btn-ghost btn-sm" onClick={progress}>
          📈 O‘zlashtirishni ulashish
        </button>
      </div>
      <Note msg={msg} />
      {creating && <NewTitul g={g} groups={groups} call={call} api={api} onDone={(id) => (setCreating(false), setOpen(id))} />}
      {!rows ? (
        <PageLoader />
      ) : !rows.length ? (
        <p className="text-sm text-muted">Hali titul test yo‘q. «+ Yangi test» bilan boshlang: bo‘limlar, variantlar, kalit — so‘ng titul varaqni chop eting.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map((t) => (
            <button key={t.id} onClick={() => setOpen(t.id)} className="rounded-2xl border border-hair bg-card p-4 text-left hover:shadow-md">
              <div className="flex items-start gap-2">
                <b className="flex-1">{t.title}</b>
                {t.releasedAt ? <span className="chip chip-ok">E’lon qilingan</span> : t.review ? <span className="chip chip-warn">{t.review} ta tekshiruvda</span> : null}
              </div>
              <p className="mt-1 text-xs text-muted">
                {KINDS[t.kind]} · {t.questions} ta savol · {t.variants} variant · {RMODES[t.rmode]}
                {t.heldOn ? ` · ${t.heldOn}` : ""}
              </p>
              <p className="mt-2 text-sm">
                Tekshirildi: <b>{t.done}</b>
                {t.average !== null ? ` · o‘rtacha ${t.average}%` : ""}
                {!t.keysReady.every(Boolean) ? " · ⚠️ kalit to‘liq emas" : ""}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Note({ msg }: { msg: Msg }) {
  return msg ? <Alert tone={msg.ok ? "ok" : "error"}>{msg.t}</Alert> : null;
}

/* ───────────────────────────── new test */

function NewTitul({ g, groups, call, api: API, onDone }: { g: Group; groups: Group[]; call: Call; api: string; onDone: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<keyof typeof KINDS>("topic");
  const [rmode, setRmode] = useState<keyof typeof RMODES>("ikkala");
  const [heldOn, setHeldOn] = useState("");
  const [topicId, setTopicId] = useState("");
  const [topics, setTopics] = useState<{ id: string; title: string }[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [nv, setNv] = useState(2);
  const [secs, setSecs] = useState<Section[]>(PRESETS.oddiy.secs.map((s) => ({ ...s })));
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<{ topics: { id: string; title: string }[] }>(API.includes("/admin/") ? `${API}?topicsOf=${g.id}` : `/api/school/teacher/topics?groupId=${g.id}`).then((r) => setTopics(r.topics), () => setTopics([]));
  }, [g.id, call, API]);
  const spec: TestSpec = { secs, nv };
  const L = sheetLayout(spec);
  const X = slotsOf(spec);
  const set = (i: number, patch: Partial<Section>) => setSecs((a) => a.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call<{ id: string }>(API, { method: "POST", body: { action: "create", groupId: g.id, extraGroups: extra, title, topicId: topicId || null, kind, rmode, heldOn: heldOn || null, spec } });
      onDone(r.id);
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-2xl border border-hair bg-card space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label block space-y-1">
          Test nomi
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="Masalan: Alkenlar — mavzu testi" />
        </label>
        <label className="label block space-y-1">
          Turi
          <select className="field" value={kind} onChange={(e) => setKind(e.target.value as keyof typeof KINDS)}>
            {Object.entries(KINDS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="label block space-y-1">
          Mavzu (o‘zlashtirish shu mavzuga yoziladi)
          <select className="field" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">— mavzusiz —</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <label className="label block space-y-1">
          Sana
          <input type="date" className="field" value={heldOn} onChange={(e) => setHeldOn(e.target.value)} />
        </label>
        <label className="label block space-y-1">
          Hisoblash
          <select className="field" value={rmode} onChange={(e) => setRmode(e.target.value as keyof typeof RMODES)}>
            {Object.entries(RMODES).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="label block space-y-1">
          Variantlar soni
          <select className="field" value={nv} onChange={(e) => setNv(+e.target.value)}>
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      {groups.length > 1 && (
        <div className="text-sm">
          <p className="font-medium">Shu testni yozadigan boshqa guruhlar (Rasch hammasi bo‘yicha birga hisoblanadi):</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {groups
              .filter((x) => x.id !== g.id)
              .map((x) => (
                <label key={x.id} className="flex items-center gap-1">
                  <input type="checkbox" checked={extra.includes(x.id)} onChange={(e) => setExtra((a) => (e.target.checked ? [...a, x.id] : a.filter((y) => y !== x.id)))} />
                  {x.name}
                </label>
              ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <b>Bo‘limlar</b>
        <select className="field w-auto" defaultValue="" onChange={(e) => e.target.value && setSecs(PRESETS[e.target.value].secs.map((s) => ({ ...s })))}>
          <option value="">Tayyor shablon…</option>
          {Object.entries(PRESETS).map(([k, p]) => (
            <option key={k} value={k}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn-ghost btn-sm" onClick={() => setSecs((a) => [...a, { ty: "C", n: 10, o: "ABCD", p: 1 }])}>
          + Bo‘lim
        </button>
      </div>
      {secs.map((s, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-hair p-2 text-sm sm:grid-cols-6">
          <select className="field" value={s.ty} onChange={(e) => set(i, { ty: e.target.value as Section["ty"], o: e.target.value === "F" ? "TFN" : e.target.value === "M" ? "ABCDEF" : "ABCD", m: e.target.value === "W" ? [10] : undefined })}>
            {Object.entries(SEC_NAMES).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <input className="field" type="number" min={1} max={99} value={s.n} onChange={(e) => set(i, { n: +e.target.value || 1 })} title="Soni" />
          {s.ty === "C" || s.ty === "M" ? (
            <select className="field" value={s.o} onChange={(e) => set(i, { o: e.target.value })}>
              {OPTION_SETS.map((o) => (
                <option key={o} value={o}>
                  {o[0]}–{o.slice(-1)}
                </option>
              ))}
            </select>
          ) : s.ty === "F" ? (
            <select className="field" value={s.o} onChange={(e) => set(i, { o: e.target.value })}>
              <option value="TFN">T/F/NG</option>
              <option value="TF">T/F</option>
            </select>
          ) : (
            <span />
          )}
          {s.ty === "M" || s.ty === "S" ? (
            <select className="field" value={s.k ?? 1} onChange={(e) => set(i, { k: +e.target.value })} title={s.ty === "S" ? "Qismlar" : "Qatorlar"}>
              {(s.ty === "S" ? [1, 2] : [1, 2, 3, 4, 5, 6]).map((v) => (
                <option key={v} value={v}>
                  {s.ty === "S" ? (v === 2 ? "a/b" : "1 qism") : `${v} qator`}
                </option>
              ))}
            </select>
          ) : (
            <span />
          )}
          {s.ty === "W" ? (
            <input className="field" value={(s.m ?? [10]).join(", ")} onChange={(e) => set(i, { m: e.target.value.split(/[\s,;]+/).filter(Boolean).map((v) => Math.max(1, Math.round(+v) || 10)) })} title="Har topshiriq maks. bali" />
          ) : (
            <input className="field" type="number" step={0.1} min={0.1} value={s.p ?? 1} onChange={(e) => set(i, { p: +e.target.value || 1 })} title="Har javob bali" />
          )}
          <button className="btn-ghost btn-sm" onClick={() => setSecs((a) => a.filter((_, j) => j !== i))} disabled={secs.length === 1}>
            ✕
          </button>
        </div>
      ))}
      <p className="text-sm">
        <b>{X.tasks}</b> ta topshiriq · {X.slots.length} ta javob katagi · jami <b>{testMax(spec)}</b> ball ·{" "}
        {"error" in L ? <span className="text-accent">{L.error}</span> : <span className="text-ok">titulga sig‘adi ✓</span>}
      </p>
      <Note msg={msg} />
      <button className="btn" disabled={busy || !title.trim() || "error" in L} onClick={save}>
        {busy ? "Saqlanmoqda…" : "Testni yaratish"}
      </button>
    </div>
  );
}

/* ───────────────────────────── one test */

interface Card {
  key: string;
  student: string;
  variant: number;
  answers: string[];
  written: Record<string, number | null>;
  flags: string[];
  overrides: Record<string, boolean>;
  file: Blob | null;
  overlay: string | null;
  readNo: string | null;
  saving?: boolean;
  error?: string | null;
}

function TitulDetail({ id, call, g, teacher, api: API, onBack }: { id: string; call: Call; g: Group; teacher: string; api: string; onBack: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [scanning, setScanning] = useState(0);
  const [keyDraft, setKeyDraft] = useState<string[]>([]);
  const [solDraft, setSolDraft] = useState<string[]>([]);
  const [rasch, setRasch] = useState<Record<string, unknown> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(() => setN((x) => x + 1), []);
  useEffect(() => {
    call<Detail>(`${API}?id=${id}`).then(
      (r) => {
        setD(r);
        setKeyDraft(r.compactKeys);
        setSolDraft(r.solutions);
      },
      (e) => setMsg({ ok: false, t: errText(e) }),
    );
  }, [id, call, n]);
  const byNo = useMemo(() => new Map((d?.students ?? []).filter((s) => s.no).map((s) => [String(s.no), s])), [d]);
  if (!d) return msg ? <Note msg={msg} /> : <PageLoader />;
  const locked = !!d.releasedAt;
  const post = async <T,>(body: Record<string, unknown>, ok?: string) => {
    setMsg(null);
    try {
      const r = await call<T>(API, { method: "POST", body: { id, ...body } });
      if (ok) setMsg({ ok: true, t: ok });
      return r;
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
      return null;
    }
  };

  const print = () => {
    try {
      const cv = paintSheet(d.spec, { centre: "BEST ACADEMY", title: d.title, teacher, subject: g.subject || "", date: d.heldOn ?? "", code: `${d.title.slice(0, 30)} · v${d.spec.nv}` });
      const w = window.open("", "_blank");
      if (!w) return setMsg({ ok: false, t: "Brauzer yangi oynani to‘sdi. Ruxsat bering." });
      w.document.write(`<title>${d.title} — titul</title><style>@page{size:A4;margin:0}body{margin:0}img{width:210mm;height:297mm;display:block}</style><img src="${cv.toDataURL("image/png")}" onload="setTimeout(()=>print(),300)">`);
      w.document.close();
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  };

  const scan = async (files: FileList | null) => {
    if (!files?.length) return;
    setScanning(files.length);
    const out: Card[] = [];
    for (const f of Array.from(files)) {
      try {
        const { g: px, w, h, canvas } = await grayOf(f);
        const r = readSheet(px, w, h, d.bubbles);
        if (!r.ok) {
          out.push({ key: crypto.randomUUID(), student: "", variant: 1, answers: d.slots.map(() => "-"), written: {}, flags: [], overrides: {}, file: f, overlay: canvas.toDataURL("image/jpeg", 0.6), readNo: null, error: `${f.name}: ${r.error}` });
          continue;
        }
        const s: SheetRead = interpret(decideAll(r.D, r.weak), d.spec);
        const stu = s.idOk ? byNo.get(s.id) : undefined;
        const variant = s.variant ?? 1;
        out.push({
          key: crypto.randomUUID(),
          student: stu?.studentId ?? "",
          variant,
          answers: s.answers,
          written: s.written,
          flags: [...(s.idOk ? (stu ? [] : [`ID ${s.id} bu testning guruhlarida yo‘q — o‘quvchini tanlang`]) : [`ID o‘qilmadi (${s.id}) — o‘quvchini tanlang`]), ...s.flags],
          overrides: {},
          file: f,
          overlay: drawOverlay(canvas, r, d, s.answers, d.keys[variant - 1]),
          readNo: s.id,
        });
      } catch (e) {
        out.push({ key: crypto.randomUUID(), student: "", variant: 1, answers: d.slots.map(() => "-"), written: {}, flags: [], overrides: {}, file: null, overlay: null, readNo: null, error: `${f.name}: ${errText(e)}` });
      }
      setScanning((x) => x - 1);
    }
    setCards((c) => [...out, ...c]);
    setScanning(0);
    if (fileRef.current) fileRef.current.value = "";
  };

  const edit = (st: Stu) =>
    setCards((c) => [
      { key: crypto.randomUUID(), student: st.studentId, variant: st.variant ?? 1, answers: st.omr?.answers ?? d.slots.map(() => "-"), written: st.omr?.written ?? {}, flags: st.omr?.flags ?? [], overrides: st.overrides ?? {}, file: null, overlay: st.imageUrl, readNo: st.no ? String(st.no) : null },
      ...c,
    ]);

  const saveCard = async (c: Card, confirm: boolean) => {
    const upd = (p: Partial<Card>) => setCards((a) => a.map((x) => (x.key === c.key ? { ...x, ...p } : x)));
    if (!c.student) return upd({ error: "O‘quvchini tanlang." });
    upd({ saving: true, error: null });
    try {
      let imagePath: string | null = null;
      if (c.file) {
        const u = await call<{ path: string; uploadUrl: string }>(API, { method: "POST", body: { action: "upload", id, studentId: c.student } });
        const put = await fetch(u.uploadUrl, { method: "PUT", headers: { "Content-Type": c.file.type || "image/jpeg" }, body: c.file });
        if (put.ok) imagePath = u.path;
      }
      const r = await call<{ status: string; error: string | null }>(API, {
        method: "POST",
        body: { action: "sheet", id, studentId: c.student, variant: c.variant, answers: c.answers, written: c.written, flags: c.flags, overrides: c.overrides, imagePath, confirm },
      });
      if (r.status === "done") setCards((a) => a.filter((x) => x.key !== c.key));
      else upd({ saving: false, error: r.error ?? "Varaq tekshiruvda qoldi." });
      load();
    } catch (e) {
      upd({ saving: false, error: errText(e) });
    }
  };

  const doneN = d.students.filter((s) => s.status === "done").length;
  const reviewN = d.students.filter((s) => s.status === "review").length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost btn-sm" onClick={onBack}>
          ← Testlar
        </button>
        <h3 className="font-display text-lg font-semibold">{d.title}</h3>
        <span className="text-sm text-muted">
          {KINDS[d.kind]} · {d.slots.length} ta javob katagi · {d.spec.nv} variant · {RMODES[d.rmode]} · maks. {d.max} ball
        </span>
        {locked && <span className="chip chip-ok">🔒 E’lon qilingan {d.releasedAt!.slice(0, 10)}</span>}
      </div>
      <Note msg={msg} />

      {/* keys */}
      <section className="rounded-2xl border border-hair bg-card space-y-2 p-4">
        <b>1. Kalitlar (har variantga alohida)</b>
        <p className="text-xs text-muted">Faqat javob harflari, ketma-ket: {keyableSlots(d.spec).length} ta (qisqa javob kataklari o‘qituvchi +/− bilan belgilanadi, kalit kerak emas). NG uchun N yozing.</p>
        {Array.from({ length: d.spec.nv }, (_, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-sm font-medium">{i + 1}-variant</span>
            <input className="field flex-1 font-mono uppercase" value={keyDraft[i] ?? ""} disabled={locked} onChange={(e) => setKeyDraft((a) => a.map((v, j) => (j === i ? e.target.value : v)))} placeholder="ABCDABCD…" />
            <span className="text-xs text-muted">{(keyDraft[i] ?? "").replace(/[^A-Za-z]/g, "").length}</span>
            <button className="btn btn-sm" disabled={locked} onClick={async () => (await post({ action: "key", variant: i + 1, key: keyDraft[i] ?? "" }, `${i + 1}-variant kaliti saqlandi.`)) && load()}>
              Saqlash
            </button>
            {d.keys[i] ? <span className="text-ok">✓</span> : <span className="text-red-700">yo‘q</span>}
          </div>
        ))}
      </section>

      {/* print */}
      <section className="rounded-2xl border border-hair bg-card flex flex-wrap items-center gap-3 p-4">
        <b>2. Titul varaq</b>
        <button className="btn btn-sm" onClick={print}>
          🖨 Chop etish (A4, 100%)
        </button>
        <span className="text-xs text-muted">O‘quvchi ID xonasiga o‘z 4 xonali raqamini bo‘yaydi (pastdagi ro‘yxatda, ilovasida ham ko‘rinadi).</span>
      </section>

      {/* scan */}
      {!locked && (
        <section className="rounded-2xl border border-hair bg-card space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <b>3. Skaner — varaqlarni yuklang</b>
            <label className="btn btn-sm cursor-pointer">
              📷 Rasmlar
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void scan(e.target.files)} />
            </label>
            {scanning > 0 && <span className="text-sm">O‘qilmoqda… ({scanning})</span>}
          </div>
          <p className="text-xs text-muted">
            Yashil — to‘g‘ri, qizil — xato, ko‘k uzuq — to‘g‘ri javob joyi, sariq — shubhali. Ikki belgi yoki chizib tashlangan javob xato hisoblanadi. Shubhali kataklarni bosib harfni tanlang; ✓/✗ ni bosib hukmni o‘zgartirish mumkin.
          </p>
          {cards.map((c) => (
            <SheetCard key={c.key} c={c} d={d} onChange={(p) => setCards((a) => a.map((x) => (x.key === c.key ? { ...x, ...p } : x)))} onSave={(confirm) => saveCard(c, confirm)} onDrop={() => setCards((a) => a.filter((x) => x.key !== c.key))} />
          ))}
        </section>
      )}

      {/* students */}
      <section className="rounded-2xl border border-hair bg-card p-4">
        <b>
          4. O‘quvchilar — tekshirildi {doneN} / {d.students.length}
          {reviewN ? ` · tekshiruvda ${reviewN}` : ""}
        </b>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1">ID</th>
                <th>O‘quvchi</th>
                <th>Var.</th>
                <th>Natija</th>
                <th>Holat</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.students.map((s) => (
                <tr key={s.studentId} className="border-t border-hair">
                  <td className="py-1 font-mono">{s.no ?? "—"}</td>
                  <td>
                    {s.name}
                    {d.groups.length > 1 && <span className="text-xs text-muted"> · {d.groups.find((x) => x.id === s.groupId)?.name}</span>}
                  </td>
                  <td>{s.variant ?? "—"}</td>
                  <td>{s.score !== null ? `${s.correct}/${s.total} · ${s.score}/${s.maxScore} (${s.percent}%)` : "—"}</td>
                  <td>{s.status === "done" ? <span className="text-ok">✓ tasdiqlangan</span> : s.status === "review" ? <span className="text-amber-700">tekshiruvda</span> : <span className="text-muted">yo‘q</span>}</td>
                  <td className="text-right">
                    {!locked && (
                      <button className="btn-ghost btn-sm" onClick={() => edit(s)}>
                        {s.status ? "Ko‘rish" : "Qo‘lda"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* solutions */}
      <section className="rounded-2xl border border-hair bg-card space-y-2 p-4">
        <b>5. To‘g‘ri javoblar va yechimlar (e’lon qilishdan oldin har variantga)</b>
        {Array.from({ length: d.spec.nv }, (_, i) => (
          <div key={i} className="space-y-1">
            <span className="text-sm font-medium">{i + 1}-variant</span>
            <textarea className="field min-h-24" disabled={locked} value={solDraft[i] ?? ""} onChange={(e) => setSolDraft((a) => a.map((v, j) => (j === i ? e.target.value : v)))} placeholder="1. B — chunki … &#10;2. D — …" maxLength={20000} />
            {!locked && (
              <button className="btn btn-sm" onClick={() => post({ action: "solution", variant: i + 1, text: solDraft[i] ?? "" }, `${i + 1}-variant yechimlari saqlandi.`).then((r) => r && load())}>
                Saqlash
              </button>
            )}
          </div>
        ))}
      </section>

      {/* Rasch + release */}
      <section className="rounded-2xl border border-hair bg-card space-y-3 p-4">
        <b>6. Rasch va natijalarni e’lon qilish</b>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost btn-sm" onClick={async () => setRasch(await call<Record<string, unknown>>(`${API}?id=${id}&rasch=1`).catch((e) => ({ error: errText(e) })))}>
            Rasch’ni hisoblash
          </button>
          {d.canRelease && !locked && (
            <button
              className="btn btn-sm"
              onClick={async () => {
                if (!confirm("Natijalar e’lon qilinsinmi? O‘quvchilar xatolari, to‘g‘ri javoblar va yechimlarni ko‘radi, ota-onalarga to‘g‘ri javoblar soni va foiz yuboriladi. Shundan keyin test qulflanadi.")) return;
                const r = await post<{ students: number; sms: number; smsMissing: number }>({ action: "release" });
                if (r) setMsg({ ok: true, t: `E’lon qilindi: ${r.students} ta o‘quvchi. SMS navbatda: ${r.sms}${r.smsMissing ? ` (${r.smsMissing} ta raqam yo‘q)` : ""}.` });
                load();
              }}
            >
              📣 Natijalarni chiqarish
            </button>
          )}
        </div>
        {rasch && <RaschView r={rasch} />}
      </section>
    </div>
  );
}

function RaschView({ r }: { r: Record<string, unknown> }) {
  const snap = r.snapshot as { rel: number | null; persons: Record<string, { ball: number; lvl: string }>; flagged: string[]; error: string | null } | undefined;
  if (r.error && !snap) return <Alert tone="error">{String(r.error)}</Alert>;
  if (snap)
    return (
      <p className="text-sm">
        🔒 Rasch e’londa qotirilgan. Ishonchlilik: {snap.rel ?? "—"}. {snap.error ? `(${snap.error})` : ""} Shubhali savollar: {snap.flagged.join(", ") || "yo‘q"}.
      </p>
    );
  const persons = (r.persons ?? []) as { studentId: string; name: string; percent: number | null; ball: number | null; level: string | null }[];
  const items = (r.items ?? []) as { id: string; p: number | null; flag: boolean }[];
  return (
    <div className="space-y-2 text-sm">
      {r.ok === false && <Alert tone="error">{String(r.error)}</Alert>}
      {r.ok === true && (
        <p>
          {String(r.n)} ta o‘quvchi · ishonchlilik {String(r.rel)}
          {r.tooFew ? " · ⚠️ 15 tadan kam — natija juda taxminiy" : r.approximate ? " · 30 tadan kam — taxminiy" : ""}
        </p>
      )}
      {items.some((i) => i.flag) && <p className="text-accent">Kalitni tekshiring (shubhali savollar): {items.filter((i) => i.flag).map((i) => i.id).join(", ")}</p>}
      <table className="w-full">
        <tbody>
          {persons.map((p, i) => (
            <tr key={p.studentId} className="border-t border-hair">
              <td className="py-1">{i + 1}.</td>
              <td>{p.name}</td>
              <td>{p.percent ?? "—"}%</td>
              <td>
                <b>{p.ball ?? "—"}</b> {p.level ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SheetCard({ c, d, onChange, onSave, onDrop }: { c: Card; d: Detail; onChange: (p: Partial<Card>) => void; onSave: (confirm: boolean) => void; onDrop: () => void }) {
  const key = d.keys[c.variant - 1];
  const verdict = (i: number) => {
    const a = c.answers[i];
    const auto = !!key && a.length === 1 && !"-*?".includes(a) && a === key[i];
    return c.overrides[String(i)] ?? auto;
  };
  const doubtful = c.answers.filter((a, i) => a === "?" && c.overrides[String(i)] === undefined).length;
  const correct = key ? c.answers.filter((_, i) => verdict(i)).length : null;
  const cycle = (i: number) => {
    const opts = [...d.slots[i].o, "-"];
    const cur = c.answers[i];
    const next = opts[(opts.indexOf(cur) + 1) % opts.length] ?? opts[0];
    const ov = { ...c.overrides };
    delete ov[String(i)];
    onChange({ answers: c.answers.map((a, j) => (j === i ? next : a)), overrides: ov });
  };
  const flip = (i: number) => onChange({ overrides: { ...c.overrides, [String(i)]: !verdict(i) } });
  return (
    <div className="rounded-2xl border border-hair p-3">
      {c.error && <Alert tone="error">{c.error}</Alert>}
      <div className="flex flex-col gap-3 lg:flex-row">
        {c.overlay && (
          <a href={c.overlay} target="_blank" rel="noreferrer" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.overlay} alt="Varaq" className="max-h-96 rounded-lg border border-hair" />
          </a>
        )}
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select className="field w-auto" value={c.student} onChange={(e) => onChange({ student: e.target.value })}>
              <option value="">— o‘quvchi —</option>
              {d.students.map((s) => (
                <option key={s.studentId} value={s.studentId}>
                  {s.no ?? "—"} · {s.name}
                </option>
              ))}
            </select>
            <select className="field w-auto" value={c.variant} onChange={(e) => onChange({ variant: +e.target.value })}>
              {Array.from({ length: d.spec.nv }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}-variant
                </option>
              ))}
            </select>
            {c.readNo && <span className="text-xs text-muted">Varaqdan: ID {c.readNo}</span>}
            {correct !== null && (
              <b>
                {correct}/{d.slots.length}
              </b>
            )}
            {!key && <span className="text-accent">bu variant kaliti yo‘q</span>}
          </div>
          <div className="flex flex-wrap gap-1">
            {c.answers.map((a, i) => {
              const ok = verdict(i);
              const manual = c.overrides[String(i)] !== undefined;
              return (
                <div key={i} className={cx("flex items-center overflow-hidden rounded-lg border text-xs", a === "?" && !manual ? "border-amber-500 bg-amber-100 text-amber-900" : ok ? "border-green-300 bg-green-50 text-green-900" : "border-red-300 bg-red-50 text-red-800")}>
                  <button className="px-1.5 py-1 font-mono" onClick={() => cycle(i)} title="Javobni o‘zgartirish">
                    {d.slots[i].lab}:{a === "*" ? "2+" : a}
                  </button>
                  <button className={cx("px-1 py-1", manual && "font-bold underline")} onClick={() => flip(i)} title="To‘g‘ri / xato">
                    {ok ? "✓" : "✗"}
                  </button>
                </div>
              );
            })}
          </div>
          {d.written.length > 0 && (
            <div className="flex flex-wrap gap-2 text-sm">
              {d.written.map((w) => (
                <label key={w.q} className="flex items-center gap-1">
                  {w.q}-yozma (0–{w.m})
                  <input className="field w-20" type="number" min={0} max={w.m} step={w.h ? 0.5 : 1} value={c.written[w.q] ?? ""} onChange={(e) => onChange({ written: { ...c.written, [w.q]: e.target.value === "" ? null : +e.target.value } })} />
                </label>
              ))}
            </div>
          )}
          {c.flags.length > 0 && <p className="text-xs text-muted">{c.flags.slice(0, 8).join(" · ")}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" disabled={c.saving || doubtful > 0 || !c.student} onClick={() => onSave(true)}>
              {c.saving ? "Saqlanmoqda…" : doubtful ? `${doubtful} ta shubhali qoldi` : "✓ Tasdiqlab saqlash"}
            </button>
            <button className="btn-ghost btn-sm" disabled={c.saving || !c.student} onClick={() => onSave(false)}>
              Keyinroq (tekshiruvda qoldirish)
            </button>
            <button className="btn-ghost btn-sm" onClick={onDrop}>
              Olib tashlash
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The photo with green / red / dashed-blue / amber rings, as a JPEG data URL. */
function drawOverlay(src: HTMLCanvasElement, r: Extract<ReturnType<typeof readSheet>, { ok: true }>, d: Detail, answers: string[], key: string[] | null) {
  const sc = Math.min(1, 900 / src.width);
  const out = document.createElement("canvas");
  out.width = Math.round(src.width * sc);
  out.height = Math.round(src.height * sc);
  const x = out.getContext("2d")!;
  x.drawImage(src, 0, 0, out.width, out.height);
  x.lineWidth = 2.5;
  d.slots.forEach((s, i) => {
    const mine = answers[i];
    const right = key?.[i];
    const ks = s.ty === "S" ? ["Y", "N"] : [...s.o];
    for (const L of ks) {
      const bk = `${s.ty === "S" ? "p" : "q"}${i + 1}_${L}`;
      const b = d.bubbles[bk];
      const pp = r.pos[bk];
      if (!b || !pp) continue;
      const [px, py] = r.H(pp[0], pp[1]);
      const [px2] = r.H(pp[0] + b[2], pp[1]);
      const rad = Math.abs(px2 - px) * sc + 2;
      const ring = (col: string, dash = false) => {
        x.strokeStyle = col;
        x.setLineDash(dash ? [3, 3] : []);
        x.beginPath();
        x.arc(px * sc, py * sc, rad, 0, 7);
        x.stroke();
      };
      if (mine === "?") ring("#f59e0b");
      else if (mine === "*") {
        if (L === right) ring("#2563eb", true);
      } else if (L === mine) ring(right && mine === right ? "#16a34a" : "#dc2626");
      else if (right && L === right && mine !== right && s.ty !== "S") ring("#2563eb", true);
    }
  });
  x.setLineDash([]);
  return out.toDataURL("image/jpeg", 0.75);
}
