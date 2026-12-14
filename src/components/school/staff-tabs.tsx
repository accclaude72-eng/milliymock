"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { cx } from "@/lib/format-utils";
import { renderSms, smsParts } from "@/lib/sms";

/*
 * Teacher web panel tabs added in phase 13 (same API as the BA Teacher / BA Assistant apps):
 * roll call, AI-checked tests, topic plan with mastery, SMS to parents, new students with phones, assistants.
 */

type Call = <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;
interface Group {
  id: string;
  name: string;
  students: { id: string; name: string }[];
}
type Msg = { ok: boolean; t: string } | null;

const errText = (e: unknown) => (e instanceof Error ? e.message : "Xatolik yuz berdi.");
const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n)}%`);
const tone = (n: number | null | undefined) => (n == null ? "text-muted" : n >= 80 ? "text-ok" : n >= 55 ? "text-ink" : "text-accent");
const todayUz = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);

function Note({ msg }: { msg: Msg }) {
  return msg ? <Alert tone={msg.ok ? "ok" : "error"}>{msg.t}</Alert> : null;
}

/** Shows a new login and password once, with a copy button. */
function Credentials({ c, onClose }: { c: { name: string; login: string; password: string }; onClose: () => void }) {
  const text = `${c.name}\nLogin: ${c.login}\nParol: ${c.password}`;
  return (
    <div className="rounded-2xl border-2 border-ink bg-card p-4">
      <p className="text-sm font-semibold">✅ {c.name} — login va parol (faqat hozir ko‘rinadi)</p>
      <p className="mt-2 font-mono text-lg">
        Login: <b>{c.login}</b>
        <br />
        Parol: <b>{c.password}</b>
      </p>
      <div className="mt-3 flex gap-2">
        <button className="btn btn-sm" onClick={() => void navigator.clipboard?.writeText(text)}>
          Nusxa olish
        </button>
        <button className="btn-ghost btn-sm" onClick={onClose}>
          Yopish
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────────── roll call */

export function AttendanceTab({ g, call }: { g: Group; call: Call }) {
  const [day, setDay] = useState(todayUz());
  const [rows, setRows] = useState<{ studentId: string; name: string; present: boolean | null }[] | null>(null);
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<{ rows: { studentId: string; name: string; present: boolean | null }[] }>(`/api/school/teacher/attendance?groupId=${g.id}&day=${day}`).then(
      (r) => {
        setRows(r.rows);
        setMarks(Object.fromEntries(r.rows.filter((x) => x.present !== null).map((x) => [x.studentId, x.present!])));
      },
      (e) => setMsg({ ok: false, t: errText(e) }),
    );
  }, [g.id, day, call]);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const list = Object.entries(marks).map(([studentId, present]) => ({ studentId, present }));
      const r = await call<{ saved: number; alerted: number }>("/api/school/teacher/attendance", { method: "POST", body: { groupId: g.id, day, marks: list } });
      setMsg({ ok: true, t: `Saqlandi (${r.saved}). Kelmaganlarning ota-onasiga push va SMS yuborildi.` });
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    } finally {
      setBusy(false);
    }
  };
  if (!rows) return msg ? <Note msg={msg} /> : <PageLoader />;
  const absent = Object.values(marks).filter((v) => !v).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" className="field max-w-44" value={day} max={todayUz()} onChange={(e) => setDay(e.target.value)} />
        <button className="btn-ghost btn-sm" onClick={() => setMarks(Object.fromEntries(rows.map((r) => [r.studentId, true])))}>
          Hammasi keldi
        </button>
        <span className="text-sm text-muted">
          Keldi: {Object.values(marks).filter(Boolean).length} · Kelmadi: {absent} · Belgilanmagan: {rows.length - Object.keys(marks).length}
        </span>
      </div>
      <ul className="divide-y divide-hair rounded-2xl border border-hair bg-card">
        {rows.map((r) => (
          <li key={r.studentId} className="flex items-center justify-between gap-2 px-4 py-2.5">
            <span className="text-sm font-medium">{r.name}</span>
            <span className="flex gap-1">
              {([true, false] as const).map((v) => (
                <button
                  key={String(v)}
                  onClick={() => setMarks({ ...marks, [r.studentId]: v })}
                  className={cx("rounded-xl border px-3 py-1.5 text-sm", marks[r.studentId] === v ? (v ? "border-ok bg-ok text-paper" : "border-accent bg-accent text-paper") : "border-hair")}
                >
                  {v ? "✓ Keldi" : "✗ Kelmadi"}
                </button>
              ))}
            </span>
          </li>
        ))}
        {rows.length === 0 && <li className="p-4 text-sm text-muted">Guruhda o‘quvchi yo‘q.</li>}
      </ul>
      <button className="btn" disabled={busy || Object.keys(marks).length === 0} onClick={save}>
        Saqlash{absent ? ` — ${absent} ota-onaga xabar boradi` : ""}
      </button>
      <Note msg={msg} />
    </div>
  );
}

/* ───────────────────────────── AI-checked tests */

interface TestItem {
  id: string;
  title: string;
  variants: number;
  questions: number[];
  sheets: number;
  done: number;
  average: number | null;
}
interface Topic {
  id: string;
  title: string;
  plannedOn: string | null;
  tests: number;
  mastery: number | null;
  checked: number;
  students: { studentId: string; name: string; percent: number | null }[];
}
interface SheetRow {
  studentId: string;
  name: string;
  status: string | null;
  variant: number | null;
  correct: number | null;
  total: number | null;
  percent: number | null;
  wrong: string[];
  error: string | null;
  imageUrl: string | null;
}

const countKey = (s: string) => [...s.toUpperCase()].filter((c) => c >= "A" && c <= "F").length;

export function AiTestsTab({ g, call }: { g: Group; call: Call }) {
  const [tests, setTests] = useState<TestItem[] | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const [title, setTitle] = useState("");
  const [topicId, setTopicId] = useState<string | null>(null);
  const [variants, setVariants] = useState(1);
  const [keys, setKeys] = useState<string[]>(Array(10).fill(""));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<{ tests: TestItem[] }>(`/api/school/teacher/ai-tests?groupId=${g.id}`).then((r) => setTests(r.tests), (e) => (setTests([]), setMsg({ ok: false, t: errText(e) })));
    call<{ topics: Topic[] }>(`/api/school/teacher/topics?groupId=${g.id}`).then((r) => setTopics(r.topics), () => setTopics([]));
  }, [g.id, call, n]);
  if (open) return <TestSheets id={open} call={call} onBack={() => (setOpen(null), setN((x) => x + 1))} />;
  const ready = title.trim() && keys.slice(0, variants).every((k) => countKey(k) > 0);
  const create = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call<{ id: string }>("/api/school/teacher/ai-tests", { method: "POST", body: { action: "create", groupId: g.id, title: title.trim(), topicId, keys: keys.slice(0, variants) } });
      setTitle("");
      setKeys(Array(10).fill(""));
      setTopicId(null);
      setOpen(r.id);
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-hair bg-card p-4">
        <h3 className="font-semibold">🧪 Yangi test — AI tekshiradi</h3>
        <p className="text-xs text-ink-2">Mavzuni yozing, variantlar sonini tanlang va har bir variant kalitini kiriting (masalan: ABCDA BCADC…). Keyin har bir o‘quvchi varag‘ining rasmini yuklaysiz — AI variant raqamini o‘zi aniqlaydi va tekshiradi.</p>
        <input className="field w-full" placeholder="Test mavzusi: masalan, Alkenlar — 12-test" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} />
        {topics.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-xs text-muted">Rejadagi mavzu:</span>
            {topics.map((t) => (
              <button key={t.id} className={cx("chip", topicId === t.id && "!border-ink !bg-ink !text-paper")} onClick={() => (setTopicId(topicId === t.id ? null : t.id), !title && setTitle(t.title))}>
                {t.title}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 text-sm">
          Variantlar:
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
            <button key={v} className={cx("rounded-xl border px-3 py-1", variants === v ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setVariants(v)}>
              {v}
            </button>
          ))}
        </div>
        {Array.from({ length: variants }, (_, i) => (
          <label key={i} className="block">
            <span className="text-xs text-muted">
              {variants === 1 ? "Javoblar kaliti" : `${i + 1}-variant kaliti`} · {countKey(keys[i])} ta savol
            </span>
            <input className="field w-full font-mono uppercase" placeholder="ABCDA BCADC …" value={keys[i]} onChange={(e) => setKeys(keys.map((k, j) => (j === i ? e.target.value : k)))} />
          </label>
        ))}
        <button className="btn" disabled={busy || !ready} onClick={create}>
          Test yaratish va varaqlarni yuklash
        </button>
      </div>
      <Note msg={msg} />
      {!tests ? (
        <PageLoader />
      ) : (
        <ul className="divide-y divide-hair rounded-2xl border border-hair bg-card">
          {tests.map((t) => (
            <li key={t.id}>
              <button className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left" onClick={() => setOpen(t.id)}>
                <span>
                  <b>{t.title}</b>
                  <span className="block text-xs text-muted">
                    {t.variants} variant · {t.questions.join("/")} savol · {t.done}/{t.sheets} tekshirildi
                  </span>
                </span>
                <span className={cx("text-lg font-semibold", tone(t.average))}>{pct(t.average)}</span>
              </button>
            </li>
          ))}
          {tests.length === 0 && <li className="p-4 text-sm text-muted">Hali AI test yo‘q.</li>}
        </ul>
      )}
    </div>
  );
}

function TestSheets({ id, call, onBack }: { id: string; call: Call; onBack: () => void }) {
  const [d, setD] = useState<{ title: string; variants: number; questions: number[]; students: SheetRow[] } | null>(null);
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const [up, setUp] = useState<Record<string, boolean>>({});
  const [show, setShow] = useState<string | null>(null);
  useEffect(() => {
    call<{ title: string; variants: number; questions: number[]; students: SheetRow[] }>(`/api/school/teacher/ai-tests?id=${id}`).then(setD, (e) => setMsg({ ok: false, t: errText(e) }));
  }, [id, call, n]);
  // While the AI is checking, refresh every 6 s.
  useEffect(() => {
    if (!d?.students.some((s) => s.status === "pending" || s.status === "checking")) return;
    const t = setTimeout(() => setN((x) => x + 1), 6000);
    return () => clearTimeout(t);
  }, [d]);
  const upload = async (studentId: string, file: File) => {
    setUp((u) => ({ ...u, [studentId]: true }));
    setMsg(null);
    try {
      const u = await call<{ path: string; uploadUrl: string }>("/api/school/teacher/ai-tests", { method: "POST", body: { action: "upload", testId: id, studentId } });
      const put = await fetch(u.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type || "image/jpeg" }, body: file });
      if (!put.ok) throw new Error("Rasm yuklanmadi. Qayta urinib ko‘ring.");
      await call("/api/school/teacher/ai-tests", { method: "POST", body: { action: "submit", testId: id, studentId, path: u.path } });
      setN((x) => x + 1);
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    } finally {
      setUp((u) => ({ ...u, [studentId]: false }));
    }
  };
  const sms = async () => {
    try {
      const r = await call<{ queued: number; missing: unknown[] }>("/api/school/teacher/ai-tests", { method: "POST", body: { action: "sms", testId: id } });
      setMsg({ ok: true, t: `${r.queued} ta SMS navbatga qo‘yildi.${r.missing.length ? ` ${r.missing.length} nafarida ota-ona raqami yo‘q.` : ""}` });
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  };
  if (!d) return msg ? <Note msg={msg} /> : <PageLoader />;
  const done = d.students.filter((s) => s.status === "done");
  const avg = done.length ? done.reduce((a, s) => a + (s.percent ?? 0), 0) / done.length : null;
  return (
    <div className="space-y-3">
      <button className="btn-ghost btn-sm" onClick={onBack}>
        ← Testlar
      </button>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-xl font-semibold">{d.title}</h3>
          <p className="text-sm text-muted">
            {d.variants} variant · {d.questions.join("/")} savol · tekshirildi {done.length}/{d.students.length} · o‘rtacha {pct(avg)}
          </p>
        </div>
        {done.length > 0 && (
          <button className="btn-ghost btn-sm" onClick={sms}>
            📩 Natijalarni ota-onalarga SMS qilish
          </button>
        )}
      </div>
      <Note msg={msg} />
      <ul className="divide-y divide-hair rounded-2xl border border-hair bg-card">
        {d.students.map((s) => {
          const busy = up[s.studentId] || s.status === "pending" || s.status === "checking";
          return (
            <li key={s.studentId} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button className="text-left" onClick={() => setShow(show === s.studentId ? null : s.studentId)}>
                  <b className="text-sm">{s.name}</b>
                  <span className={cx("block text-xs", s.status === "error" ? "text-accent" : "text-muted")}>
                    {up[s.studentId] ? "Yuklanmoqda…" : s.status == null ? "Varaq yuklanmagan" : s.status === "done" ? `${s.variant}-variant · ${s.correct}/${s.total}` : s.status === "error" ? `⚠️ ${s.error ?? "Xato"}` : "🤖 AI tekshiryapti…"}
                  </span>
                </button>
                <span className="flex items-center gap-3">
                  <span className={cx("font-semibold", tone(s.percent))}>{s.status === "done" ? pct(s.percent) : ""}</span>
                  <label className={cx("btn btn-sm cursor-pointer", busy && "pointer-events-none opacity-50")}>
                    📷 {s.status ? "Qayta" : "Rasm"}
                    <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => (e.target.files?.[0] && void upload(s.studentId, e.target.files[0]), (e.target.value = ""))} />
                  </label>
                </span>
              </div>
              {show === s.studentId && (
                <div className="mt-2 space-y-2 text-xs">
                  {s.wrong.length > 0 && <p>Xatolar (savol: belgilagan → to‘g‘ri): {s.wrong.join("; ")}</p>}
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                  {s.imageUrl && <img src={s.imageUrl} alt={`${s.name} varag‘i`} className="max-h-96 rounded-xl border border-hair" />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────────────────────────── topic plan + mastery */

export function TopicsTab({ g, call }: { g: Group; call: Call }) {
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    call<{ topics: Topic[] }>(`/api/school/teacher/topics?groupId=${g.id}`).then((r) => setTopics(r.topics), (e) => (setTopics([]), setMsg({ ok: false, t: errText(e) })));
  }, [g.id, call, n]);
  const post = async (body: Record<string, unknown>, done: (r: { queued?: number; missing?: unknown[] }) => string) => {
    setMsg(null);
    try {
      const r = await call<{ queued?: number; missing?: unknown[] }>("/api/school/teacher/topics", { method: "POST", body });
      setMsg({ ok: true, t: done(r) });
      setN((x) => x + 1);
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  };
  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2 rounded-2xl border border-hair bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void post({ action: "create", groupId: g.id, title: title.trim(), plannedOn: date || null }, () => "Mavzu qo‘shildi.");
          setTitle("");
          setDate("");
        }}
      >
        <h3 className="w-full font-semibold">🎯 Keyingi darslar rejasi</h3>
        <input className="field min-w-56 flex-1" required maxLength={140} placeholder="Mavzu: masalan, Spirtlar va fenollar" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input type="date" className="field max-w-44" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Rejadagi sana" />
        <button className="btn">Qo‘shish</button>
        <p className="w-full text-xs text-muted">AI testni shu mavzuga bog‘lasangiz, har bir o‘quvchining o‘zlashtirish foizi avtomatik hisoblanadi.</p>
      </form>
      <Note msg={msg} />
      {!topics ? (
        <PageLoader />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {topics.map((t) => (
            <div key={t.id} className="rounded-2xl border border-hair bg-card p-4">
              <button className="flex w-full items-start justify-between gap-2 text-left" onClick={() => setOpen(open === t.id ? null : t.id)}>
                <span>
                  <b>{t.title}</b>
                  <span className="block text-xs text-muted">
                    {t.plannedOn ? `📅 ${t.plannedOn} · ` : ""}
                    {t.tests} test · {t.checked} o‘quvchi tekshirilgan
                  </span>
                </span>
                <span className={cx("text-2xl font-semibold", tone(t.mastery))}>{pct(t.mastery)}</span>
              </button>
              {t.mastery != null && (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-2">
                  <div className={cx("h-full", t.mastery >= 80 ? "bg-ok" : t.mastery >= 55 ? "bg-ink" : "bg-accent")} style={{ width: `${Math.min(100, t.mastery)}%` }} />
                </div>
              )}
              {open === t.id && (
                <div className="mt-3 space-y-2 text-sm">
                  {t.students.map((s) => (
                    <div key={s.studentId} className="flex justify-between">
                      <span>{s.name}</span>
                      <b className={tone(s.percent)}>{pct(s.percent)}</b>
                    </div>
                  ))}
                  {t.checked > 0 && (
                    <div className="flex gap-2 pt-2">
                      <input className="field flex-1" maxLength={160} placeholder="Izoh (ixtiyoriy)" value={note} onChange={(e) => setNote(e.target.value)} />
                      <button className="btn btn-sm" onClick={() => (void post({ action: "sms", id: t.id, note: note.trim() }, (r) => `${r.queued ?? 0} ta ota-onaga SMS navbatga qo‘yildi.`), setNote(""))}>
                        📩 SMS
                      </button>
                    </div>
                  )}
                  <button className="text-xs text-accent underline" onClick={() => window.confirm("Mavzu o‘chirilsinmi?") && void post({ action: "delete", id: t.id }, () => "Mavzu o‘chirildi.")}>
                    Mavzuni o‘chirish
                  </button>
                </div>
              )}
            </div>
          ))}
          {topics.length === 0 && <p className="text-sm text-muted">Reja bo‘sh — keyingi darslarda o‘tiladigan mavzularni qo‘shing.</p>}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── SMS to parents */

const SMS_QUICK: [string, string][] = [
  ["Majlis", "Hurmatli ota-ona! Ertaga soat 18:00 da ota-onalar majlisi bo'ladi. Kelishingizni so'raymiz."],
  ["Dars bekor", "Hurmatli ota-ona! Bugungi dars bekor qilindi. {ism} keyingi darsga tayyorlanib kelsin."],
  ["Nazorat", "Hurmatli ota-ona! Ertaga {ism} nazorat ishi topshiradi. Tayyorlanishiga yordam bering."],
  ["To'lov", "Hurmatli ota-ona! {ism} uchun shu oylik to'lov muddati yaqinlashdi."],
  ["Uy vazifasi", "Hurmatli ota-ona! {ism} bugungi uy vazifasini bajarishini nazorat qiling."],
];

interface SmsRow {
  studentId: string;
  name: string;
  phone: string | null;
  status: "queued" | "sending" | "sent" | "failed" | "nophone" | null;
  sentAt: string | null;
  error: string | null;
}

const SMS_BADGE: Record<string, [string, string]> = {
  queued: ["⏳ navbatda", "text-muted"],
  sending: ["📤 yuborilmoqda", "text-info"],
  sent: ["✅ yuborildi", "text-ok"],
  failed: ["❌ xato", "text-accent"],
  nophone: ["raqam yo‘q", "text-muted"],
};

/**
 * One message to the group's parents: SMS from the centre's SMS phone (queued, sent one by one — each
 * student's row shows when it went out) and the same text in the student's and parent's apps.
 */
export function SmsTab({ g, call }: { g: Group; call: Call }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [viaSms, setViaSms] = useState(true);
  const [viaApp, setViaApp] = useState(true);
  const [rows, setRows] = useState<SmsRow[] | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [since, setSince] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await call<{ rows: SmsRow[]; online: boolean }>(`/api/school/teacher/sms?groupId=${g.id}${since ? `&since=${encodeURIComponent(since)}` : ""}`);
      setRows(r.rows);
      setOnline(r.online);
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  }, [call, g.id, since]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load the group's numbers and statuses
    void load();
  }, [load]);
  // While messages are still going out, refresh every 4 s (stops once everything is sent or failed).
  const pending = !!rows?.some((r) => r.status === "queued" || r.status === "sending");
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => void load(), 4000);
    return () => clearInterval(t);
  }, [pending, load]);
  const chosen = (rows ?? []).filter((r) => !off.has(r.studentId));
  const send = async (only?: string[]) => {
    setBusy(true);
    setMsg(null);
    try {
      const ids = only ?? chosen.map((r) => r.studentId);
      const r = await call<{ queued: number; missing: unknown[]; parts: number; app: number; since: string }>("/api/school/teacher/sms", {
        method: "POST",
        body: { groupId: g.id, studentIds: ids.length === (rows ?? []).length ? undefined : ids, text: text.trim(), sms: viaSms, app: viaApp },
      });
      const bits = [viaSms ? `${r.queued} ta SMS navbatga qo‘yildi${r.parts > 1 ? ` (${r.parts} qism)` : ""}` : "", viaApp ? `${r.app} ta ilovaga yuborildi` : "", r.missing.length ? `${r.missing.length} nafarida ota-ona raqami yo‘q` : ""].filter(Boolean);
      setMsg({ ok: true, t: bits.join(" · ") + "." });
      setSince(r.since);
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    } finally {
      setBusy(false);
    }
  };
  const failed = (rows ?? []).filter((r) => r.status === "failed").map((r) => r.studentId);
  const sent = (rows ?? []).filter((r) => r.status === "sent").length;
  const withPhone = (rows ?? []).filter((r) => r.phone).length;
  // Counted on the text as it goes out: {ism} filled in and Uzbek ‘ ’ made SMS-safe.
  const parts = smsParts(renderSms(text.trim() || " ", { ism: "Mohinur", familiya: "Karimova" })).parts;
  return (
    <div className="space-y-3 rounded-2xl border border-hair bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">📩 “{g.name}” ota-onalariga xabar</h3>
        {online !== null && (
          <span className={cx("rounded-full px-3 py-1 text-xs font-semibold", online ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn")}>{online ? "● SMS telefoni onlayn" : "● SMS telefoni oflayn — xabarlar navbatda kutadi"}</span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SMS_QUICK.map(([label, t]) => (
          <button key={label} className="chip" onClick={() => setText(t)}>
            {label}
          </button>
        ))}
      </div>
      <textarea className="field min-h-24 w-full" maxLength={400} placeholder="Masalan: Ertaga ota-onalar majlisi soat 18:00 da. {ism} o‘rniga har bir o‘quvchining ismi qo‘yiladi." value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {text.length} / 400 belgi · {parts} ta SMS qismi · <code>{"{ism}"}</code> — o‘quvchi ismi
        </span>
        <span className="flex gap-3">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={viaSms} onChange={(e) => setViaSms(e.target.checked)} /> SMS (ota-ona raqamiga)</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={viaApp} onChange={(e) => setViaApp(e.target.checked)} /> Ilovaga (o‘quvchi + ota-ona)</label>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn" disabled={busy || !text.trim() || !chosen.length || (!viaSms && !viaApp)} onClick={() => send()}>
          {busy ? "Yuborilmoqda…" : `Yuborish (${chosen.length} ta)`}
        </button>
        {failed.length > 0 && (
          <button className="btn-ghost btn-sm" disabled={busy || !text.trim()} onClick={() => send(failed)}>
            Xato bo‘lgan {failed.length} taga qayta yuborish
          </button>
        )}
        {since && <span className="text-xs text-muted">Yuborildi: {sent} / {withPhone}</span>}
      </div>
      <Note msg={msg} />
      {rows === null ? (
        <PageLoader />
      ) : (
        <div className="divide-y divide-hair rounded-xl border border-hair">
          <div className="flex items-center justify-between px-3 py-2 text-xs text-muted">
            <span>{chosen.length} / {rows.length} tanlangan</span>
            <button className="underline" onClick={() => setOff(off.size ? new Set() : new Set(rows.map((r) => r.studentId)))}>
              {off.size ? "Hammasini tanlash" : "Hech kimni"}
            </button>
          </div>
          {rows.map((r) => {
            const b = r.status ? SMS_BADGE[r.status] : null;
            return (
              <label key={r.studentId} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                <input type="checkbox" checked={!off.has(r.studentId)} onChange={() => { const n = new Set(off); if (n.has(r.studentId)) n.delete(r.studentId); else n.add(r.studentId); setOff(n); }} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{r.name}</span>
                  <span className="ml-2 text-xs text-muted">{r.phone ?? ""}</span>
                </span>
                {b && (
                  <span className={cx("shrink-0 text-xs font-semibold", b[1])} title={r.error ?? undefined}>
                    {b[0]}
                    {r.status === "sent" && r.sentAt ? ` ${new Date(r.sentAt).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })}` : ""}
                    {r.status === "failed" && r.error ? `: ${r.error}` : ""}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── new student with phones */

export function NewStudentCard({ groups, defaultGroup, call, onDone }: { groups: Group[]; defaultGroup: string | null; call: Call; onDone: () => void }) {
  const [f, setF] = useState({ firstName: "", lastName: "", phone: "", parentPhone: "" });
  const [smsLogin, setSmsLogin] = useState(true);
  const [gids, setGids] = useState<string[]>(defaultGroup ? [defaultGroup] : []);
  const [creds, setCreds] = useState<{ name: string; login: string; password: string } | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call<{ name: string; login: string; password: string; smsSent?: boolean }>("/api/school/teacher/students", {
        method: "POST",
        body: { action: "create", firstName: f.firstName.trim(), lastName: f.lastName.trim(), groupIds: gids, phone: f.phone.trim() || null, parentPhone: f.parentPhone.trim() || null, smsLogin: smsLogin && !!f.parentPhone.trim() },
      });
      setCreds(r);
      if (r.smsSent) setMsg({ ok: true, t: "Login va parol ota-onaga SMS bilan yuborildi." });
      setF({ firstName: "", lastName: "", phone: "", parentPhone: "" });
      onDone();
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 rounded-2xl border border-hair bg-card p-4">
      <h3 className="font-semibold">👤 Yangi o‘quvchi — login va parol avtomatik</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <input className="field" placeholder="Ism" maxLength={60} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} />
        <input className="field" placeholder="Familiya" maxLength={60} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} />
        <input className="field" type="tel" placeholder="O‘quvchi tel. (ixtiyoriy)" maxLength={30} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input className="field" type="tel" placeholder="Ota-ona tel. (SMS uchun)" maxLength={30} value={f.parentPhone} onChange={(e) => setF({ ...f, parentPhone: e.target.value })} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {groups.map((x) => (
          <button key={x.id} className={cx("chip", gids.includes(x.id) && "!border-ink !bg-ink !text-paper")} onClick={() => setGids(gids.includes(x.id) ? gids.filter((y) => y !== x.id) : [...gids, x.id])}>
            {x.name}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">Ota-ona raqami bo‘lsa, “Kelmadi” bosilganda unga oddiy SMS ham boradi.</p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={smsLogin} onChange={(e) => setSmsLogin(e.target.checked)} /> Login va parolni ota-onaga SMS bilan yuborish
      </label>
      <button className="btn" disabled={busy || !f.firstName.trim() || !f.lastName.trim() || gids.length === 0} onClick={submit}>
        Login va parol yaratish
      </button>
      <Note msg={msg} />
      {creds && <Credentials c={creds} onClose={() => setCreds(null)} />}
    </div>
  );
}

/** Phone numbers + new password for a student already in the group. */
export function StudentTools({ studentId, name, call }: { studentId: string; name?: string; call: Call }) {
  const [open, setOpen] = useState(false);
  const [c, setC] = useState({ phone: "", parentPhone: "", parentName: "" });
  const [msg, setMsg] = useState<Msg>(null);
  const [creds, setCreds] = useState<{ name: string; login: string; password: string } | null>(null);
  const load = async () => {
    setOpen(!open);
    if (open) return;
    try {
      const r = await call<{ phone: string | null; parentPhone: string | null; parentName: string | null }>("/api/school/teacher/students", { method: "POST", body: { action: "getContacts", studentId } });
      setC({ phone: r.phone ?? "", parentPhone: r.parentPhone ?? "", parentName: r.parentName ?? "" });
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  };
  const save = async () => {
    try {
      await call("/api/school/teacher/students", { method: "POST", body: { action: "contacts", studentId, phone: c.phone || null, parentPhone: c.parentPhone || null, parentName: c.parentName || null } });
      setMsg({ ok: true, t: "Saqlandi." });
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  };
  const reset = async () => {
    if (!window.confirm("Yangi parol yaratilsinmi? Eski parol ishlamay qoladi.")) return;
    try {
      const r = await call<{ login: string; password: string }>("/api/school/teacher/students", { method: "POST", body: { action: "reset", studentId } });
      setCreds({ name: name ?? "O‘quvchi", ...r });
    } catch (e) {
      setMsg({ ok: false, t: errText(e) });
    }
  };
  return (
    <div className="w-full">
      <button className="btn-ghost btn-sm" onClick={load}>
        📞 Telefon / parol
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-xl bg-paper-2 p-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <input className="field" type="tel" placeholder="O‘quvchi tel." value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} />
            <input className="field" type="tel" placeholder="Ota-ona tel." value={c.parentPhone} onChange={(e) => setC({ ...c, parentPhone: e.target.value })} />
            <input className="field" placeholder="Ota-ona ismi" value={c.parentName} onChange={(e) => setC({ ...c, parentName: e.target.value })} />
          </div>
          <div className="flex gap-2">
            <button className="btn btn-sm" onClick={save}>
              Saqlash
            </button>
            <button className="btn-ghost btn-sm" onClick={reset}>
              Yangi parol
            </button>
          </div>
          <Note msg={msg} />
          {creds && <Credentials c={creds} onClose={() => setCreds(null)} />}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── assistants */

interface Asst {
  userId: string;
  login: string;
  firstName: string;
  lastName: string;
  perms: string[];
  active: boolean;
}

export function AssistantsSection({ call }: { call: Call }) {
  const [list, setList] = useState<Asst[] | null>(null);
  const [perms, setPerms] = useState<{ key: string; label: string }[]>([]);
  const [n, setN] = useState(0);
  const [f, setF] = useState({ firstName: "", lastName: "" });
  const [pick, setPick] = useState<string[]>(["attendance", "tests"]);
  const [creds, setCreds] = useState<{ name: string; login: string; password: string } | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => {
    call<{ assistants: Asst[]; perms: { key: string; label: string }[] }>("/api/school/teacher/assistants").then(
      (r) => (setList(r.assistants), setPerms(r.perms)),
      (e) => (setList([]), setMsg({ ok: false, t: errText(e) })),
    );
  }, [call, n]);
  const post = useCallback(
    async (body: Record<string, unknown>, after?: (r: { name: string; login: string; password: string }) => void) => {
      setMsg(null);
      try {
        const r = await call<{ name: string; login: string; password: string }>("/api/school/teacher/assistants", { method: "POST", body });
        after?.(r);
        setN((x) => x + 1);
      } catch (e) {
        setMsg({ ok: false, t: errText(e) });
      }
    },
    [call],
  );
  return (
    <section className="mt-10 space-y-3">
      <h2 className="text-2xl font-semibold">🧑‍💼 Assistentlarim</h2>
      <p className="text-sm text-ink-2">Ism va familiyani yozing, ruxsatlarni tanlang — qisqa login (masalan, a.jasura47) va parol (masalan, kmr482) avtomatik yaratiladi. Assistent “BA Assistant” ilovasida faqat siz bergan ishlarni bajaradi; har bir amali sizga va CEO’ga ko‘rinadi.</p>
      <div className="space-y-2 rounded-2xl border border-hair bg-card p-4">
        <div className="flex flex-wrap gap-2">
          <input className="field max-w-48" placeholder="Ism" maxLength={60} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} />
          <input className="field max-w-48" placeholder="Familiya" maxLength={60} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} />
          <button
            className="btn"
            disabled={!f.firstName.trim() || !f.lastName.trim()}
            onClick={() => void post({ action: "create", firstName: f.firstName.trim(), lastName: f.lastName.trim(), perms: pick }, (r) => (setCreds(r), setF({ firstName: "", lastName: "" })))}
          >
            Assistent qo‘shish
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5 text-sm">
          <span className="text-xs text-muted">Ruxsatlar:</span>
          <button className={cx("chip", pick.length === perms.length && "!border-ink !bg-ink !text-paper")} onClick={() => setPick(pick.length === perms.length ? [] : perms.map((p) => p.key))}>
            ✓ Hammasi
          </button>
          {perms.map((p) => (
            <button key={p.key} className={cx("chip", pick.includes(p.key) && "!border-ink !bg-ink !text-paper")} onClick={() => setPick(pick.includes(p.key) ? pick.filter((x) => x !== p.key) : [...pick, p.key])}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <Note msg={msg} />
      {creds && <Credentials c={creds} onClose={() => setCreds(null)} />}
      <ul className="divide-y divide-hair rounded-2xl border border-hair bg-card">
        {list?.map((a) => (
          <li key={a.userId} className={cx("flex flex-wrap items-center justify-between gap-2 px-4 py-3", !a.active && "opacity-60")}>
            <span>
              <b>
                {a.firstName} {a.lastName}
              </b>{" "}
              <span className="font-mono text-xs text-muted">{a.login}</span>
            </span>
            <span className="flex flex-wrap items-center gap-1.5">
              <button disabled={!a.active} className="chip text-xs" onClick={() => void post({ action: "update", userId: a.userId, perms: a.perms.length === perms.length ? [] : perms.map((p) => p.key) })}>
                {a.perms.length === perms.length ? "Hammasini olish" : "✓ Hammasi"}
              </button>
              {perms.map((p) => (
                <button
                  key={p.key}
                  disabled={!a.active}
                  className={cx("chip text-xs", a.perms.includes(p.key) && "!border-ink !bg-ink !text-paper")}
                  onClick={() => void post({ action: "update", userId: a.userId, perms: a.perms.includes(p.key) ? a.perms.filter((x) => x !== p.key) : [...a.perms, p.key] })}
                >
                  {p.label}
                </button>
              ))}
              <button className="btn-ghost btn-sm" onClick={() => void post({ action: "update", userId: a.userId, active: !a.active })}>
                {a.active ? "O‘chirish" : "Yoqish"}
              </button>
              <button className="btn-ghost btn-sm" onClick={() => void post({ action: "reset", userId: a.userId }, setCreds)}>
                Yangi parol
              </button>
            </span>
          </li>
        ))}
        {list?.length === 0 && <li className="p-4 text-sm text-muted">Hali assistent yo‘q.</li>}
      </ul>
    </section>
  );
}
