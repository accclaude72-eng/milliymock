"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { adminApi } from "@/lib/admin-api";
import { errorText } from "@/lib/api";
import { cx } from "@/lib/format-utils";

type Lab = "chemistry" | "biology" | "physics";
const LABS: [Lab, string][] = [
  ["chemistry", "⚗️ Kimyo"],
  ["biology", "🧬 Biologiya"],
  ["physics", "🧲 Fizika"],
];

interface Student {
  userId: string;
  name: string;
  candidateId: string;
  email: string;
  institution: string | null;
  status: string;
  chemistry: boolean;
  biology: boolean;
  physics: boolean;
  expiresAt: string | null;
  note: string | null;
  updatedAt: string | null;
}

export default function LabAccessAdmin() {
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ open: Record<Lab, boolean>; students: Student[]; granted: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [onlyGranted, setOnlyGranted] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback((query: string) => {
    adminApi<{ open: Record<Lab, boolean>; students: Student[]; granted: number }>(`/api/admin/lab-access?q=${encodeURIComponent(query)}`)
      .then(setData)
      .catch((e) => setErr(errorText(e)));
  }, []);
  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  const save = async (s: Student, patch: Partial<Student>) => {
    const next = { ...s, ...patch };
    setBusy(s.userId);
    setErr(null);
    setNote(null);
    try {
      await adminApi("/api/admin/lab-access", {
        method: "POST",
        body: { action: "grant", userId: s.userId, chemistry: next.chemistry, biology: next.biology, physics: next.physics, expiresAt: next.expiresAt, note: next.note },
      });
      setData((d) => (d ? { ...d, students: d.students.map((x) => (x.userId === s.userId ? next : x)) } : d));
      setNote(`${s.name}: ruxsatlar saqlandi.`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const setOpen = async (lab: Lab, v: boolean) => {
    if (!data) return;
    const open = { ...data.open, [lab]: v };
    try {
      await adminApi("/api/admin/lab-access", { method: "POST", body: { action: "open", ...open } });
      setData({ ...data, open });
      setNote(v ? "Laboratoriya barcha talabalar uchun ochildi." : "Laboratoriya endi faqat ruxsat berilgan talabalar uchun.");
    } catch (e) {
      setErr(errorText(e));
    }
  };

  if (!data && !err) return <PageLoader />;
  const list = (data?.students ?? []).filter((s) => !onlyGranted || s.chemistry || s.biology || s.physics);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">16 · Virtual laboratoriya</p>
        <h1 className="display mt-1 text-4xl">Laboratoriyaga ruxsat</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">Talabalar kimyo, biologiya va fizika laboratoriyalariga faqat siz ruxsat berganda kira oladi. Laboratoriyani vaqtincha hammaga ochish ham mumkin. Har bir o‘zgarish audit jurnaliga yoziladi.</p>
      </div>
      {err && <Alert tone="error">{err}</Alert>}
      {note && <Alert tone="ok">{note}</Alert>}

      {data && (
        <section className="rounded-2xl border border-hair bg-card p-4">
          <h2 className="font-semibold">Hammaga ochish</h2>
          <p className="text-xs text-muted">Yoqilsa, bu laboratoriyaga barcha faol talabalar kira oladi (shaxsiy ruxsatdan qat’i nazar).</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {LABS.map(([id, label]) => (
              <label key={id} className={cx("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", data.open[id] ? "border-ok bg-ok-soft" : "border-hair")}>
                <input type="checkbox" checked={data.open[id]} onChange={(e) => setOpen(id, e.target.checked)} />
                {label}: {data.open[id] ? "hammaga ochiq" : "faqat ruxsat berilganlar"}
              </label>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="flex flex-wrap items-center gap-3">
          <input className="field max-w-sm" placeholder="Ism, email, ID yoki muassasa bo‘yicha qidirish" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Talabani qidirish" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={onlyGranted} onChange={(e) => setOnlyGranted(e.target.checked)} /> Faqat ruxsati borlar
          </label>
          <span className="text-xs text-muted">Shaxsiy ruxsati bor talabalar: {data?.granted ?? 0}</span>
        </div>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-hair">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-paper-2 text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2">Talaba</th>
                {LABS.map(([id, l]) => (
                  <th key={id} className="px-2">
                    {l}
                  </th>
                ))}
                <th className="px-2">Muddat (gacha)</th>
                <th className="px-2">Izoh</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.userId} className={cx("border-t border-hair", busy === s.userId && "opacity-60")}>
                  <td className="px-3 py-2">
                    <b>{s.name}</b>
                    <span className="block text-xs text-muted">
                      {s.candidateId} · {s.email}
                      {s.status !== "active" && " · bloklangan"}
                    </span>
                  </td>
                  {LABS.map(([id]) => (
                    <td key={id} className="px-2">
                      <input type="checkbox" checked={s[id]} disabled={busy === s.userId} onChange={(e) => save(s, { [id]: e.target.checked })} aria-label={`${s.name}: ${id}`} />
                    </td>
                  ))}
                  <td className="px-2">
                    <input
                      type="date"
                      className="field !w-36 !py-1 text-xs"
                      value={s.expiresAt ? s.expiresAt.slice(0, 10) : ""}
                      disabled={!(s.chemistry || s.biology || s.physics)}
                      onChange={(e) => save(s, { expiresAt: e.target.value ? new Date(`${e.target.value}T23:59:59+05:00`).toISOString() : null })}
                      aria-label="Ruxsat muddati"
                    />
                  </td>
                  <td className="px-2">
                    <input
                      className="field !py-1 text-xs"
                      defaultValue={s.note ?? ""}
                      maxLength={300}
                      disabled={!(s.chemistry || s.biology || s.physics)}
                      onBlur={(e) => e.target.value !== (s.note ?? "") && save(s, { note: e.target.value || null })}
                      placeholder="masalan: 11-A sinf"
                      aria-label="Izoh"
                    />
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-muted">
                    Talaba topilmadi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Bir vaqtda ko‘pi bilan 300 ta talaba ko‘rsatiladi — aniq topish uchun qidiruvdan foydalaning. Barcha belgilar olib tashlansa, ruxsat yozuvi o‘chiriladi.</p>
      </section>
    </div>
  );
}
