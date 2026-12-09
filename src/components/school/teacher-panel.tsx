"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ResultList } from "@/components/school/results";
import { fmtSize } from "@/components/school/student-data";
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
  kind: "video" | "file" | "link" | "text";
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
  return { sess, save, call };
}

export function TeacherPanel() {
  const { sess, save, call } = useTeacherSession();
  const logout = useCallback(() => save(null), [save]);
  if (sess === undefined) return <PageLoader />;
  if (!sess) return <TeacherLogin onDone={save} />;
  return <TeacherHome call={call} onLogout={logout} />;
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

function TeacherHome({ call, onLogout }: { call: Call; onLogout: () => void }) {
  const [home, setHome] = useState<THome | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [gid, setGid] = useState<string | null>(null);
  useEffect(() => {
    call<THome>("/api/school/teacher")
      .then((h) => {
        setHome(h);
        setGid((g) => g ?? h.groups[0]?.id ?? null);
      })
      .catch((e: HttpErr) => (e.status === 401 ? onLogout() : setErr(e.message)));
  }, [call, onLogout]);
  if (err) return <div className="mx-auto max-w-3xl px-4 py-10"><Alert tone="error">{err}</Alert></div>;
  if (!home) return <PageLoader />;
  const g = home.groups.find((x) => x.id === gid) ?? null;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">O‘qituvchi paneli</p>
          <h1 className="display mt-1 text-4xl">{home.me.name}</h1>
          <p className="text-sm text-muted">
            Login: {home.me.login}
            {home.me.subject ? ` · ${home.me.subject}` : ""}
          </p>
        </div>
        <button className="btn-ghost btn-sm" onClick={onLogout}>
          Chiqish
        </button>
      </div>
      {home.groups.length === 0 ? (
        <Alert tone="info" className="mt-6">
          Sizga hali guruh biriktirilmagan. Administrator guruh ochib, sizni unga biriktiradi.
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
          {g && <GroupWork key={g.id} g={g} call={call} />}
        </>
      )}
    </div>
  );
}

function GroupWork({ g, call }: { g: TGroup; call: Call }) {
  const [detail, setDetail] = useState<{ results: (WeeklyResult & { studentId: string })[]; lessons: TLesson[] } | null>(null);
  const [tab, setTab] = useState<"enter" | "history" | "lessons">("enter");
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    call<{ results: (WeeklyResult & { studentId: string })[]; lessons: TLesson[] }>(`/api/school/teacher/group?id=${g.id}`).then(setDetail, () => setDetail({ results: [], lessons: [] }));
  }, [g.id, call, nonce]);
  const reload = () => setNonce((n) => n + 1);
  return (
    <div className="mt-6 space-y-5">
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-2xl bg-paper-2 p-1 sm:inline-grid">
        {(
          [
            ["enter", "Natija kiritish"],
            ["history", "Natijalar tarixi"],
            ["lessons", "Darslar"],
          ] as const
        ).map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx("rounded-xl px-3 py-2 text-sm font-medium", tab === id ? "bg-card shadow-sm" : "text-ink-2")}>
            {l}
          </button>
        ))}
      </div>
      {!detail ? (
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
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      let up: { path: string; fileName: string; mime: string } | null = null;
      if (file) {
        setBusy("Fayl yuklanmoqda…");
        const mime = file.type || "application/octet-stream";
        const u = await call<{ path: string; uploadUrl: string }>("/api/school/teacher/upload", { method: "POST", body: { groupId: g.id, fileName: file.name, mime, size: file.size } });
        const put = await fetch(u.uploadUrl, { method: "PUT", headers: { "Content-Type": mime, "x-upsert": "false" }, body: file });
        if (!put.ok) throw new Error("Fayl yuklanmadi. Qayta urinib ko‘ring.");
        up = { path: u.path, fileName: file.name, mime };
      }
      setBusy("Saqlanmoqda…");
      await call("/api/school/teacher/lessons", { method: "POST", body: { groupId: g.id, title, body: body || null, kind, url: up ? null : url.trim() || null, file: up } });
      setTitle("");
      setBody("");
      setUrl("");
      setFile(null);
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
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-paper-2 p-1 text-sm">
          {(
            [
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
        {kind !== "text" && (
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
        <button className="btn" disabled={!!busy || !title.trim() || (kind !== "text" && !file && !url.trim())}>
          {busy ?? "Qo‘shish"}
        </button>
      </form>
      <ul className="space-y-2">
        {lessons.map((l) => (
          <li key={l.id} className="flex items-start justify-between gap-3 rounded-2xl border border-hair bg-card p-3 text-sm">
            <span className="min-w-0">
              <b className="block">{l.title}</b>
              <span className="text-xs text-muted">
                {l.kind} · {new Date(l.createdAt).toLocaleDateString("uz-UZ")}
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
