"use client";

import { useCallback, useEffect, useState } from "react";
import { InboxList, TestCountdown, type InboxItem, type TestOut } from "@/components/school/live";
import { ResultList, ResultStats, WeeklyChart } from "@/components/school/results";
import { Alert, PageLoader } from "@/components/ui";
import type { WeeklyResult } from "@/lib/school";

/*
 * Parent panel. Signs in with the child's login + password, but receives only a read-only
 * parent token (not the child's session). Lessons and account actions are not reachable.
 */

const KEY = "mm-parent-token";

interface ParentHome {
  tests?: TestOut[];
  inbox?: InboxItem[];
  child: { name: string; candidateId: string; firstName: string };
  groups: { id: string; name: string; subject: string | null; teacher: string | null }[];
  results: WeeklyResult[];
  mocks: { subjectCode: string; title: string; percent: number; at: number }[];
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { cache: "no-store", ...init });
  } catch {
    throw new Error("Server bilan aloqa yo‘q. Internetni tekshiring.");
  }
  const j = (await res.json().catch(() => null)) as { ok: boolean; data?: T; error?: { code: string; message: string } } | null;
  if (!j?.ok) {
    const e = new Error(j?.error?.message ?? "Xatolik yuz berdi.");
    (e as Error & { status?: number }).status = res.status;
    throw e;
  }
  return j.data as T;
}

export function ParentPanel() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from storage after mount
    setToken(localStorage.getItem(KEY));
  }, []);
  const logout = useCallback(() => {
    localStorage.removeItem(KEY);
    setToken(null);
  }, []);
  if (token === undefined) return <PageLoader />;
  return token ? (
    <Dashboard token={token} onLogout={logout} />
  ) : (
    <Login
      onDone={(t) => {
        localStorage.setItem(KEY, t);
        setToken(t);
      }}
    />
  );
}

function Login({ onDone }: { onDone: (token: string) => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await call<{ parentToken: string }>("/api/school/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "parent", login, password }) });
      onDone(r.parentToken);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:items-center">
      <div>
        <p className="eyebrow">Ota-onalar uchun</p>
        <h1 className="display mt-2 text-5xl leading-tight">Farzandingiz natijalarini kuzating</h1>
        <p className="mt-4 text-ink-2">Farzandingizning logini (ID raqami yoki emaili) va parolini kiriting. Siz faqat haftalik test natijalari va mock imtihon ballarini ko‘rasiz — farzandingiz hisobiga o‘zgartirish kiritib bo‘lmaydi.</p>
        <ul className="mt-6 space-y-2 text-sm text-ink-2">
          <li>📈 Haftalik o‘rtacha va o‘sish grafigi</li>
          <li>💬 O‘qituvchi izohlari</li>
          <li>📱 Android uchun alohida “Best Academy Ota-Ona” ilovasi ham bor</li>
        </ul>
      </div>
      <form onSubmit={submit} className="rounded-3xl border border-hair bg-card p-6 shadow-sm">
        <label className="block text-sm font-semibold" htmlFor="p-login">
          Farzandingiz logini
        </label>
        <input id="p-login" className="field mt-1" required autoComplete="off" autoCapitalize="none" placeholder="MM-26-000123 yoki email" value={login} onChange={(e) => setLogin(e.target.value)} />
        <label className="mt-4 block text-sm font-semibold" htmlFor="p-pass">
          Farzandingiz paroli
        </label>
        <input id="p-pass" className="field mt-1" required type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && (
          <Alert tone="error" className="mt-4">
            {err}
          </Alert>
        )}
        <button className="btn mt-5 w-full" disabled={busy}>
          {busy ? "Tekshirilmoqda…" : "Natijalarni ko‘rish"}
        </button>
        <p className="mt-3 text-xs text-muted">Kirish 30 kun saqlanadi. Begona qurilmada “Chiqish” tugmasini bosing.</p>
      </form>
    </div>
  );
}

function Dashboard({ token, onLogout }: { token: string; onLogout: () => void }) {
  const [data, setData] = useState<ParentHome | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    call<ParentHome>("/api/school/parent", { headers: { Authorization: `Bearer ${token}` } })
      .then(setData)
      .catch((e: Error & { status?: number }) => (e.status === 401 ? onLogout() : setErr(e.message)));
  }, [token, onLogout]);
  if (err) return <div className="mx-auto max-w-3xl px-4 py-10"><Alert tone="error">{err}</Alert></div>;
  if (!data) return <PageLoader />;
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Ota-ona paneli</p>
          <h1 className="display mt-1 text-4xl">{data.child.name}</h1>
          <p className="text-sm text-muted">
            ID: {data.child.candidateId}
            {data.groups.length > 0 && ` · ${data.groups.map((g) => g.name + (g.teacher ? ` (${g.teacher})` : "")).join(", ")}`}
          </p>
        </div>
        <button className="btn-ghost btn-sm" onClick={onLogout}>
          Chiqish
        </button>
      </div>
      <TestCountdown tests={data.tests ?? []} />
      <InboxList items={data.inbox ?? []} />
      <ResultStats results={data.results} />
      <WeeklyChart results={data.results} />
      <section>
        <h2 className="mb-3 font-semibold">Haftalik testlar</h2>
        <ResultList results={data.results} empty="O‘qituvchi hali haftalik natija kiritmagan." />
      </section>
      {data.mocks.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Mock imtihonlar</h2>
          <ul className="divide-y divide-hair rounded-2xl border border-hair bg-card">
            {data.mocks.map((m, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  {m.title}
                  <span className="block text-xs text-muted">{new Date(m.at).toLocaleDateString("uz-UZ")}</span>
                </span>
                <b className="font-mono">{m.percent}%</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
