"use client";

import { useState } from "react";
import { api, errorText } from "@/lib/api";

/** Secret-code field: a correct code opens chemistry, biology and physics labs for this student. */
export function LabCodeForm({ onUnlocked, compact = false }: { onUnlocked?: () => void; compact?: boolean }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/me/lab-unlock", { method: "POST", body: { code } });
      setMsg({ tone: "ok", text: "Laboratoriyalar ochildi! Kimyo, biologiya va fizika endi siz uchun ochiq." });
      setCode("");
      onUnlocked?.();
    } catch (err) {
      setMsg({ tone: "err", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={compact ? "mt-4" : "mx-auto mt-8 max-w-md rounded-2xl border border-hair bg-paper-2 p-5 text-left"}>
      <label htmlFor="lab-code" className="block text-sm font-semibold">
        Maxfiy kodingiz bormi?
      </label>
      <p className="mt-1 text-xs text-muted">Kodni o‘qituvchingiz yoki administrator beradi. To‘g‘ri kod barcha laboratoriyalarni ochadi.</p>
      <div className="mt-3 flex gap-2">
        <input
          id="lab-code"
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Kodni kiriting"
          className="field min-w-0 flex-1"
          maxLength={100}
        />
        <button type="submit" className="btn shrink-0" disabled={busy || !code.trim()}>
          {busy ? "Tekshirilmoqda…" : "Ochish"}
        </button>
      </div>
      {msg && (
        <p role="status" className={`mt-3 text-sm ${msg.tone === "ok" ? "text-ok" : "text-accent"}`}>
          {msg.text}
        </p>
      )}
    </form>
  );
}
