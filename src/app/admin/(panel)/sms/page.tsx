"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";
import { adminApi } from "@/lib/admin-api";
import { errorText } from "@/lib/api";
import { cx } from "@/lib/format-utils";
import { SMS_KEYS, SMS_VARS, type SmsKey, renderSms, smsParts } from "@/lib/sms";

interface Device {
  id: string;
  name: string;
  active: boolean;
  online: boolean;
  lastSeenAt: string | null;
  sentTotal: number;
}
interface Msg {
  id: string;
  phone: string;
  body: string;
  kind: string;
  status: string;
  error: string | null;
  by: string;
  createdAt: string;
}
interface Data {
  centre: string;
  templates: Record<SmsKey, string>;
  devices: Device[];
  outbox: Msg[];
  today: Record<string, number>;
}

const TITLES: Record<SmsKey, string> = { absent: "Darsga kelmadi", mastery: "Mavzu o‘zlashtirish", test: "Test natijasi", custom: "Erkin xabar", progress: "O‘zlashtirish va o‘rin" };
const SAMPLE: Record<string, string> = { ism: "Mohinur", familiya: "Karimova", guruh: "9-B kimyo", sana: "11.12.2026", ustoz: "Dilnoza Karimova", ustoz_tel: "+998901234567", mavzu: "Alkenlar", foiz: "86", izoh: "Barakalla!", ball: "26", jami: "30", matn: "Ertaga dars 15:00 da." };
const STATUS: Record<string, string> = { queued: "navbatda", sending: "yuborilmoqda", sent: "yuborildi", failed: "xato" };
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");

export default function SmsCentre() {
  const [d, setD] = useState<Data | null>(null);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [test, setTest] = useState({ phone: "", text: "Sinov SMS — Best" });
  const load = useCallback(async () => {
    try {
      const r = await adminApi<Data>("/api/admin/sms");
      setD(r);
      setEdit(r.templates);
    } catch (e) {
      setErr(errorText(e));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
    const t = setInterval(() => void load(), 15_000);
    return () => clearInterval(t);
  }, [load]);
  const act = async (body: Record<string, unknown>, done: string) => {
    setErr(null);
    setNote(null);
    try {
      await adminApi("/api/admin/sms", { method: "POST", body });
      setNote(done);
      await load();
    } catch (e) {
      setErr(errorText(e));
    }
  };
  if (!d && !err) return <PageLoader />;
  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">19 · CEO</p>
        <h1 className="display mt-1 text-4xl">SMS markazi</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          SMS markazning o‘z telefonidan (SIM-kartadan) yuboriladi. Doim internetga ulangan Android telefonga <b>“BA SMS”</b> ilovasini o‘rnating va admin kodi bilan kiring — u har 10 soniyada navbatdagi xabarlarni olib yuboradi. Smartfoni yo‘q ota-onalar ham oddiy SMS oladi.
        </p>
      </div>
      {err && <Alert tone="error">{err}</Alert>}
      {note && <Alert tone="ok">{note}</Alert>}
      {d && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            {(["queued", "sending", "sent", "failed"] as const).map((k) => (
              <div key={k} className="rounded-2xl border border-hair bg-card p-4">
                <p className="text-xs text-muted">24 soat · {STATUS[k]}</p>
                <p className={cx("mt-1 text-3xl font-semibold", k === "failed" && (d.today[k] ?? 0) > 0 && "text-accent")}>{d.today[k] ?? 0}</p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-hair bg-card p-4">
            <h2 className="font-semibold">SMS telefonlar</h2>
            {d.devices.length === 0 && <p className="mt-2 text-sm text-muted">Hali telefon ulanmagan. “BA SMS” ilovasini o‘rnatib, admin kodi bilan kiring.</p>}
            <a className="btn-ghost btn-sm mt-2 inline-flex" href="/ilovalar/best-academy-sms.apk" download>
              📨 “BA SMS” ilovasini yuklab olish
            </a>
            <ul className="mt-2 divide-y divide-hair">
              {d.devices.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    <span className={cx("mr-2 inline-block size-2.5 rounded-full", x.online ? "bg-ok" : "bg-muted")} />
                    <b>{x.name}</b> · {x.online ? "onlayn" : `oxirgi: ${fmt(x.lastSeenAt)}`} · jami {x.sentTotal} ta SMS
                  </span>
                  <span className="flex gap-1">
                    <button className="btn-ghost btn-sm" onClick={() => act({ action: "device", id: x.id, active: !x.active }, x.active ? "Telefon to‘xtatildi." : "Telefon yoqildi.")}>
                      {x.active ? "To‘xtatish" : "Yoqish"}
                    </button>
                    <button className="btn-ghost btn-sm" onClick={() => confirm("Telefon ulanishini o‘chirasizmi?") && act({ action: "deleteDevice", id: x.id }, "O‘chirildi.")}>
                      O‘chirish
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            <form
              className="mt-3 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void act({ action: "test", ...test }, "Sinov SMS navbatga qo‘yildi.");
              }}
            >
              <input className="field max-w-48" placeholder="+998 90 123 45 67" value={test.phone} onChange={(e) => setTest({ ...test, phone: e.target.value })} required />
              <input className="field flex-1" value={test.text} onChange={(e) => setTest({ ...test, text: e.target.value })} maxLength={300} required />
              <button className="btn btn-sm">Sinov SMS</button>
            </form>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">SMS shablonlari</h2>
            <p className="text-xs text-ink-2">
              Jingalak qavs ichidagi so‘zlar avtomatik to‘ldiriladi. O‘zbekcha tutuq belgisi avtomatik oddiy apostrofga almashtiriladi — shunda bitta SMS 160 belgigacha bo‘ladi (aks holda 70). Markaz nomi: <b>{d.centre}</b> (Vercel’da SMS_CENTRE_NAME bilan o‘zgartiriladi).
            </p>
            {SMS_KEYS.map((k) => {
              const preview = renderSms(edit[k] ?? "", { ...SAMPLE, markaz: d.centre });
              const p = smsParts(preview);
              return (
                <div key={k} className="rounded-2xl border border-hair bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b>{TITLES[k]}</b>
                    <span className="flex flex-wrap gap-1">
                      {SMS_VARS[k].map((v) => (
                        <button type="button" key={v} className="chip" onClick={() => setEdit({ ...edit, [k]: `${edit[k] ?? ""}{${v}}` })}>
                          {`{${v}}`}
                        </button>
                      ))}
                    </span>
                  </div>
                  <textarea className="field mt-2 min-h-20 w-full font-mono text-sm" maxLength={480} value={edit[k] ?? ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
                  <p className="mt-2 rounded-xl bg-paper-2 p-3 text-sm">{preview}</p>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted">
                    <span>
                      {p.chars} belgi · {p.parts} SMS {p.gsm ? "" : "· kirill/maxsus belgi bor (70 belgilik SMS)"}
                    </span>
                    <button className="btn btn-sm" disabled={edit[k] === d.templates[k]} onClick={() => act({ action: "template", key: k, body: edit[k] }, "Shablon saqlandi.")}>
                      Saqlash
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Oxirgi xabarlar</h2>
              {d.outbox.some((m) => m.status === "failed") && (
                <button className="btn-ghost btn-sm" onClick={() => act({ action: "retry" }, "Xato bo‘lganlar qayta navbatga qo‘yildi.")}>
                  Xatolarni qayta yuborish
                </button>
              )}
            </div>
            <div className="mt-2 overflow-x-auto rounded-2xl border border-hair">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-paper-2 text-left text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2">Vaqt</th>
                    <th className="px-2">Raqam</th>
                    <th className="px-2">Matn</th>
                    <th className="px-2">Holat</th>
                  </tr>
                </thead>
                <tbody>
                  {d.outbox.map((m) => (
                    <tr key={m.id} className="border-t border-hair align-top">
                      <td className="whitespace-nowrap px-3 py-2 text-xs">{fmt(m.createdAt)}</td>
                      <td className="whitespace-nowrap px-2 py-2 font-mono text-xs">{m.phone}</td>
                      <td className="px-2 py-2">{m.body}</td>
                      <td className="px-2 py-2">
                        <span className={cx("chip", m.status === "sent" && "chip-ok", m.status === "failed" && "chip-warn")}>{STATUS[m.status] ?? m.status}</span>
                        {m.error && <p className="mt-1 text-xs text-muted">{m.error}</p>}
                      </td>
                    </tr>
                  ))}
                  {d.outbox.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-muted">
                        Hali SMS yuborilmagan.
                      </td>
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
