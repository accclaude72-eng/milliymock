"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ResultList } from "@/components/school/results";
import { ReviewCard, type ReviewOut } from "@/components/school/review-view";
import { fmtSize } from "@/components/school/student-data";
import { TeacherProgram } from "@/components/school/teacher-program";
import { TitulTab } from "@/components/school/titul-tab";
import { AiTestsTab, AssistantsSection, AttendanceTab, NewStudentCard, SmsTab, StudentTools, TopicsTab } from "@/components/school/staff-tabs";
import { Alert, PageLoader } from "@/components/ui";
import { cx } from "@/lib/format-utils";
import { mondayOf, type WeeklyResult } from "@/lib/school";

/*
 * Teacher panel (web). Same API as the Android teacher app. The teacher's session is kept
 * in localStorage under its own key, separate from the student site session.
 */

const KEY = "mm-teacher-session";

interface Sess {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}
interface TGroup {
  id: string;
  name: string;
  subject: string | null;
  students: { id: string; name: string; candidateId: string }[];
}
interface THome {
  me: { name: string; login: string; subject: string | null };
  groups: TGroup[];
}
interface TLesson {
  id: string;
  title: string;
  kind: "video" | "file" | "link" | "text" | "test";
  hasSolution?: boolean;
  solutionName?: string | null;
  url: string | null;
  hasFile: boolean;
  fileName: string | null;
  size: number | null;
  createdAt: string;
}

class HttpErr extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}

async function raw<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { cache: "no-store", ...init });
  } catch {
    throw new HttpErr(0, "Server bilan aloqa yo‘q.");
  }
  const j = (await res.json().catch(() => null)) as { ok: boolean; data?: T; error?: { message: string } } | null;
  if (!j?.ok) throw new HttpErr(res.status, j?.error?.message ?? "Xatolik yuz berdi.");
  return j.data as T;
}

type CallFn = <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;

/** Uploads one file to the group's private storage; returns its storage path. */
async function uploadFile(call: CallFn, groupId: string, file: File): Promise<{ path: string; fileName: string; mime: string }> {
  const mime = file.type || "application/octet-stream";
  const u = await call<{ path: string; uploadUrl: string }>("/api/school/teacher/upload", { method: "POST", body: { groupId, fileName: file.name, mime, size: file.size } });
  const put = await fetch(u.uploadUrl, { method: "PUT", headers: { "Content-Type": mime, "x-upsert": "false" }, body: file });
  if (!put.ok) throw new Error(`“${file.name}” yuklanmadi. Qayta urinib ko‘ring.`);
  return { path: u.path, fileName: file.name, mime };
}

function useTeacherSession() {
  const [sess, setSess] = useState<Sess | null | undefined>(undefined);
  useEffect(() => {
    let s: Sess | null = null;
    try {
      s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from storage after mount
    setSess(s);
  }, []);
  const save = useCallback((s: Sess | null) => {
    if (s) localStorage.setItem(KEY, JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at }));
    else localStorage.removeItem(KEY);
    setSess(s);
  }, []);
  /** Refreshes the access token when it expires within `ahead` ms; returns the current session. */
  const fresh = useCallback(
    async (ahead = 60_000): Promise<Sess> => {
      let s: Sess | null = sess ?? null;
      try {
        s = (JSON.parse(localStorage.getItem(KEY) ?? "null") as Sess | null) ?? s;
      } catch {}
      if (!s) throw new HttpErr(401, "Qayta kiring.");
      if (s.expires_at * 1000 < Date.now() + ahead) {
        try {
          const r = await raw<{ session: Sess }>("/api/school/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: s.refresh_token }) });
          s = r.session;
          save(s);
        } catch {
          save(null);
          throw new HttpErr(401, "Sessiya tugadi. Qayta kiring.");
        }
      }
      return s;
    },
    [sess, save],
  );
  /** Authenticated JSON call; refreshes the access token when it is about to expire. */
  const call = useCallback(
    async <T,>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> => {
      let s = sess;
      if (!s) throw new HttpErr(401, "Qayta kiring.");
      if (s.expires_at * 1000 < Date.now() + 60_000) {
        try {
          const r = await raw<{ session: Sess }>("/api/school/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: s.refresh_token }) });
          s = r.session;
          save(s);
        } catch {
          save(null);
          throw new HttpErr(401, "Sessiya tugadi. Qayta kiring.");
        }
      }
      return raw<T>(path, {
        method: opts.method ?? "GET",
        headers: { Authorization: `Bearer ${s.access_token}`, ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}) },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
    },
    [sess, save],
  );
  return { sess, save, call, fresh };
}

export function TeacherPanel() {
  const { sess, save, call, fresh } = useTeacherSession();
  const logout = useCallback(() => save(null), [save]);
  const keepFresh = useCallback(() => fresh(10 * 60_000), [fresh]);
  if (sess === undefined) return <PageLoader />;
  if (!sess) return <TeacherLogin onDone={save} />;
  // The teacher's workspace is the USTOZ program itself (the platform panel opens inside it).
  return <TeacherProgram call={call} keepFresh={keepFresh} onLogout={logout} />;
}

/**
 * The admin opens any teacher's panel with every section (attendance, tests, topics, results, lessons,
 * messages, assistants…). Uses the admin session cookie; the server acts as that teacher (`?asTeacher=`).
 */
export function AdminTeacherPanel({ teacherId, onExit }: { teacherId: string; onExit: () => void }) {
  const call = useCallback(
    <T,>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> => {
      const u = new URL(path, window.location.origin);
      u.searchParams.set("asTeacher", teacherId);
      return raw<T>(u.pathname + u.search, {
        method: opts.method ?? "GET",
        headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
    },
    [teacherId],
  );
  return <TeacherHome key={teacherId} call={call} onLogout={onExit} />;
}

function TeacherLogin({ onDone }: { onDone: (s: Sess) => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <p className="eyebrow">O‘qituvchilar uchun</p>
      <h1 className="display mt-2 text-4xl">O‘qituvchi paneli</h1>
      <p className="mt-2 text-sm text-ink-2">Administrator bergan login va parol bilan kiring.</p>
      <form
        className="mt-6 space-y-4 rounded-3xl border border-hair bg-card p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            const r = await raw<{ session: Sess }>("/api/school/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "teacher", login, password }) });
            onDone(r.session);
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input className="field" required placeholder="Login" autoCapitalize="none" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} aria-label="Login" />
        <input className="field" required type="password" placeholder="Parol" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Parol" />
        {err && <Alert tone="error">{err}</Alert>}
        <button className="btn w-full" disabled={busy}>
          {busy ? "Kirilmoqda…" : "Kirish"}
        </button>
      </form>
    </div>
  );
}

type Call = <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;

interface EmbedView {
  view: string;
  g: string;
}

function TeacherHome({ call, onLogout, embedded, ev }: { call: Call; onLogout: () => void; embedded?: boolean; ev?: EmbedView }) {
  const [home, setHome] = useState<THome | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [gid, setGid] = useState<string | null>(null);
  const [hn, setHn] = useState(0);
  useEffect(() => {
    call<THome>("/api/school/teacher")
      .then((h) => {
        setHome(h);
        setGid((g) => g ?? (ev?.g && h.groups.some((x) => x.id === ev.g) ? ev.g : null) ?? h.groups[0]?.id ?? null);
      })
      .catch((e: HttpErr) => (e.status === 401 && !embedded ? onLogout() : setErr(e.status === 401 ? "Sessiya tugagan. Ustoz kabinetini qayta oching." : e.message)));
  }, [call, onLogout, hn, embedded]);
  const reloadHome = () => setHn((n) => n + 1);
  if (err) return <div className="mx-auto max-w-3xl px-4 py-10"><Alert tone="error">{err}</Alert></div>;
  if (!home) return <PageLoader />;
  const g = home.groups.find((x) => x.id === gid) ?? null;
  // Inside the USTOZ program each platform feature opens on its own, from the program's menu.
  if (ev?.view) {
    const pills = (
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {home.groups.map((x) => (
          <button key={x.id} onClick={() => setGid(x.id)} className={cx("shrink-0 rounded-full border px-4 py-2 text-sm", x.id === gid ? "border-ink bg-ink text-paper" : "border-hair bg-card")}>
            {x.name} · {x.students.length}
          </button>
        ))}
      </div>
    );
    const noGroup = <Alert tone="info">Hali guruh yo‘q. «Guruhlar» bo‘limida guruh oching — u platformada ham ochiladi.</Alert>;
    return (
      <div className="px-1 py-2">
        {ev.view === "ai" ? (
          <>
            <AgentAct call={call} />
            {home.groups.length ? <AiAgents call={call} groups={home.groups} /> : null}
          </>
        ) : ev.view === "assistants" ? (
          <AssistantsSection call={call} />
        ) : (GTABS as string[]).includes(ev.view) ? (
          home.groups.length === 0 ? (
            noGroup
          ) : (
            <>
              {pills}
              {g && <GroupWork key={g.id + ev.view} g={g} call={call} onMembers={reloadHome} groups={home.groups} teacher={home.me.name} initialTab={ev.view as GTab} single />}
            </>
          )
        ) : null}
      </div>
    );
  }
  return (
    <div className={embedded ? "px-1 py-2" : "mx-auto max-w-6xl px-4 py-8 sm:px-6"}>
      <div className={cx("flex flex-wrap items-end justify-between gap-3", embedded && "hidden")}>
        <div>
          <p className="eyebrow">O‘qituvchi paneli</p>
          <h1 className="display mt-1 text-4xl">{home.me.name}</h1>
          <p className="text-sm text-muted">
            Login: {home.me.login}
            {home.me.subject ? ` · ${home.me.subject}` : ""}
          </p>
        </div>
        {!embedded && (
          <button className="btn-ghost btn-sm" onClick={onLogout}>
            Chiqish
          </button>
        )}
      </div>
      <NewGroup call={call} onDone={(id) => { setGid(id); reloadHome(); }} />
      {home.groups.length === 0 ? (
        <Alert tone="info" className="mt-6">
          Hali guruhingiz yo‘q. Yuqorida yangi guruh yarating yoki administrator sizga guruh biriktiradi.
        </Alert>
      ) : (
        <>
          <div className="no-scrollbar -mx-4 mt-6 flex gap-2 overflow-x-auto px-4">
            {home.groups.map((x) => (
              <button key={x.id} onClick={() => setGid(x.id)} className={cx("shrink-0 rounded-full border px-4 py-2 text-sm", x.id === gid ? "border-ink bg-ink text-paper" : "border-hair bg-card")}>
                {x.name} · {x.students.length}
              </button>
            ))}
          </div>
          {g && <GroupWork key={g.id} g={g} call={call} onMembers={reloadHome} groups={home.groups} teacher={home.me.name} />}
          <AgentAct call={call} />
          <AiAgents call={call} groups={home.groups} />
        </>
      )}
      <AssistantsSection call={call} />
    </div>
  );
}

type GTab = "attendance" | "titul" | "aitest" | "topics" | "sms" | "enter" | "history" | "lessons" | "reviews" | "members" | "test";
const GTABS: GTab[] = ["attendance", "titul", "aitest", "topics", "sms", "enter", "history", "lessons", "reviews", "members", "test"];

function GroupWork({ g, call, onMembers, groups, teacher, initialTab, single }: { g: TGroup; call: Call; onMembers: () => void; groups: TGroup[]; teacher: string; initialTab?: GTab; single?: boolean }) {
  const [detail, setDetail] = useState<{ results: (WeeklyResult & { studentId: string })[]; lessons: TLesson[]; reviews: ReviewOut[] } | null>(null);
  const [tab, setTab] = useState<GTab>(initialTab ?? "attendance");
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    call<{ results: (WeeklyResult & { studentId: string })[]; lessons: TLesson[]; reviews: ReviewOut[] }>(`/api/school/teacher/group?id=${g.id}`).then(setDetail, () => setDetail({ results: [], lessons: [], reviews: [] }));
  }, [g.id, call, nonce]);
  const reload = () => setNonce((n) => n + 1);
  return (
    <div className="mt-6 space-y-5">
      <div role="tablist" className={cx("no-scrollbar flex gap-1 overflow-x-auto rounded-2xl bg-paper-2 p-1 sm:inline-flex", single && "hidden")}>
        {(
          [
            ["attendance", "🙋 Yo‘qlama"],
            ["titul", "📝 Titul test"],
            ["aitest", "🧪 AI test"],
            ["topics", "🎯 Mavzular"],
            ["sms", "📩 SMS"],
            ["enter", "Natija kiritish"],
            ["history", "Natijalar tarixi"],
            ["lessons", "Darslar va testlar"],
            ["reviews", "Javoblarni tekshirish"],
            ["members", `O‘quvchilar (${g.students.length})`],
            ["test", "⏰ Test sanasi"],
          ] as const
        ).map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx("shrink-0 rounded-xl px-3 py-2 text-sm font-medium", tab === id ? "bg-card shadow-sm" : "text-ink-2")}>
            {l}
          </button>
        ))}
      </div>
      {tab === "attendance" ? (
        <AttendanceTab g={g} call={call} />
      ) : tab === "titul" ? (
        <TitulTab g={g} call={call} groups={groups} teacher={teacher} />
      ) : tab === "aitest" ? (
        <AiTestsTab g={g} call={call} />
      ) : tab === "topics" ? (
        <TopicsTab g={g} call={call} />
      ) : tab === "sms" ? (
        <SmsTab g={g} call={call} />
      ) : tab === "test" ? (
        <TestDate g={g} call={call} />
      ) : tab === "members" ? (
        <Members g={g} call={call} onChange={onMembers} groups={groups} />
      ) : tab === "reviews" && detail ? (
        <Reviews g={g} reviews={detail.reviews} call={call} onChange={reload} />
      ) : !detail ? (
        <PageLoader />
      ) : tab === "enter" ? (
        <EnterResults g={g} call={call} onSaved={reload} />
      ) : tab === "history" ? (
        <ResultList results={detail.results.map((r) => ({ ...r, groupName: g.students.find((s) => s.id === r.studentId)?.name ?? "" }))} />
      ) : (
        <LessonsAdmin g={g} lessons={detail.lessons} call={call} onChange={reload} />
      )}
    </div>
  );
}

function EnterResults({ g, call, onSaved }: { g: TGroup; call: Call; onSaved: () => void }) {
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [title, setTitle] = useState("Haftalik test");
  const [max, setMax] = useState("30");
  const [scores, setScores] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const maxN = Number(max);
  const filled = useMemo(() => Object.values(scores).filter((v) => v.trim() !== "").length, [scores]);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const rows = g.students.filter((s) => (scores[s.id] ?? "").trim() !== "").map((s) => ({ studentId: s.id, score: Number(scores[s.id].replace(",", ".")), note: notes[s.id]?.trim() || null }));
      if (!rows.length) throw new Error("Kamida bitta o‘quvchiga ball kiriting.");
      if (rows.some((r) => !Number.isFinite(r.score) || r.score < 0 || r.score > maxN)) throw new Error(`Ballar 0 dan ${maxN} gacha bo‘lishi kerak.`);
      const r = await call<{ saved: number }>("/api/school/teacher/results", { method: "POST", body: { groupId: g.id, weekStart: week, title, maxScore: maxN, rows } });
      setMsg({ ok: true, t: `${r.saved} ta natija saqlandi. O‘quvchilar va ota-onalar endi ko‘radi.` });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, t: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-2xl border border-hair bg-card p-4 sm:grid-cols-3">
        <label className="text-sm">
          Hafta (dushanba)
          <input type="date" className="field mt-1" value={week} onChange={(e) => e.target.value && setWeek(mondayOf(e.target.value))} />
        </label>
        <label className="text-sm">
          Test nomi
          <input className="field mt-1" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="text-sm">
          Maksimal ball
          <input className="field mt-1" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
      </div>
      <ul className="divide-y divide-hair rounded-2xl border border-hair bg-card">
        {g.students.map((s) => (
          <li key={s.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_7rem_1.2fr] sm:items-center">
            <span className="text-sm">
              <b>{s.name}</b> <span className="text-xs text-muted">{s.candidateId}</span>
            </span>
            <input className="field" inputMode="decimal" placeholder={`0–${max}`} value={scores[s.id] ?? ""} onChange={(e) => setScores({ ...scores, [s.id]: e.target.value })} aria-label={`${s.name} balli`} />
            <input className="field" placeholder="Izoh (ixtiyoriy)" maxLength={500} value={notes[s.id] ?? ""} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })} aria-label={`${s.name} izohi`} />
          </li>
        ))}
        {g.students.length === 0 && <li className="p-4 text-sm text-muted">Guruhda hali o‘quvchi yo‘q.</li>}
      </ul>
      {msg && <Alert tone={msg.ok ? "ok" : "error"}>{msg.t}</Alert>}
      <button className="btn" disabled={busy || !filled || !(maxN > 0) || !title.trim()} onClick={save}>
        {busy ? "Saqlanmoqda…" : `Saqlash (${filled} ta)`}
      </button>
    </div>
  );
}

function LessonsAdmin({ g, lessons, call, onChange }: { g: TGroup; lessons: TLesson[]; call: Call; onChange: () => void }) {
  const [kind, setKind] = useState<TLesson["kind"]>("video");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sol, setSol] = useState<File | null>(null);
  const [solText, setSolText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      setBusy("Fayl yuklanmoqda…");
      const up = file ? await uploadFile(call, g.id, file) : null;
      const solUp = kind === "test" && sol ? await uploadFile(call, g.id, sol) : null;
      setBusy("Saqlanmoqda…");
      await call("/api/school/teacher/lessons", {
        method: "POST",
        body: { groupId: g.id, title, body: body || null, kind, url: up ? null : url.trim() || null, file: up, solution: solUp, solutionText: kind === "test" ? solText.trim() || null : null },
      });
      setTitle("");
      setBody("");
      setUrl("");
      setFile(null);
      setSol(null);
      setSolText("");
      setMsg({ ok: true, t: "Dars qo‘shildi. Guruh o‘quvchilari uni ko‘radi." });
      onChange();
    } catch (e) {
      setMsg({ ok: false, t: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-hair bg-card p-4">
        <h3 className="font-semibold">Yangi qo‘shimcha dars</h3>
        <div className="grid grid-cols-5 gap-1 rounded-xl bg-paper-2 p-1 text-sm">
          {(
            [
              ["test", "🧾 Test"],
              ["video", "🎬 Video"],
              ["file", "📄 Fayl"],
              ["link", "🔗 Havola"],
              ["text", "📝 Matn"],
            ] as const
          ).map(([k, l]) => (
            <button type="button" key={k} onClick={() => setKind(k)} className={cx("rounded-lg py-1.5", kind === k ? "bg-card shadow-sm" : "text-ink-2")}>
              {l}
            </button>
          ))}
        </div>
        <input className="field" required maxLength={140} placeholder="Sarlavha" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Sarlavha" />
        <textarea className="field min-h-24" maxLength={4000} placeholder="Tavsif yoki vazifa (ixtiyoriy)" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Tavsif" />
        {kind === "test" && (
          <div className="space-y-2 rounded-xl border border-hair p-3 text-sm">
            <label className="block">
              Testning asl nusxasi (PDF yoki rasm)
              <input type="file" className="mt-1 block w-full" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <label className="block">
              To‘liq yechimlar fayli (PDF yoki rasm)
              <input type="file" className="mt-1 block w-full" accept="application/pdf,image/*" onChange={(e) => setSol(e.target.files?.[0] ?? null)} />
            </label>
            <textarea className="field min-h-24" maxLength={8000} placeholder="yoki yechimlarni matn ko‘rinishida yozing (1-savol: B, chunki …)" value={solText} onChange={(e) => setSolText(e.target.value)} aria-label="Yechim matni" />
            <p className="text-xs text-muted">Test va yechim shu guruhdagi barcha o‘quvchilarga ko‘rinadi.</p>
          </div>
        )}
        {kind !== "text" && kind !== "test" && (
          <>
            {(kind === "video" || kind === "link") && <input className="field" type="url" placeholder="https://youtube.com/… yoki boshqa havola" value={url} onChange={(e) => setUrl(e.target.value)} disabled={!!file} aria-label="Havola" />}
            {(kind === "video" || kind === "file") && (
              <label className="block text-sm">
                {kind === "video" ? "yoki video faylni yuklang (50 MB gacha)" : "Fayl (PDF, Word, rasm… 50 MB gacha)"}
                <input type="file" className="mt-1 block w-full text-sm" accept={kind === "video" ? "video/*" : undefined} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
            )}
          </>
        )}
        {msg && <Alert tone={msg.ok ? "ok" : "error"}>{msg.t}</Alert>}
        <button className="btn" disabled={!!busy || !title.trim() || (kind === "test" ? !file || (!sol && !solText.trim()) : kind !== "text" && !file && !url.trim())}>
          {busy ?? "Qo‘shish"}
        </button>
      </form>
      <ul className="space-y-2">
        {lessons.map((l) => (
          <li key={l.id} className="flex items-start justify-between gap-3 rounded-2xl border border-hair bg-card p-3 text-sm">
            <span className="min-w-0">
              <b className="block">{l.title}</b>
              <span className="text-xs text-muted">
                {l.kind === "test" ? `test${l.hasSolution ? " + yechim" : ""}` : l.kind} · {new Date(l.createdAt).toLocaleDateString("uz-UZ")}
                {l.fileName ? ` · ${l.fileName} ${fmtSize(l.size)}` : l.url ? ` · ${l.url}` : ""}
              </span>
            </span>
            <button
              className="btn-ghost btn-sm shrink-0"
              onClick={async () => {
                if (!window.confirm(`“${l.title}” darsini o‘chirasizmi?`)) return;
                try {
                  await call(`/api/school/teacher/lessons?id=${l.id}`, { method: "DELETE" });
                  onChange();
                } catch (e) {
                  setMsg({ ok: false, t: (e as Error).message });
                }
              }}
            >
              O‘chirish
            </button>
          </li>
        ))}
        {lessons.length === 0 && <li className="rounded-2xl border border-dashed border-hair p-5 text-center text-sm text-muted">Hali dars qo‘shilmagan.</li>}
      </ul>
    </div>
  );
}

function NewGroup({ call, onDone }: { call: Call; onDone: (id: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="mt-6 flex flex-wrap gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        try {
          const r = await call<{ id: string }>("/api/school/teacher/groups", { method: "POST", body: { action: "create", name } });
          setName("");
          onDone(r.id);
        } catch (e) {
          setErr((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <input className="field max-w-xs" required minLength={2} maxLength={80} placeholder="Yangi guruh nomi (masalan: 9-B kimyo)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Yangi guruh nomi" />
      <button className="btn" disabled={busy || name.trim().length < 2}>
        + Guruh yaratish
      </button>
      {err && <span className="self-center text-sm text-accent">{err}</span>}
    </form>
  );
}

function Members({ g, call, onChange, groups }: { g: TGroup; call: Call; onChange: () => void; groups: TGroup[] }) {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const act = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await call("/api/school/teacher/groups", { method: "POST", body: { groupId: g.id, ...body } });
      setMsg({ ok: true, t: done });
      onChange();
    } catch (e) {
      setMsg({ ok: false, t: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <NewStudentCard groups={groups} defaultGroup={g.id} call={call} onDone={onChange} />
      <form
        className="flex flex-wrap gap-2 rounded-2xl border border-hair bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void act({ action: "add", candidateId: id.trim() }, "O‘quvchi guruhga qo‘shildi.").then(() => setId(""));
        }}
      >
        <input className="field max-w-xs" required placeholder="O‘quvchi ID raqami: MM-26-000123" value={id} onChange={(e) => setId(e.target.value)} aria-label="O‘quvchi ID raqami" />
        <button className="btn" disabled={busy || id.trim().length < 5}>
          Qo‘shish
        </button>
        <p className="w-full text-xs text-muted">O‘quvchi ID raqamini saytdagi kabinetidan (yoki ilovaning Profil bo‘limidan) oladi.</p>
      </form>
      {msg && <Alert tone={msg.ok ? "ok" : "error"}>{msg.t}</Alert>}
      <ul className="divide-y divide-hair rounded-2xl border border-hair bg-card">
        {g.students.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <span>
              <b>{s.name}</b> <span className="text-xs text-muted">{s.candidateId}</span>
            </span>
            <span className="order-last w-full sm:order-none sm:w-auto">
              <StudentTools studentId={s.id} name={s.name} call={call} />
            </span>
            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => window.confirm(`${s.name} guruhdan chiqarilsinmi?`) && act({ action: "remove", studentId: s.id }, `${s.name} guruhdan chiqarildi.`)}>
              Chiqarish
            </button>
          </li>
        ))}
        {g.students.length === 0 && <li className="p-4 text-sm text-muted">Hali o‘quvchi yo‘q.</li>}
      </ul>
    </div>
  );
}

interface QRow {
  q: string;
  ok: boolean;
  correct: string;
  note: string;
  file: File | null;
}

function Reviews({ g, reviews, call, onChange }: { g: TGroup; reviews: ReviewOut[]; call: Call; onChange: () => void }) {
  const [student, setStudent] = useState(g.students[0]?.id ?? "");
  const [title, setTitle] = useState("Haftalik test");
  const [sheets, setSheets] = useState<File[]>([]);
  const [rows, setRows] = useState<QRow[]>(() => Array.from({ length: 10 }, (_, i) => ({ q: String(i + 1), ok: true, correct: "", note: "", file: null })));
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const setRow = (i: number, p: Partial<QRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const setCount = (n: number) => setRows((rs) => Array.from({ length: Math.max(1, Math.min(200, n)) }, (_, i) => rs[i] ?? { q: String(i + 1), ok: true, correct: "", note: "", file: null }));
  const names = new Map(g.students.map((s) => [s.id, s.name]));

  const save = async () => {
    setMsg(null);
    try {
      if (!student) throw new Error("O‘quvchini tanlang.");
      setBusy("Rasmlar yuklanmoqda…");
      const sheetPaths: string[] = [];
      for (const f of sheets) sheetPaths.push((await uploadFile(call, g.id, f)).path);
      const items = [];
      for (const r of rows) items.push({ q: r.q, ok: r.ok, correct: r.ok ? null : r.correct.trim() || null, note: r.note.trim() || null, image: !r.ok && r.file ? (await uploadFile(call, g.id, r.file)).path : null });
      setBusy("Saqlanmoqda…");
      await call("/api/school/teacher/reviews", { method: "POST", body: { groupId: g.id, studentId: student, title, sheets: sheetPaths, items } });
      setMsg({ ok: true, t: `${names.get(student)} uchun tekshiruv saqlandi. O‘quvchi xatolari va yechimlarni ko‘radi.` });
      setSheets([]);
      setRows((rs) => rs.map((r) => ({ ...r, ok: true, correct: "", note: "", file: null })));
      onChange();
    } catch (e) {
      setMsg({ ok: false, t: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-3 rounded-2xl border border-hair bg-card p-4">
        <h3 className="font-semibold">O‘quvchi javobini tekshirish</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          <select className="field" value={student} onChange={(e) => setStudent(e.target.value)} aria-label="O‘quvchi">
            {g.students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input className="field" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Test nomi" />
          <label className="text-sm">
            Savollar soni
            <input className="field mt-1" type="number" min={1} max={200} value={rows.length} onChange={(e) => setCount(Number(e.target.value) || 1)} />
          </label>
        </div>
        <label className="block text-sm">
          O‘quvchi javob varag‘i rasmlari ({sheets.length} ta)
          <input type="file" accept="image/*" multiple className="mt-1 block w-full" onChange={(e) => setSheets([...(e.target.files ?? [])].slice(0, 20))} />
        </label>
        <p className="text-xs text-muted">Xato savolni bosing — to‘g‘ri javob, izoh va yechim rasmini qo‘shing.</p>
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className={cx("rounded-xl border p-2", r.ok ? "border-hair" : "border-accent bg-accent-soft/30")}>
              <div className="flex items-center gap-2">
                <span className="w-16 text-sm font-semibold">{r.q}-savol</span>
                <button type="button" className={cx("btn-sm rounded-lg px-3", r.ok ? "bg-ok text-paper" : "border border-hair")} onClick={() => setRow(i, { ok: true })}>
                  ✓ To‘g‘ri
                </button>
                <button type="button" className={cx("btn-sm rounded-lg px-3", !r.ok ? "bg-accent text-paper" : "border border-hair")} onClick={() => setRow(i, { ok: false })}>
                  ✗ Xato
                </button>
              </div>
              {!r.ok && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input className="field" placeholder="To‘g‘ri javob (masalan: B)" maxLength={200} value={r.correct} onChange={(e) => setRow(i, { correct: e.target.value })} aria-label={`${r.q}-savol to‘g‘ri javobi`} />
                  <input className="field" placeholder="Izoh (ixtiyoriy)" maxLength={1000} value={r.note} onChange={(e) => setRow(i, { note: e.target.value })} aria-label={`${r.q}-savol izohi`} />
                  <label className="text-xs sm:col-span-2">
                    Yechim rasmi
                    <input type="file" accept="image/*" className="mt-1 block w-full" onChange={(e) => setRow(i, { file: e.target.files?.[0] ?? null })} />
                  </label>
                </div>
              )}
            </li>
          ))}
        </ul>
        {msg && <Alert tone={msg.ok ? "ok" : "error"}>{msg.t}</Alert>}
        <button className="btn" disabled={!!busy || !student || !title.trim() || g.students.length === 0} onClick={save}>
          {busy ?? `Saqlash (${rows.filter((r) => !r.ok).length} ta xato)`}
        </button>
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">Tekshirilganlar</h3>
        {reviews.map((r) => (
          <ReviewCard
            key={r.id}
            r={r}
            subtitle={names.get(r.studentId) ?? ""}
            onDelete={async () => {
              if (!window.confirm("Tekshiruv o‘chirilsinmi?")) return;
              await call(`/api/school/teacher/reviews?id=${r.id}`, { method: "DELETE" }).catch(() => undefined);
              onChange();
            }}
          />
        ))}
        {reviews.length === 0 && <p className="rounded-2xl border border-dashed border-hair p-5 text-center text-sm text-muted">Hali tekshiruv yo‘q.</p>}
      </div>
    </div>
  );
}

function TestDate({ g, call }: { g: TGroup; call: Call }) {
  const [tests, setTests] = useState<{ id: string; title: string; startsAt: string }[] | null>(null);
  const [title, setTitle] = useState("Haftalik test");
  const [at, setAt] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    call<{ tests: { id: string; title: string; startsAt: string }[] }>(`/api/school/teacher/tests?groupId=${g.id}`).then((r) => setTests(r.tests), () => setTests([]));
  }, [call, g.id, n]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        className="space-y-3 rounded-2xl border border-hair bg-card p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setMsg(null);
          try {
            await call("/api/school/teacher/tests", { method: "POST", body: { groupId: g.id, title, startsAt: new Date(at).toISOString() } });
            setMsg({ ok: true, t: "Taymer ishga tushdi: o‘quvchilar va ota-onalar teskari sanoqni ko‘radi, vaqt tugaganda “Haftalik test boshlandi” bildirishnomasi boradi." });
            setN((x) => x + 1);
          } catch (e) {
            setMsg({ ok: false, t: (e as Error).message });
          }
        }}
      >
        <h3 className="font-semibold">Haftalik test sanasi va taymer</h3>
        <input className="field" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Test nomi" />
        <input className="field" type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} aria-label="Boshlanish vaqti" />
        {msg && <Alert tone={msg.ok ? "ok" : "error"}>{msg.t}</Alert>}
        <button className="btn" disabled={!at || !title.trim()}>
          ▶ Taymerni boshlash
        </button>
      </form>
      <ul className="space-y-2">
        {(tests ?? []).map((t) => (
          <li key={t.id} className="flex items-center justify-between rounded-2xl border border-hair bg-card px-4 py-3 text-sm">
            <span>
              <b>{t.title}</b> · {new Date(t.startsAt).toLocaleString("uz-UZ")}
            </span>
            <button className="btn-ghost btn-sm" onClick={() => call(`/api/school/teacher/tests?id=${t.id}`, { method: "DELETE" }).then(() => setN((x) => x + 1), () => undefined)}>
              Bekor qilish
            </button>
          </li>
        ))}
        {tests?.length === 0 && <li className="rounded-2xl border border-dashed border-hair p-5 text-center text-sm text-muted">Rejalashtirilgan test yo‘q.</li>}
      </ul>
    </div>
  );
}

interface AiTask {
  id: string;
  agent: number;
  kind: string;
  prompt: string;
  status: string;
  result: string | null;
  createdAt: string;
}

const AI_KINDS = [
  ["analyze", "📊 Guruh tahlili"],
  ["feedback", "💬 Har o‘quvchiga fikr"],
  ["questions", "🧾 Test savollari tuzish"],
  ["lesson", "📚 Dars rejasi"],
  ["free", "✍️ Erkin topshiriq"],
] as const;

/** Teacher gives tasks to the Base44 AI agents (one, the other, or both in parallel). */
interface ActRun {
  id: string;
  task: string;
  report: string;
  error?: string;
  startedAt: number;
  actions: { method: string; path: string; outcome: string; reason?: string }[];
}
interface ActPending {
  id: string;
  method: string;
  path: string;
  reason: string;
  task: string;
}
const SECTION: Record<string, string> = { attendance: "Yo‘qlama", topics: "Mavzular", "ai-tests": "AI test", titul: "Titul test", results: "Natijalar", tests: "Test sanasi", schedule: "Jadval", lessons: "Darslar", reviews: "Tekshirish", messages: "Xabar", message: "Xabar", sms: "SMS", students: "O‘quvchilar", groups: "Guruhlar", questions: "Savollar" };
const actLabel = (m: string, p: string) => `${SECTION[p.split("?")[0].replace("/api/school/teacher", "").replace(/^\//, "")] ?? p} — ${m === "DELETE" ? "o‘chirish" : m === "GET" ? "ko‘rish" : "o‘zgartirish"}`;

/** The teacher's AI agents doing work on the site in the teacher's name (own groups only). */
function AgentAct({ call }: { call: Call }) {
  const [task, setTask] = useState("");
  const [agent, setAgent] = useState<"1" | "2">("1");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [runs, setRuns] = useState<ActRun[]>([]);
  const [pending, setPending] = useState<ActPending[]>([]);
  const [n, setN] = useState(0);
  useEffect(() => {
    call<{ runs: ActRun[]; pending: ActPending[] }>("/api/school/teacher/ai/act").then((r) => (setRuns(r.runs), setPending(r.pending)), () => undefined);
  }, [call, n]);
  const decide = async (id: string, decision: "confirm" | "decline") => {
    try {
      await call("/api/school/teacher/ai/act", { method: "PATCH", body: { id, decision } });
    } catch (e) {
      setErr((e as Error).message);
    }
    setN((x) => x + 1);
  };
  return (
    <section className="mt-8 rounded-3xl border border-hair bg-card p-5">
      <p className="eyebrow">AI agentlar · saytda bajarish</p>
      <h2 className="display mt-1 text-2xl">🛠 Agentga buyruq bering</h2>
      <p className="mt-1 text-sm text-muted">Agent sizning nomingizdan, faqat sizning guruhlaringizda ishlaydi: yo‘qlama, mavzular, testlar, natijalar, darslar, xabarlar, jadval. O‘chirish, SMS va parol — sizning tasdig‘ingiz bilan.</p>
      <textarea className="field mt-3 min-h-24 w-full" maxLength={4000} placeholder="Masalan: 9-B guruhiga ertangi nazorat haqida xabar yoz" value={task} onChange={(e) => setTask(e.target.value)} />
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        Agent:
        {(["1", "2"] as const).map((a) => (
          <button key={a} className={cx("rounded-xl border px-3 py-1", agent === a ? "border-ink bg-ink text-paper" : "border-hair")} onClick={() => setAgent(a)}>
            Agent {a}
          </button>
        ))}
        <button
          className="btn ml-auto"
          disabled={busy || task.trim().length < 3}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await call("/api/school/teacher/ai/act", { method: "POST", body: { task: task.trim(), agent } });
              setTask("");
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
              setN((x) => x + 1);
            }
          }}
        >
          {busy ? "Agent ishlayapti… (1–4 daqiqa)" : "🛠 Bajarish"}
        </button>
      </div>
      {err && <Alert tone="error" className="mt-3">{err}</Alert>}
      {pending.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="font-semibold">🛡️ Tasdiq kutayotgan amallar ({pending.length})</p>
          {pending.map((p) => (
            <div key={p.id} className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
              <b>{actLabel(p.method, p.path)}</b>
              {p.reason && <p className="text-muted">{p.reason}</p>}
              <p className="text-xs text-muted">Topshiriq: {p.task}</p>
              <div className="mt-2 flex gap-2">
                <button className="btn btn-sm" onClick={() => decide(p.id, "confirm")}>✅ Tasdiqlash</button>
                <button className="btn-ghost btn-sm" onClick={() => decide(p.id, "decline")}>Rad etish</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 space-y-2">
        {runs.map((r) => (
          <details key={r.id} className="rounded-2xl border border-hair p-3 text-sm">
            <summary className="cursor-pointer">
              <b>{r.task.slice(0, 140)}</b>{" "}
              <span className="text-muted">
                · {r.error ? "⚠️ xato" : "✅ tugadi"} · {r.actions.filter((a) => a.outcome === "done" && a.method !== "GET").length} ta o‘zgarish · {new Date(r.startedAt).toLocaleString("uz")}
              </span>
            </summary>
            <p className="mt-2 whitespace-pre-wrap">{r.report || r.error}</p>
            <ul className="mt-2 text-xs text-muted">
              {r.actions.filter((a) => a.method !== "GET").map((a, i) => (
                <li key={i}>{a.outcome === "done" ? "✓" : a.outcome === "pending" ? "⏸" : "✗"} {actLabel(a.method, a.path)}</li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}

function AiAgents({ call, groups }: { call: Call; groups: TGroup[] }) {
  const [kind, setKind] = useState<(typeof AI_KINDS)[number][0]>("analyze");
  const [agent, setAgent] = useState<"1" | "2" | "both">("both");
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tasks, setTasks] = useState<AiTask[]>([]);
  const [n, setN] = useState(0);
  useEffect(() => {
    call<{ tasks: AiTask[] }>("/api/school/teacher/ai").then((r) => setTasks(r.tasks), () => undefined);
  }, [call, n]);
  return (
    <section className="mt-10 space-y-4">
      <h2 className="display text-2xl">🤖 AI agentlar</h2>
      <div className="space-y-3 rounded-2xl border border-hair bg-card p-4">
        <div className="flex flex-wrap gap-1">
          {AI_KINDS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={cx("rounded-xl px-3 py-2 text-sm", kind === k ? "bg-ink text-paper" : "bg-paper-2")}>
              {l}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <select className="field" value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Guruh">
            <option value="">Guruhsiz</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <select className="field" value={agent} onChange={(e) => setAgent(e.target.value as "1" | "2" | "both")} aria-label="Agent">
            <option value="both">⚡ Ikkala agent parallel (tezroq)</option>
            <option value="1">Agent 1</option>
            <option value="2">Agent 2</option>
          </select>
        </div>
        <textarea className="field min-h-24" maxLength={4000} placeholder="Topshiriq / mavzu (masalan: “Organik kimyo, 10 ta savol, o‘rta daraja”)" value={text} onChange={(e) => setText(e.target.value)} aria-label="Topshiriq" />
        {err && <Alert tone="error">{err}</Alert>}
        <button
          className="btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await call("/api/school/teacher/ai", { method: "POST", body: { kind, agent, groupId: groupId || null, text } });
              setN((x) => x + 1);
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "AI ishlayapti… (1–3 daqiqa)" : "Topshiriqni berish"}
        </button>
      </div>
      {tasks.map((t) => (
        <details key={t.id} className="rounded-2xl border border-hair bg-card p-4">
          <summary className="cursor-pointer">
            <b>Agent {t.agent}</b> · {AI_KINDS.find(([k]) => k === t.kind)?.[1] ?? t.kind} · {t.status === "done" ? "✅" : t.status === "error" ? "⚠️" : "⏳"} <span className="text-xs text-muted">{new Date(t.createdAt).toLocaleString("uz-UZ")}</span>
            <span className="block truncate text-sm text-muted">{t.prompt}</span>
          </summary>
          <p className="mt-3 whitespace-pre-line text-sm">{t.result ?? "Bajarilmoqda…"}</p>
          {t.result && (
            <button className="btn-ghost btn-sm mt-2" onClick={() => navigator.clipboard?.writeText(t.result ?? "")}>
              Nusxalash
            </button>
          )}
        </details>
      ))}
    </section>
  );
}

/**
 * The platform panel shown inside the USTOZ program («Platforma» section). It borrows the program's
 * session through the program's bridge (website or app), so there is no second sign-in.
 */
export function EmbeddedTeacherPanel() {
  const [token, setToken] = useState<(() => string) | null | undefined>(undefined);
  const [ev, setEv] = useState<EmbedView>({ view: "", g: "" });
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the URL after mount
    setEv({ view: q.get("view") ?? "", g: q.get("g") ?? "" });
    let t: (() => string) | null = null;
    try {
      const b = (window.parent as Window & { BestAndroid?: { token?: () => string } }).BestAndroid;
      if (window.parent !== window && b?.token) t = () => b.token!();
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the parent frame after mount
    setToken(() => t);
  }, []);
  const call = useCallback(
    async <T,>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> => {
      const t = token?.() ?? "";
      if (!t) throw new HttpErr(401, "Ustoz kabinetiga qayta kiring.");
      return raw<T>(path, {
        method: opts.method ?? "GET",
        headers: { Authorization: `Bearer ${t}`, ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}) },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
    },
    [token],
  );
  const noop = useCallback(() => {}, []);
  const theme = useProgramTheme();
  const accent = useProgramAccent();
  return (
    <div className="ustoz-skin min-h-screen bg-paper text-ink" data-theme={theme} data-accent={accent}>
      {token === undefined ? <PageLoader /> : !token ? <div className="mx-auto max-w-md px-4 py-12"><Alert tone="info">Bu bo‘lim Ustoz kabineti ichida ochiladi.</Alert></div> : <TeacherHome call={call} onLogout={noop} embedded ev={ev} />}
    </div>
  );
}

/** The program's accent colour (its «Rang» choice, shared through localStorage). */
function useProgramAccent(): string {
  const [a, setA] = useState("sabzi");
  useEffect(() => {
    const read = () => {
      try {
        setA(localStorage.getItem("ahk-accent") || "sabzi");
      } catch {}
    };
    read();
    window.addEventListener("storage", read);
    const t = window.setInterval(read, 3000);
    return () => {
      window.removeEventListener("storage", read);
      window.clearInterval(t);
    };
  }, []);
  return a;
}

/** Follows the program's light / dark choice (its «Ko‘rinish» button), else the device setting. */
function useProgramTheme(): "light" | "dark" {
  const [t, setT] = useState<"light" | "dark">("light");
  useEffect(() => {
    // The site's own theme presets must not tint the program's look.
    document.documentElement.removeAttribute("data-theme");
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    let root: HTMLElement | null = null;
    try {
      root = window.parent !== window ? window.parent.document.documentElement : null;
    } catch {}
    const pick = () => {
      const v = root?.getAttribute("data-theme");
      setT(v === "dark" || v === "light" ? v : mq.matches ? "dark" : "light");
    };
    pick();
    const mo = root ? new MutationObserver(pick) : null;
    if (root && mo) mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    mq.addEventListener("change", pick);
    return () => {
      mo?.disconnect();
      mq.removeEventListener("change", pick);
    };
  }, []);
  return t;
}
