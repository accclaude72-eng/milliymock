"use client";

import { useEffect, useState } from "react";

export interface TestOut {
  id: string;
  groupName: string;
  title: string;
  startsAt: string;
}
export interface InboxItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  createdAt: string;
}

const MOTIVATION = [
  "Har kuni 1% yaxshilansangiz, bir yilda 37 barobar kuchliroq bo‘lasiz.",
  "Bugungi 30 daqiqa — ertangi A+ sertifikat.",
  "Xato — bu mag‘lubiyat emas, o‘rganishning eng tez yo‘li.",
  "Kichik qadamlar ham oldinga olib boradi. Bugun bitta mavzuni tugating!",
  "Muvaffaqiyat — har kuni takrorlanadigan kichik harakatlar yig‘indisi.",
  "O‘zingizni kecha bilan solishtiring, boshqalar bilan emas.",
  "Qiyin savol — miyangiz o‘sayotganining belgisi.",
  "Bilim — hech kim tortib ololmaydigan boylik.",
  "Bugun boshlamagan ish ertaga ham boshlanmaydi. Hozir!",
  "Siz o‘ylagandan kuchliroqsiz. Davom eting!",
];

export function dailyMotivation(d = new Date()): string {
  const day = Math.floor(d.getTime() / 864e5);
  return MOTIVATION[day % MOTIVATION.length];
}

function left(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return { d, h, m, s: s % 60 };
}

/** Weekly test countdown(s) set by the teacher. */
export function TestCountdown({ tests }: { tests: TestOut[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!tests.length) return null;
  return (
    <div className="space-y-2">
      {tests.map((t) => {
        const ms = Date.parse(t.startsAt) - now;
        const x = left(ms);
        return (
          <div key={t.id} className="rounded-2xl bg-gradient-to-r from-[#2E1065] via-[#7C3AED] to-[#F472B6] p-4 text-white shadow-lg">
            <p className="text-xs font-semibold uppercase tracking-widest opacity-80">⏰ Haftalik test · {t.groupName}</p>
            <p className="mt-1 text-lg font-bold">{t.title}</p>
            <p className="text-sm opacity-90">{new Date(t.startsAt).toLocaleString("uz-UZ", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
            {ms > 0 ? (
              <div className="mt-3 flex gap-2 font-mono">
                {([[x.d, "kun"], [x.h, "soat"], [x.m, "daq"], [x.s, "son"]] as const).map(([v, l]) => (
                  <span key={l} className="min-w-14 rounded-xl bg-white/20 px-2 py-1 text-center">
                    <b className="block text-2xl">{String(v).padStart(2, "0")}</b>
                    <span className="text-[10px] uppercase">{l}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-white/20 px-3 py-2 font-bold">🚀 Haftalik test boshlandi! Omad!</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function MotivationCard() {
  return (
    <div className="rounded-2xl border border-hair bg-card p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">✨ Kun motivatsiyasi</p>
      <p className="mt-1 font-medium">{dailyMotivation()}</p>
    </div>
  );
}

/** AI progress notes and other notifications. */
export function InboxList({ items }: { items: InboxItem[] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-2">
      <h2 className="font-semibold">🔔 Bildirishnomalar</h2>
      {items.slice(0, 5).map((n) => (
        <details key={n.id} className="rounded-2xl border border-hair bg-card p-3">
          <summary className="cursor-pointer font-medium">
            {n.title} <span className="text-xs text-muted">· {new Date(n.createdAt).toLocaleDateString("uz-UZ")}</span>
          </summary>
          <p className="mt-2 whitespace-pre-line text-sm text-ink-2">{n.body}</p>
        </details>
      ))}
    </div>
  );
}
