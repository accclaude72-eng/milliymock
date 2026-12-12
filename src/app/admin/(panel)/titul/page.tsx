"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { TitulTab } from "@/components/school/titul-tab";
import { adminApi } from "@/lib/admin-api";
import { errorText } from "@/lib/api";
import { cx } from "@/lib/format-utils";

/**
 * Admin (CEO) control of answer-sheet tests in every group: build tests, keys, print, scan and review
 * sheets, solutions, Rasch, release and progress reports — the same tools teachers have, logged as "admin".
 */
interface G {
  id: string;
  name: string;
  subject: string | null;
  teacher: string | null;
  tests: number;
  released: number;
  review: number;
}

export default function AdminTitulPage() {
  const [groups, setGroups] = useState<G[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [gid, setGid] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    adminApi<{ groups: G[] }>("/api/admin/titul").then(
      (r) => setGroups(r.groups),
      (e) => setErr(errorText(e)),
    );
  }, []);
  const call = useCallback(<T,>(path: string, opts?: { method?: string; body?: unknown }) => adminApi<T>(path, { method: (opts?.method as "GET" | "POST" | undefined) ?? "GET", body: opts?.body }), []);
  if (err) return <Alert tone="error">{err}</Alert>;
  if (!groups) return <PageLoader />;
  const g = groups.find((x) => x.id === gid) ?? null;
  const shown = groups.filter((x) => `${x.name} ${x.teacher ?? ""} ${x.subject ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Admin · to‘liq boshqaruv</p>
        <h1 className="display text-3xl">Titul testlar</h1>
        <p className="mt-1 text-sm text-muted">Har qaysi guruhda test yaratish, kalit, titul chop etish, skaner, tekshiruv, yechimlar, Rasch va natijalarni e’lon qilish. Amallar jurnalga «admin» nomidan yoziladi.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="field max-w-72" placeholder="Guruh yoki o‘qituvchi…" value={q} onChange={(e) => setQ(e.target.value)} />
        {g && (
          <button className="btn-ghost btn-sm" onClick={() => setGid(null)}>
            ← Barcha guruhlar
          </button>
        )}
      </div>
      {!g ? (
        !shown.length ? (
          <p className="text-sm text-muted">Guruh topilmadi.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((x) => (
              <button key={x.id} onClick={() => setGid(x.id)} className={cx("rounded-2xl border border-hair bg-card p-4 text-left hover:shadow-md", !x.teacher && "opacity-60")}>
                <b>{x.name}</b>
                <p className="text-xs text-muted">
                  {x.subject ?? "—"} · {x.teacher ?? "o‘qituvchisiz"}
                </p>
                <p className="mt-2 text-sm">
                  Testlar: <b>{x.tests}</b> · e’lon qilingan {x.released}
                  {x.review ? <span className="text-amber-700"> · {x.review} varaq tekshiruvda</span> : null}
                </p>
              </button>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-2">
          <p className="text-sm">
            <b>{g.name}</b> · {g.teacher ?? "o‘qituvchisiz"}
          </p>
          <TitulTab key={g.id} g={g} call={call} groups={groups.filter((x) => x.teacher === g.teacher)} teacher={g.teacher ?? ""} api="/api/admin/titul" />
        </div>
      )}
    </div>
  );
}
