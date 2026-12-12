"use client";

import { useEffect, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { AdminTeacherPanel } from "@/components/school/teacher-panel";
import { adminApi } from "@/lib/admin-api";
import { errorText } from "@/lib/api";

/** Admin (CEO) full control: open any teacher's panel and work in every section as that teacher. */
interface T {
  userId: string;
  login: string;
  firstName: string;
  lastName: string;
  subject: string | null;
  active: boolean;
}

export default function AdminTeacherPanelsPage() {
  const [list, setList] = useState<T[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    adminApi<{ teachers: T[] }>("/api/admin/teachers").then(
      (r) => setList(r.teachers),
      (e) => setErr(errorText(e)),
    );
  }, []);
  if (err) return <Alert tone="error">{err}</Alert>;
  if (!list) return <PageLoader />;
  const cur = list.find((t) => t.userId === open);
  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Admin · to‘liq nazorat</p>
        <h1 className="display text-3xl">O‘qituvchi panellari</h1>
        <p className="mt-1 text-sm text-muted">Istalgan o‘qituvchining panelini oching: yo‘qlama, titul va AI testlar, mavzular, natijalar, darslar, tekshirish, o‘quvchilar, xabarlar, SMS, assistentlar — hammasi o‘sha o‘qituvchi nomidan. Amallar jurnalga yoziladi.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {list.map((t) => (
          <button key={t.userId} onClick={() => setOpen(t.userId)} className={`rounded-full border px-4 py-2 text-sm ${open === t.userId ? "border-ink bg-ink text-paper" : "border-hair bg-card"} ${t.active ? "" : "opacity-60"}`}>
            {t.lastName} {t.firstName}
            {t.subject ? ` · ${t.subject}` : ""}
          </button>
        ))}
        {!list.length && <p className="text-sm text-muted">Hali o‘qituvchi yo‘q.</p>}
      </div>
      {cur && (
        <div className="-mx-4 rounded-3xl border border-hair sm:mx-0">
          <AdminTeacherPanel teacherId={cur.userId} onExit={() => setOpen(null)} />
        </div>
      )}
    </div>
  );
}
