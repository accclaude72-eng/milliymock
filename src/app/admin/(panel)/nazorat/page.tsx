"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { adminApi } from "@/lib/admin-api";
import { errorText } from "@/lib/api";
import { cx } from "@/lib/format-utils";

interface Assistant {
  userId: string;
  name: string;
  login: string;
  perms: string[];
  active: boolean;
  actions7d: number;
}
interface Teacher {
  userId: string;
  name: string;
  login: string;
  active: boolean;
  actions7d: number;
  assistants: Assistant[];
}
interface Log {
  at: string;
  who: string;
  actor: string;
  action: string;
  target: string;
  details: Record<string, unknown>;
}

const PERM: Record<string, string> = { attendance: "Yo‘qlama", tests: "AI test", students: "O‘quvchi qo‘shish", sms: "SMS" };
const ACTION: Record<string, string> = {
  "attendance.mark": "Yo‘qlama qildi",
  "student.create": "O‘quvchi yaratdi",
  "student.reset_password": "O‘quvchi parolini yangiladi",
  "student.contacts": "Telefon raqamlarini o‘zgartirdi",
  "assistant.create": "Assistent qo‘shdi",
  "assistant.update": "Assistent ruxsatlarini o‘zgartirdi",
  "assistant.reset_password": "Assistent parolini yangiladi",
  "aitest.create": "AI test yaratdi",
  "aitest.sheet": "Javob varaqasini yukladi",
  "topic.create": "Mavzu rejaladi",
  "topic.delete": "Mavzuni o‘chirdi",
  "sms.mastery": "O‘zlashtirish SMS yubordi",
  "sms.test": "Test natijasi SMS yubordi",
  "sms.custom": "Ota-onalarga SMS yubordi",
  "school.group_message": "Guruhga xabar yubordi",
  "school.group_message_delete": "Xabarni o‘chirdi",
  "group.create": "Guruh ochdi",
  "group.add_students": "Guruhga o‘quvchi qo‘shdi",
  "group.remove_student": "Guruhdan o‘quvchi chiqardi",
};
const fmt = (s: string) => new Date(s).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function CeoControl() {
  const [d, setD] = useState<{ teachers: Teacher[]; log: Log[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [who, setWho] = useState("");
  useEffect(() => {
    adminApi<{ teachers: Teacher[]; log: Log[] }>("/api/admin/staff").then(setD, (e) => setErr(errorText(e)));
  }, []);
  const log = useMemo(() => (d?.log ?? []).filter((l) => !who || l.actor === who), [d, who]);
  if (!d && !err) return <PageLoader />;
  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">18 · CEO</p>
        <h1 className="display mt-1 text-4xl">CEO nazorati</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          O‘qituvchilar (qo‘shimcha adminlar) o‘z panellarida guruh, o‘quvchi, yo‘qlama, AI test va SMS bilan ishlaydi va o‘zlariga assistent qo‘shadi. Bu yerda ularning har bir amalini ko‘rasiz. O‘qituvchini “O‘qituvchilar va guruhlar” bo‘limida o‘chirsangiz, uning assistentlari ham
          kira olmaydi.
        </p>
      </div>
      {err && <Alert tone="error">{err}</Alert>}
      {d && (
        <>
          <section className="grid gap-3 md:grid-cols-2">
            {d.teachers.map((t) => (
              <div key={t.userId} className={cx("rounded-2xl border border-hair bg-card p-4", !t.active && "opacity-60")}>
                <div className="flex items-center justify-between gap-2">
                  <button className="text-left" onClick={() => setWho(who === `teacher:${t.userId}` ? "" : `teacher:${t.userId}`)}>
                    <b>{t.name}</b> <span className="font-mono text-xs text-muted">{t.login}</span>
                  </button>
                  <span className="chip">{t.actions7d} amal / 7 kun</span>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {t.assistants.map((a) => (
                    <li key={a.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper-2 px-3 py-2">
                      <button className="text-left" onClick={() => setWho(who === `assistant:${a.userId}` ? "" : `assistant:${a.userId}`)}>
                        🧑‍💼 {a.name} <span className="font-mono text-xs text-muted">{a.login}</span> {!a.active && <span className="chip chip-warn">o‘chirilgan</span>}
                      </button>
                      <span className="text-xs text-muted">
                        {a.perms.map((p) => PERM[p] ?? p).join(", ") || "ruxsat yo‘q"} · {a.actions7d} amal
                      </span>
                    </li>
                  ))}
                  {t.assistants.length === 0 && <li className="text-xs text-muted">Assistent yo‘q.</li>}
                </ul>
              </div>
            ))}
          </section>
          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Amallar jurnali {who && "· filtr"}</h2>
              {who && (
                <button className="btn-ghost btn-sm" onClick={() => setWho("")}>
                  Hammasi
                </button>
              )}
            </div>
            <div className="mt-2 overflow-x-auto rounded-2xl border border-hair">
              <table className="w-full min-w-[640px] text-sm">
                <tbody>
                  {log.map((l, i) => (
                    <tr key={i} className="border-t border-hair">
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{fmt(l.at)}</td>
                      <td className="px-2 py-2">{l.who}</td>
                      <td className="px-2 py-2">{ACTION[l.action] ?? l.action}</td>
                      <td className="px-2 py-2 font-mono text-xs text-muted">{Object.entries(l.details ?? {}).slice(0, 3).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ")}</td>
                    </tr>
                  ))}
                  {log.length === 0 && (
                    <tr>
                      <td className="px-3 py-4 text-muted">Hali amal yo‘q.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
