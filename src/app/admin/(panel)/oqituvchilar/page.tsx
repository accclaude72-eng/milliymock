"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { adminApi } from "@/lib/admin-api";
import { errorText } from "@/lib/api";
import { cx } from "@/lib/format-utils";

interface Teacher {
  userId: string;
  login: string;
  firstName: string;
  lastName: string;
  subject: string | null;
  phone: string | null;
  active: boolean;
  groups: number;
}
interface Member {
  userId: string;
  name: string;
  candidateId: string;
}
interface Group {
  id: string;
  name: string;
  subject: string | null;
  note: string | null;
  teacherId: string | null;
  createdByTeacher: boolean;
  students: Member[];
}
interface Found extends Member {
  email: string;
}

/** Shown once after create/reset: the admin hands these to the teacher. */
function Credentials({ c, onClose }: { c: { name: string; login: string; password: string; student?: boolean }; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = c.student ? `Best — o‘quvchi ilovasi\nO‘quvchi: ${c.name}\nLogin: ${c.login}\nParol: ${c.password}\n(Ota-ona ilovasiga ham shu login va parol bilan kiriladi.)` : `Best — o‘qituvchi ilovasi\nO‘qituvchi: ${c.name}\nLogin: ${c.login}\nParol: ${c.password}`;
  return (
    <div className="rounded-2xl border-2 border-ok bg-ok-soft p-4">
      <p className="font-semibold">{c.name} uchun kirish ma’lumotlari</p>
      <p className="mt-1 text-xs text-ink-2">Parol faqat hozir ko‘rsatiladi — nusxa olib, {c.student ? "o‘quvchiga" : "o‘qituvchiga"} bering. Yo‘qolsa, “Yangi parol” tugmasi bilan almashtiring.</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-lg">
        <dt className="text-sm text-muted">Login</dt>
        <dd className="select-all">{c.login}</dd>
        <dt className="text-sm text-muted">Parol</dt>
        <dd className="select-all">{c.password}</dd>
      </dl>
      <div className="mt-3 flex gap-2">
        <button
          className="btn btn-sm"
          onClick={() =>
            navigator.clipboard?.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? "Nusxa olindi ✓" : "Nusxa olish"}
        </button>
        <button className="btn-ghost btn-sm" onClick={onClose}>
          Yopish
        </button>
      </div>
    </div>
  );
}

export default function TeachersAdmin() {
  const [teachers, setTeachers] = useState<Teacher[] | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [creds, setCreds] = useState<{ name: string; login: string; password: string; student?: boolean } | null>(null);
  const [sf, setSf] = useState({ firstName: "", lastName: "", phone: "", parentPhone: "", groupIds: [] as string[] });
  const [busy, setBusy] = useState(false);
  const [tf, setTf] = useState({ firstName: "", lastName: "", subject: "", phone: "" });
  const [gf, setGf] = useState({ name: "", subject: "", teacherId: "" });
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, g] = await Promise.all([adminApi<{ teachers: Teacher[] }>("/api/admin/teachers"), adminApi<{ groups: Group[] }>("/api/admin/groups")]);
      setTeachers(t.teachers);
      setGroups(g.groups);
    } catch (e) {
      setErr(errorText(e));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>, done?: string) => {
    setBusy(true);
    setErr(null);
    setNote(null);
    try {
      await fn();
      if (done) setNote(done);
      await load();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const createTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await adminApi<{ login: string; password: string }>("/api/admin/teachers", { method: "POST", body: { action: "create", ...tf } });
      setCreds({ name: `${tf.firstName} ${tf.lastName}`, ...r });
      setTf({ firstName: "", lastName: "", subject: "", phone: "" });
    });
  };

  const createStudent = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await adminApi<{ login: string; password: string; name: string }>("/api/admin/students", { method: "POST", body: { action: "create", ...sf } });
      setCreds({ name: r.name, login: r.login, password: r.password, student: true });
      setSf({ firstName: "", lastName: "", phone: "", parentPhone: "", groupIds: sf.groupIds });
    });
  };

  const createGroup = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await adminApi<{ id: string }>("/api/admin/groups", { method: "POST", body: { action: "create", name: gf.name, subject: gf.subject, teacherId: gf.teacherId || null } });
      setGf({ name: "", subject: "", teacherId: "" });
      setOpen(r.id);
    }, "Guruh yaratildi. Endi unga o‘quvchilarni qo‘shing.");
  };

  if (!teachers && !err) return <PageLoader />;
  const tName = (id: string | null) => {
    const t = teachers?.find((x) => x.userId === id);
    return t ? `${t.firstName} ${t.lastName}` : "— biriktirilmagan —";
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">17 · Maktab</p>
        <h1 className="display mt-1 text-4xl">O‘qituvchilar va guruhlar</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          O‘qituvchiga ism-familiya bo‘yicha login va parol yarating, guruh oching va o‘quvchilarni biriktiring. O‘qituvchi “Best O‘qituvchi” ilovasi orqali haftalik test natijalari va qo‘shimcha darslarni yuklaydi. Natijalarni o‘quvchi va ota-ona,
          darslarni esa faqat o‘quvchi ko‘radi.
        </p>
      </div>
      {err && <Alert tone="error">{err}</Alert>}
      {note && <Alert tone="ok">{note}</Alert>}
      {creds && <Credentials c={creds} onClose={() => setCreds(null)} />}

      <section className="rounded-2xl border border-hair bg-card p-4">
        <h2 className="font-semibold">Yangi o‘qituvchi</h2>
        <form onSubmit={createTeacher} className="mt-3 grid gap-2 sm:grid-cols-5">
          <input className="field" required placeholder="Ism" value={tf.firstName} onChange={(e) => setTf({ ...tf, firstName: e.target.value })} maxLength={60} />
          <input className="field" required placeholder="Familiya" value={tf.lastName} onChange={(e) => setTf({ ...tf, lastName: e.target.value })} maxLength={60} />
          <input className="field" placeholder="Fan (ixtiyoriy)" value={tf.subject} onChange={(e) => setTf({ ...tf, subject: e.target.value })} maxLength={80} />
          <input className="field" placeholder="Telefon (ixtiyoriy)" value={tf.phone} onChange={(e) => setTf({ ...tf, phone: e.target.value })} maxLength={30} />
          <button className="btn" disabled={busy}>
            Login va parol yaratish
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-hair bg-card p-4">
        <h2 className="font-semibold">Yangi o‘quvchi — qisqa login va parol</h2>
        <p className="mt-1 text-xs text-ink-2">Ism-familiyani yozing va guruh(lar)ni belgilang. Login (masalan, dilnozaa482) va parol (masalan, kmr482) avtomatik yaratiladi; o‘quvchi “Best O‘quvchi” ilovasiga shu bilan kiradi. Loginlar hech qachon takrorlanmaydi, o‘qituvchi loginlari esa doim “t.” bilan boshlanadi.</p>
        <form onSubmit={createStudent} className="mt-3 space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <input className="field" required placeholder="Ism" value={sf.firstName} onChange={(e) => setSf({ ...sf, firstName: e.target.value })} maxLength={60} />
            <input className="field" required placeholder="Familiya" value={sf.lastName} onChange={(e) => setSf({ ...sf, lastName: e.target.value })} maxLength={60} />
            <input className="field" type="tel" placeholder="O‘quvchi tel. (ixtiyoriy)" value={sf.phone} onChange={(e) => setSf({ ...sf, phone: e.target.value })} maxLength={30} />
            <input className="field" type="tel" placeholder="Ota-ona tel. (SMS uchun)" value={sf.parentPhone} onChange={(e) => setSf({ ...sf, parentPhone: e.target.value })} maxLength={30} />
            <button className="btn" disabled={busy}>
              O‘quvchi yaratish
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {groups.map((g) => {
              const on = sf.groupIds.includes(g.id);
              return (
                <button
                  type="button"
                  key={g.id}
                  className={cx("rounded-full border px-3 py-1 text-xs", on ? "border-accent bg-accent text-white" : "border-hair")}
                  onClick={() => setSf({ ...sf, groupIds: on ? sf.groupIds.filter((x) => x !== g.id) : [...sf.groupIds, g.id].slice(0, 10) })}
                >
                  {on ? "✓ " : ""}
                  {g.name}
                </button>
              );
            })}
            {!groups.length && <span className="text-xs text-muted">Avval guruh yarating.</span>}
          </div>
        </form>
      </section>

      <section>
        <h2 className="font-semibold">O‘qituvchilar ({teachers?.length ?? 0})</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-hair">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-paper-2 text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2">O‘qituvchi</th>
                <th className="px-2">Login</th>
                <th className="px-2">Fan</th>
                <th className="px-2">Guruhlar</th>
                <th className="px-2">Holat</th>
                <th className="px-2" />
              </tr>
            </thead>
            <tbody>
              {teachers?.map((t) => (
                <tr key={t.userId} className={cx("border-t border-hair", !t.active && "opacity-60")}>
                  <td className="px-3 py-2">
                    <b>
                      {t.firstName} {t.lastName}
                    </b>
                    {t.phone && <span className="block text-xs text-muted">{t.phone}</span>}
                  </td>
                  <td className="px-2 font-mono">{t.login}</td>
                  <td className="px-2">{t.subject ?? "—"}</td>
                  <td className="px-2">{t.groups}</td>
                  <td className="px-2">{t.active ? <span className="chip chip-ok">faol</span> : <span className="chip">o‘chirilgan</span>}</td>
                  <td className="space-x-1 whitespace-nowrap px-2 text-right">
                    <button
                      className="btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const r = await adminApi<{ login: string; password: string }>("/api/admin/teachers", { method: "POST", body: { action: "reset", userId: t.userId } });
                          setCreds({ name: `${t.firstName} ${t.lastName}`, ...r });
                        })
                      }
                    >
                      Yangi parol
                    </button>
                    <button
                      className="btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => run(() => adminApi("/api/admin/teachers", { method: "POST", body: { action: "toggle", userId: t.userId, active: !t.active } }), t.active ? "O‘qituvchi o‘chirildi (kira olmaydi)." : "O‘qituvchi qayta yoqildi.")}
                    >
                      {t.active ? "O‘chirish" : "Yoqish"}
                    </button>
                  </td>
                </tr>
              ))}
              {teachers?.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-muted">
                    Hali o‘qituvchi yo‘q.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-hair bg-card p-4">
        <h2 className="font-semibold">Yangi guruh</h2>
        <form onSubmit={createGroup} className="mt-3 grid gap-2 sm:grid-cols-4">
          <input className="field" required minLength={2} placeholder="Guruh nomi (masalan: 11-A kimyo)" value={gf.name} onChange={(e) => setGf({ ...gf, name: e.target.value })} maxLength={80} />
          <input className="field" placeholder="Fan" value={gf.subject} onChange={(e) => setGf({ ...gf, subject: e.target.value })} maxLength={80} />
          <select className="field" value={gf.teacherId} onChange={(e) => setGf({ ...gf, teacherId: e.target.value })} aria-label="O‘qituvchi">
            <option value="">O‘qituvchi tanlang</option>
            {teachers
              ?.filter((t) => t.active)
              .map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.firstName} {t.lastName}
                </option>
              ))}
          </select>
          <button className="btn" disabled={busy}>
            Guruh ochish
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Guruhlar ({groups.length})</h2>
        {[...new Set(groups.map((g) => g.teacherId))]
          .sort((a, b) => tName(a).localeCompare(tName(b)))
          .map((tid) => (
            <div key={tid ?? "none"} className="space-y-2">
              <h3 className="mt-4 text-sm font-semibold text-muted">
                {tName(tid)} · {groups.filter((g) => g.teacherId === tid).length} guruh, {groups.filter((g) => g.teacherId === tid).reduce((n, g) => n + g.students.length, 0)} o‘quvchi
              </h3>
              {groups
                .filter((g) => g.teacherId === tid)
                .map((g) => (
                  <GroupCard key={g.id} g={g} teachers={teachers ?? []} teacherName={tName(g.teacherId)} open={open === g.id} onToggle={() => setOpen(open === g.id ? null : g.id)} run={run} busy={busy} onCreds={setCreds} />
                ))}
            </div>
          ))}
        {groups.length === 0 && <p className="text-sm text-muted">Hali guruh yo‘q.</p>}
      </section>
    </div>
  );
}

function GroupCard({
  g,
  teachers,
  teacherName,
  open,
  onToggle,
  run,
  busy,
  onCreds,
}: {
  g: Group;
  teachers: Teacher[];
  teacherName: string;
  open: boolean;
  onToggle: () => void;
  run: (fn: () => Promise<void>, done?: string) => Promise<void>;
  busy: boolean;
  onCreds: (c: { name: string; login: string; password: string; student?: boolean }) => void;
}) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  useEffect(() => {
    if (!open || q.trim().length < 2) return;
    const t = setTimeout(() => {
      adminApi<{ found: Found[] }>(`/api/admin/groups?q=${encodeURIComponent(q.trim())}`)
        .then((r) => setFound(r.found))
        .catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q, open]);
  const inGroup = new Set(g.students.map((s) => s.userId));
  const shown = q.trim().length >= 2 ? found : [];

  return (
    <div className="rounded-2xl border border-hair bg-card">
      <button className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left" onClick={onToggle} aria-expanded={open}>
        <span>
          <b>{g.name}</b>
          <span className="ml-2 text-sm text-muted">
            {g.subject ?? "fan ko‘rsatilmagan"} · {teacherName}
          </span>
        </span>
        <span className="flex gap-1">
          {g.createdByTeacher && <span className="chip chip-info">o‘qituvchi yaratgan</span>}
          <span className="chip">{g.students.length} o‘quvchi</span>
        </span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-hair p-4">
          <label className="flex flex-wrap items-center gap-2 text-sm">
            O‘qituvchi:
            <select
              className="field !w-auto"
              value={g.teacherId ?? ""}
              disabled={busy}
              onChange={(e) => run(() => adminApi("/api/admin/groups", { method: "POST", body: { action: "update", id: g.id, name: g.name, subject: g.subject, note: g.note, teacherId: e.target.value || null } }), "O‘qituvchi o‘zgartirildi.")}
            >
              <option value="">— biriktirilmagan —</option>
              {teachers.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.firstName} {t.lastName}
                </option>
              ))}
            </select>
          </label>

          <div>
            <p className="text-sm font-semibold">O‘quvchi qo‘shish</p>
            <input className="field mt-2 max-w-md" placeholder="Ism, email yoki ID (MM-26-…)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="O‘quvchini qidirish" />
            {shown.length > 0 && (
              <ul className="mt-2 max-h-64 divide-y divide-hair overflow-y-auto rounded-xl border border-hair">
                {shown.map((s) => (
                  <li key={s.userId} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>
                      {s.name} <span className="text-xs text-muted">{s.candidateId}</span>
                    </span>
                    {inGroup.has(s.userId) ? (
                      <span className="text-xs text-muted">guruhda</span>
                    ) : (
                      <button className="btn btn-sm" disabled={busy} onClick={() => run(() => adminApi("/api/admin/groups", { method: "POST", body: { action: "add", id: g.id, userIds: [s.userId] } }), `${s.name} guruhga qo‘shildi.`)}>
                        Qo‘shish
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold">Guruh a’zolari</p>
            <ul className="mt-2 divide-y divide-hair rounded-xl border border-hair">
              {g.students.map((s) => (
                <li key={s.userId} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    {s.name} <span className="text-xs text-muted">{s.candidateId}</span>
                  </span>
                  <span className="flex gap-1">
                    <button
                      className="btn-ghost btn-sm"
                      disabled={busy}
                      title="Generatsiya qilingan login uchun yangi parol"
                      onClick={() =>
                        run(async () => {
                          const r = await adminApi<{ login: string; password: string }>("/api/admin/students", { method: "POST", body: { action: "reset", studentId: s.userId } });
                          onCreds({ name: s.name, ...r, student: true });
                        })
                      }
                    >
                      Yangi parol
                    </button>
                    <button className="btn-ghost btn-sm" disabled={busy} onClick={() => run(() => adminApi("/api/admin/groups", { method: "POST", body: { action: "remove", id: g.id, userId: s.userId } }), `${s.name} guruhdan chiqarildi.`)}>
                      Chiqarish
                    </button>
                  </span>
                </li>
              ))}
              {g.students.length === 0 && <li className="px-3 py-3 text-sm text-muted">Hali o‘quvchi yo‘q.</li>}
            </ul>
          </div>

          <button
            className="btn-danger btn-sm"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`“${g.name}” guruhini o‘chirasizmi? Guruhning haftalik natijalari va darslari ham o‘chadi.`))
                void run(() => adminApi("/api/admin/groups", { method: "POST", body: { action: "delete", id: g.id } }), "Guruh o‘chirildi.");
            }}
          >
            Guruhni o‘chirish
          </button>
        </div>
      )}
    </div>
  );
}
