"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Alert, Logo, PageLoader, Spinner } from "@/components/ui";
import { ADMIN_PERMS } from "@/lib/admin-perms";
import { api, errorText } from "@/lib/api";
import { APPS, type AppDesign, type AppKey, PRESETS } from "@/lib/app-designs";
import { cx } from "@/lib/format-utils";

/*
 * CEO panel: the whole team, generated admins (/admin2 …) with the sections the CEO allows, the Android
 * apps' design (10 ready designs or any colours, applied online), every admin function and security.
 */

interface Admin {
  n: number;
  name: string;
  perms: string[];
  active: boolean;
  createdAt: string | null;
  lastLoginAt: string | null;
  path: string;
  fixedCode: boolean;
}
interface Staff {
  admins: Admin[];
  teachers: { id: string; name: string; login: string; subject: string | null; phone: string | null; active: boolean; groups: number; students: number; groupNames: string[]; assistants: number }[];
  assistants: { id: string; name: string; login: string; teacher: string; perms: string[]; active: boolean }[];
}

const call = <T,>(path: string, body?: unknown) => api<T>(path, { method: body === undefined ? "GET" : "POST", body, auth: false });
const when = (s: string | null) => (s ? new Date(s).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "hali kirmagan");

const TABS = [
  ["jamoa", "Jamoa"],
  ["adminlar", "Adminlar"],
  ["dizayn", "Ilovalar dizayni"],
  ["funksiyalar", "Admin funksiyalari"],
  ["xavfsizlik", "Xavfsizlik"],
] as const;
type Tab = (typeof TABS)[number][0];

export function CeoPanel() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("jamoa");
  const logout = async () => {
    await api("/api/admin/logout", { method: "POST", auth: false }).catch(() => undefined);
    router.replace("/ceo/kirish");
    router.refresh();
  };
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="shrink-0 bg-ink text-paper lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:flex-col">
        <div className="flex items-center justify-between px-4 py-4 lg:block lg:px-5 lg:py-6">
          <span className="text-sm [&_*]:!text-paper">
            <Logo />
          </span>
          <p className="font-mono text-[0.62rem] uppercase tracking-[0.16em] text-paper/60 lg:mt-2">CEO paneli</p>
        </div>
        <nav aria-label="CEO menyusi" className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col">
          {TABS.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined} className={cx("shrink-0 rounded-[2px] px-3 py-2 text-left text-sm", tab === id ? "bg-paper text-ink" : "text-paper/80 hover:bg-paper/10")}>
              {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto hidden p-4 lg:block">
          <button className="btn btn-sm w-full !border-paper/40 !bg-transparent !text-paper !shadow-none" onClick={logout}>
            Chiqish
          </button>
        </div>
      </aside>
      <main id="asosiy" className="min-w-0 flex-1 px-4 py-8 sm:px-8">
        {tab === "jamoa" && <TeamTab />}
        {tab === "adminlar" && <AdminsTab />}
        {tab === "dizayn" && <DesignTab />}
        {tab === "funksiyalar" && <FunctionsTab />}
        {tab === "xavfsizlik" && <SecurityTab />}
        <button className="btn btn-sm mt-10 lg:hidden" onClick={logout}>
          Chiqish
        </button>
      </main>
    </div>
  );
}

function Head({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-6">
      <h1 className="display text-4xl">{title}</h1>
      <p className="mt-1 text-sm text-ink-2">{text}</p>
    </div>
  );
}

/* ───────────────────────────── team */

function TeamTab() {
  const [d, setD] = useState<Staff | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    call<Staff>("/api/ceo/staff").then(setD, (e) => setErr(errorText(e)));
  }, []);
  if (err) return <Alert tone="error">{err}</Alert>;
  if (!d) return <PageLoader />;
  const students = d.teachers.reduce((s, t) => s + t.students, 0);
  return (
    <>
      <Head title="Butun jamoa" text="Adminlar, o‘qituvchilar va assistentlar — kim nima bilan shug‘ullanayotgani bir sahifada." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Adminlar", d.admins.filter((a) => a.active).length],
          ["O‘qituvchilar", d.teachers.filter((t) => t.active).length],
          ["Assistentlar", d.assistants.filter((a) => a.active).length],
          ["Guruhlardagi o‘quvchilar", students],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-hair bg-card p-4">
            <p className="eyebrow">{l}</p>
            <p className="display mt-1 text-3xl">{v}</p>
          </div>
        ))}
      </div>
      <h2 className="mt-8 font-semibold">Adminlar</h2>
      <div className="mt-2 overflow-x-auto rounded-2xl border border-hair">
        <table className="w-full text-sm">
          <thead className="bg-paper-2 text-left text-xs text-muted">
            <tr><th className="p-3">Admin</th><th className="p-3">Bo‘lim</th><th className="p-3">Ruxsatlar</th><th className="p-3">Oxirgi kirish</th><th className="p-3">Holat</th></tr>
          </thead>
          <tbody>
            {d.admins.map((a) => (
              <tr key={a.n} className="border-t border-hair">
                <td className="p-3 font-medium">{a.name}</td>
                <td className="p-3 font-mono">{a.path}</td>
                <td className="p-3">{a.perms.length === ADMIN_PERMS.length ? "hammasi" : `${a.perms.length} ta`}</td>
                <td className="p-3">{when(a.lastLoginAt)}</td>
                <td className="p-3">{a.active ? "faol" : "o‘chirilgan"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-8 font-semibold">O‘qituvchilar</h2>
      <div className="mt-2 overflow-x-auto rounded-2xl border border-hair">
        <table className="w-full text-sm">
          <thead className="bg-paper-2 text-left text-xs text-muted">
            <tr><th className="p-3">O‘qituvchi</th><th className="p-3">Fan</th><th className="p-3">Guruhlar</th><th className="p-3">O‘quvchi</th><th className="p-3">Assistent</th><th className="p-3">Login</th><th className="p-3">Holat</th></tr>
          </thead>
          <tbody>
            {d.teachers.map((t) => (
              <tr key={t.id} className="border-t border-hair">
                <td className="p-3 font-medium">{t.name}<div className="text-xs text-muted">{t.phone ?? ""}</div></td>
                <td className="p-3">{t.subject ?? "—"}</td>
                <td className="p-3" title={t.groupNames.join(", ")}>{t.groups}</td>
                <td className="p-3">{t.students}</td>
                <td className="p-3">{t.assistants}</td>
                <td className="p-3 font-mono text-xs">{t.login}</td>
                <td className="p-3">{t.active ? "faol" : "o‘chirilgan"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-8 font-semibold">Assistentlar</h2>
      <div className="mt-2 overflow-x-auto rounded-2xl border border-hair">
        <table className="w-full text-sm">
          <thead className="bg-paper-2 text-left text-xs text-muted">
            <tr><th className="p-3">Assistent</th><th className="p-3">O‘qituvchisi</th><th className="p-3">Ruxsatlar</th><th className="p-3">Login</th><th className="p-3">Holat</th></tr>
          </thead>
          <tbody>
            {d.assistants.length === 0 && <tr><td className="p-3 text-muted" colSpan={5}>Hali assistent yo‘q.</td></tr>}
            {d.assistants.map((a) => (
              <tr key={a.id} className="border-t border-hair">
                <td className="p-3 font-medium">{a.name}</td>
                <td className="p-3">{a.teacher}</td>
                <td className="p-3">{a.perms.join(", ") || "—"}</td>
                <td className="p-3 font-mono text-xs">{a.login}</td>
                <td className="p-3">{a.active ? "faol" : "o‘chirilgan"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-ink-2">
        O‘qituvchini qo‘shish, guruh berish yoki uning paneliga kirish: <Link className="underline" href="/admin/oqituvchilar">O‘qituvchilar va guruhlar</Link> · <Link className="underline" href="/admin/oqituvchi-paneli">O‘qituvchi panellari</Link>
      </p>
    </>
  );
}

/* ───────────────────────────── admins */

function PermPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {ADMIN_PERMS.map((p) => (
        <label key={p.key} className="flex items-start gap-2 rounded-xl border border-hair bg-paper px-3 py-2 text-sm">
          <input type="checkbox" className="mt-1" checked={value.includes(p.key)} onChange={(e) => onChange(e.target.checked ? [...value, p.key] : value.filter((x) => x !== p.key))} />
          <span>{p.label}</span>
        </label>
      ))}
    </div>
  );
}

function CodeBox({ title, path, code, onClose }: { title: string; path: string; code: string; onClose: () => void }) {
  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  return (
    <div className="rounded-2xl border-2 border-accent bg-accent-soft p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-2 text-sm">Bo‘lim: <a className="font-mono underline" href={path} target="_blank" rel="noreferrer">{url}</a></p>
      <p className="mt-1 text-sm">Kod: <span className="num select-all text-lg font-bold tracking-widest">{code}</span></p>
      <p className="mt-2 text-xs text-ink-2">Kod faqat hozir ko‘rinadi — adminga shaxsan bering. Yo‘qolsa «Yangi kod» bilan almashtirasiz.</p>
      <div className="mt-3 flex gap-2">
        <button className="btn btn-sm" onClick={() => void navigator.clipboard?.writeText(`${url}\nKod: ${code}`)}>Nusxa olish</button>
        <button className="btn-ghost btn-sm" onClick={onClose}>Yopish</button>
      </div>
    </div>
  );
}

function AdminsTab() {
  const [list, setList] = useState<Admin[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [perms, setPerms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<{ title: string; path: string; code: string } | null>(null);
  const load = useCallback(() => call<{ admins: Admin[] }>("/api/ceo/admins").then((r) => setList(r.admins), (e) => setErr(errorText(e))), []);
  useEffect(() => {
    void load();
  }, [load]);
  const upd = async (n: number, p: Record<string, unknown>, done?: (r: { code: string | null }) => void) => {
    setErr(null);
    try {
      const r = await call<{ code: string | null }>("/api/ceo/admins", { action: "update", n, ...p });
      done?.(r);
      await load();
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <>
      <Head title="Adminlar" text="Har bir admin o‘z bo‘limiga (/admin, /admin2 …) o‘z kodi bilan kiradi va faqat siz ruxsat bergan bo‘limlarni ko‘radi." />
      {err && <Alert tone="error" className="mb-4">{err}</Alert>}
      {shown && <div className="mb-6"><CodeBox {...shown} onClose={() => setShown(null)} /></div>}
      <div className="rounded-2xl border border-hair bg-card p-4">
        <h2 className="font-semibold">+ Yangi admin</h2>
        <input className="field mt-3 w-full" placeholder="Ismi yoki vazifasi (masalan: Moliyachi Dilshod)" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <p className="label mt-3">Qaysi bo‘limlarni ko‘radi</p>
        <PermPicker value={perms} onChange={setPerms} />
        <button
          className="btn mt-3"
          disabled={busy || !name.trim()}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              const r = await call<{ n: number; path: string; code: string }>("/api/ceo/admins", { action: "create", name: name.trim(), perms });
              setShown({ title: `Admin ${r.n} yaratildi — ${name.trim()}`, path: r.path, code: r.code });
              setName("");
              setPerms([]);
              await load();
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy && <Spinner />} Admin yaratish va kod generatsiya qilish
        </button>
      </div>
      {list === null ? (
        <PageLoader />
      ) : (
        <div className="mt-6 space-y-4">
          {list.map((a) => (
            <AdminCard key={a.n} a={a} onSave={(p) => upd(a.n, p)} onCode={() => upd(a.n, { regenerate: true }, (r) => r.code && setShown({ title: `${a.name} uchun yangi kod`, path: a.path, code: r.code }))} onLogout={() => upd(a.n, { logoutAll: true })} />
          ))}
        </div>
      )}
    </>
  );
}

function AdminCard({ a, onSave, onCode, onLogout }: { a: Admin; onSave: (p: Record<string, unknown>) => void; onCode: () => void; onLogout: () => void }) {
  const [perms, setPerms] = useState(a.perms);
  const changed = perms.slice().sort().join() !== a.perms.slice().sort().join();
  return (
    <div className={cx("rounded-2xl border border-hair bg-card p-4", !a.active && "opacity-60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{a.name} <span className="ml-1 font-mono text-xs text-muted">{a.path}</span></p>
          <p className="text-xs text-muted">Oxirgi kirish: {when(a.lastLoginAt)} · {a.active ? "faol" : "o‘chirilgan"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!a.fixedCode && <button className="btn-ghost btn-sm" onClick={onCode}>Yangi kod</button>}
          <button className="btn-ghost btn-sm" onClick={onLogout}>Sessiyalarni tugatish</button>
          <button className="btn-ghost btn-sm" onClick={() => onSave({ active: !a.active })}>{a.active ? "O‘chirish" : "Yoqish"}</button>
        </div>
      </div>
      <div className="mt-3">
        <PermPicker value={perms} onChange={setPerms} />
      </div>
      {changed && (
        <button className="btn btn-sm mt-3" onClick={() => onSave({ perms })}>
          Ruxsatlarni saqlash
        </button>
      )}
      {a.fixedCode && <p className="mt-2 text-xs text-muted">Asosiy admin kodi server sozlamasida (ADMIN_CODE_HASH). Ruxsatlarini va holatini shu yerdan boshqarasiz.</p>}
    </div>
  );
}

/* ───────────────────────────── app designs */

function PhonePreview({ d, label }: { d: AppDesign; label: string }) {
  const dark = d.mode === "dark";
  const r = d.corners === "sharp" ? 4 : d.corners === "soft" ? 12 : 20;
  const head = d.header === "flat" ? d.primary : d.header === "glass" ? `linear-gradient(135deg, ${d.deep}, ${d.primary}cc)` : `linear-gradient(135deg, ${d.deep}, ${d.primary})`;
  return (
    <div className="w-36 shrink-0 overflow-hidden rounded-[22px] border-4 border-ink/80" style={{ background: dark ? "#0A1226" : "#F4F7FC" }}>
      <div className="px-2.5 pb-3 pt-4 text-[10px] font-bold text-white" style={{ background: head, borderRadius: `0 0 ${r}px ${r}px` }}>
        {label}
        <div className="mt-2 flex gap-1">
          {[0, 1, 2].map((i) => <span key={i} className="h-5 flex-1 rounded" style={{ background: "rgba(255,255,255,.18)" }} />)}
        </div>
      </div>
      <div className="space-y-1.5 p-2">
        <div className="h-10 border" style={{ borderRadius: r / 1.6, background: dark ? "#111B33" : "#fff", borderColor: dark ? "#233154" : "#E1E7F2" }}>
          <div className="m-1.5 h-1.5 w-10 rounded" style={{ background: d.glow }} />
        </div>
        <div className="h-6 text-center text-[9px] font-bold leading-6 text-white" style={{ background: d.primary, borderRadius: r / 1.6 }}>Tugma</div>
      </div>
    </div>
  );
}

function DesignTab() {
  const [cur, setCur] = useState<Partial<Record<AppKey, AppDesign>> | null>(null);
  const [apps, setApps] = useState<AppKey[]>(["student"]);
  const [draft, setDraft] = useState<AppDesign>(PRESETS[0].d);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<{ designs: Partial<Record<AppKey, AppDesign>> }>("/api/ceo/designs").then((r) => setCur(r.designs), (e) => setMsg({ ok: false, t: errorText(e) }));
  }, []);
  const save = async (action: "set" | "reset") => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call<{ designs: Partial<Record<AppKey, AppDesign>> }>("/api/ceo/designs", action === "set" ? { action, apps, design: draft } : { action, apps });
      setCur(r.designs);
      setMsg({ ok: true, t: action === "set" ? "Saqlandi. Ilovalar keyingi ochilishda yangi dizaynda bo‘ladi." : "Asl dizaynga qaytarildi." });
    } catch (e) {
      setMsg({ ok: false, t: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  if (!cur) return <PageLoader />;
  return (
    <>
      <Head title="Ilovalar dizayni" text="O‘quvchi, o‘qituvchi, ota-ona, assistent, admin va SMS ilovalarining ko‘rinishini onlayn o‘zgartiring — APK qayta o‘rnatilmaydi." />
      <h2 className="font-semibold">Hozirgi holat</h2>
      <div className="no-scrollbar mt-3 flex gap-4 overflow-x-auto pb-2">
        {APPS.map((a) => (
          <div key={a.key} className="text-center text-xs">
            {cur[a.key] ? <PhonePreview d={cur[a.key]!} label={a.label} /> : <div className="flex h-[150px] w-36 items-center justify-center rounded-[22px] border-4 border-dashed border-hair text-muted">asl dizayn</div>}
            <p className="mt-1 font-medium">{a.label}</p>
          </div>
        ))}
      </div>
      <h2 className="mt-8 font-semibold">1. Qaysi ilovalarga</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        {APPS.map((a) => (
          <button key={a.key} className={cx("chip", apps.includes(a.key) && "!border-ink !bg-ink !text-paper")} onClick={() => setApps(apps.includes(a.key) ? apps.filter((x) => x !== a.key) : [...apps, a.key])}>
            {a.label}
          </button>
        ))}
        <button className="chip" onClick={() => setApps(APPS.map((a) => a.key))}>Hammasi</button>
      </div>
      <h2 className="mt-8 font-semibold">2. Tayyor dizayn (10 ta)</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {PRESETS.map((p) => (
          <button key={p.id} onClick={() => setDraft(p.d)} className={cx("rounded-2xl border-2 bg-card p-3 text-left", draft.preset === p.id ? "border-accent" : "border-hair")}>
            <div className="flex gap-1">
              {[p.d.deep, p.d.primary, p.d.glow].map((c) => <span key={c} className="h-6 flex-1 rounded" style={{ background: c }} />)}
            </div>
            <p className="mt-2 text-sm font-semibold">{p.name}</p>
            <p className="text-xs text-muted">{p.note}</p>
          </button>
        ))}
      </div>
      <h2 className="mt-8 font-semibold">3. O‘zingiz sozlang</h2>
      <div className="mt-3 flex flex-wrap items-start gap-6">
        <PhonePreview d={draft} label="Ko‘rinish" />
        <div className="grid min-w-64 flex-1 gap-3 sm:grid-cols-2">
          {(["primary", "deep", "glow"] as const).map((k) => (
            <label key={k} className="text-sm">
              <span className="label">{k === "primary" ? "Asosiy rang (tugmalar)" : k === "deep" ? "To‘q rang (sarlavha)" : "Yorqin urg‘u"}</span>
              <span className="flex items-center gap-2">
                <input type="color" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value.toUpperCase(), preset: "custom" })} className="h-10 w-14 rounded border border-hair" />
                <span className="num text-xs">{draft[k]}</span>
              </span>
            </label>
          ))}
          <label className="text-sm">
            <span className="label">Kunduz / tun</span>
            <select className="field" value={draft.mode} onChange={(e) => setDraft({ ...draft, mode: e.target.value as AppDesign["mode"], preset: "custom" })}>
              <option value="system">Telefon sozlamasiga qarab</option>
              <option value="light">Doim kunduzgi</option>
              <option value="dark">Doim tungi</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="label">Sarlavha</span>
            <select className="field" value={draft.header} onChange={(e) => setDraft({ ...draft, header: e.target.value as AppDesign["header"], preset: "custom" })}>
              <option value="gradient">Gradient</option>
              <option value="flat">Tekis rang</option>
              <option value="glass">Shishasimon</option>
            </select>
          </label>
          <label className="flex items-center gap-2 self-end text-sm">
            <input type="checkbox" checked={draft.snow} onChange={(e) => setDraft({ ...draft, snow: e.target.checked, preset: "custom" })} /> Qor animatsiyasi (teginsa to‘kiladi)
          </label>
          <label className="text-sm">
            <span className="label">Burchaklar</span>
            <select className="field" value={draft.corners} onChange={(e) => setDraft({ ...draft, corners: e.target.value as AppDesign["corners"], preset: "custom" })}>
              <option value="round">Yumaloq</option>
              <option value="soft">O‘rtacha</option>
              <option value="sharp">To‘g‘ri burchak</option>
            </select>
          </label>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <button className="btn" disabled={busy || !apps.length} onClick={() => save("set")}>
          {busy && <Spinner />} {apps.length} ta ilovaga qo‘llash
        </button>
        <button className="btn-ghost btn-sm" disabled={busy || !apps.length} onClick={() => save("reset")}>
          Asl dizaynga qaytarish
        </button>
      </div>
      {msg && <Alert tone={msg.ok ? "ok" : "error"} className="mt-3">{msg.t}</Alert>}
    </>
  );
}

/* ───────────────────────────── all admin functions */

const FUNCS: [string, string, string][] = [
  ["/admin", "Boshqaruv paneli", "Umumiy ko‘rsatkichlar"],
  ["/admin/materiallar", "Test materiallari", "Mock testlar, HTML yuklash"],
  ["/admin/natijalar", "Natijalar va tekshiruv", "Urinishlar, tekshirish"],
  ["/admin/foydalanuvchilar", "Foydalanuvchilar", "O‘quvchilar, bloklash"],
  ["/admin/formatlar", "Fanlar va formatlar", "Fanlar, imtihon formatlari"],
  ["/admin/oqituvchilar", "O‘qituvchilar va guruhlar", "Qo‘shish, guruh berish"],
  ["/admin/oqituvchi-paneli", "O‘qituvchi panellari", "Istalgan o‘qituvchi nomidan ishlash"],
  ["/admin/nazorat", "Nazorat", "Jonli faollik va tracker"],
  ["/admin/titul", "Titul testlar", "Varaq, skaner, Rasch"],
  ["/admin/sms", "SMS markazi", "Shablonlar, SMS telefonlar"],
  ["/admin/tolovlar", "To‘lovlar", "To‘lovlar va sozlamalar"],
  ["/admin/dizayn", "Sayt dizayni", "Saytning mavzusi"],
  ["/admin/agent", "AI agent", "Barcha bo‘limlar ustida AI"],
  ["/admin/sertifikatlar", "Sertifikat va bot", "Sertifikatlar, Telegram"],
  ["/admin/challenge", "Challenge va reyting", ""],
  ["/admin/ijtimoiy", "Battle va xonalar", ""],
  ["/admin/kartalar", "Flashcards", ""],
  ["/admin/videolar", "Video darslar", ""],
  ["/admin/muhokamalar", "Muhokamalar", ""],
  ["/admin/laboratoriya", "Laboratoriyaga ruxsat", ""],
  ["/admin/jurnal", "Audit jurnali", "Kim, qachon, nima qildi"],
];

function FunctionsTab() {
  return (
    <>
      <Head title="Admin funksiyalari" text="Asosiy adminning barcha bo‘limlari — CEO sifatida hammasiga to‘liq kirasiz (cheklovsiz)." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FUNCS.map(([href, t, s]) => (
          <Link key={href} href={href} className="rounded-2xl border border-hair bg-card p-4 hover:border-accent">
            <p className="font-semibold">{t}</p>
            {s && <p className="text-sm text-muted">{s}</p>}
          </Link>
        ))}
      </div>
    </>
  );
}

/* ───────────────────────────── security */

function SecurityTab() {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Head title="Xavfsizlik" text="Adminlarning kirishini bir zumda to‘xtatish va jurnal." />
      <div className="space-y-4">
        <div className="rounded-2xl border border-hair bg-card p-4">
          <p className="font-semibold">Barcha adminlarni chiqarib yuborish</p>
          <p className="text-sm text-ink-2">Har bir admin (asosiy admin ham) qayta kod bilan kirishi kerak bo‘ladi. Sizning CEO sessiyangiz qoladi.</p>
          <button
            className="btn btn-sm mt-3"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMsg(null);
              try {
                const r = await call<{ admins: Admin[] }>("/api/ceo/admins");
                for (const a of r.admins) await call("/api/ceo/admins", { action: "update", n: a.n, logoutAll: true });
                setMsg({ ok: true, t: `${r.admins.length} ta adminning sessiyasi tugatildi.` });
              } catch (e) {
                setMsg({ ok: false, t: errorText(e) });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Spinner />} Hammasini chiqarish
          </button>
        </div>
        <div className="rounded-2xl border border-hair bg-card p-4">
          <p className="font-semibold">Audit jurnali</p>
          <p className="text-sm text-ink-2">Har bir kirish, noto‘g‘ri urinish va o‘zgarish yozib boriladi.</p>
          <Link href="/admin/jurnal" className="btn btn-sm mt-3 inline-flex">Jurnalni ochish</Link>
        </div>
        <div className="rounded-2xl border border-hair bg-card p-4">
          <p className="font-semibold">CEO kodi</p>
          <p className="text-sm text-ink-2">Kod faqat server sozlamasida (CEO_CODE_HASH) shifrlangan holda turadi. Kirish urinishlari cheklangan: bir manzildan 15 daqiqada 5 ta, jami soatiga 20 ta.</p>
        </div>
      </div>
      {msg && <Alert tone={msg.ok ? "ok" : "error"} className="mt-3">{msg.t}</Alert>}
    </>
  );
}
