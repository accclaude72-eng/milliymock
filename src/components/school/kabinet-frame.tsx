"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";

/*
 * "Ustoz kabineti" on the website: the same original USTOZ program the teacher app runs, with the same
 * order of sections and the same data (saved per teacher on our server, so phone and website match).
 * The program holds book answer keys, so it is fetched with a short-lived signed link after sign-in and
 * never shipped as a public file.
 */

type Call = <T>(
  path: string,
  opts?: { method?: string; body?: unknown },
) => Promise<T>;

interface Bridge {
  base: () => string;
  user: () => string;
  token: () => string;
  toast: (m: string) => void;
}

declare global {
  interface Window {
    __KAB_BRIDGE?: Bridge;
  }
}

const CACHE = "ustoz-kabinet";

/** One cached copy per server version, so the 8 MB program is downloaded once. */
async function program(url: string, version: string): Promise<string> {
  const key = `/__kabinet/${encodeURIComponent(version)}`;
  try {
    const c = await caches.open(CACHE);
    const hit = await c.match(key);
    if (hit) return hit.text();
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    const text = await r.text();
    for (const k of await c.keys()) await c.delete(k);
    await c.put(
      key,
      new Response(text, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );
    return text;
  } catch {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("Kabinetni yuklab bo‘lmadi.");
    return r.text();
  }
}

export function KabinetFrame({
  call,
  token,
  keepFresh,
}: {
  call: Call;
  token: () => string;
  keepFresh: () => Promise<unknown>;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Keep the access token fresh while the program is open (it reads it on every save).
  useEffect(() => {
    const t = setInterval(() => keepFresh().catch(() => {}), 4 * 60_000);
    return () => clearInterval(t);
  }, [keepFresh]);

  useEffect(() => {
    let url: string | null = null;
    let dead = false;
    (async () => {
      try {
        const m = await call<{ url: string; version: string; owner: string }>(
          "/api/school/teacher/kabinet",
        );
        const html = await program(m.url, m.version);
        window.__KAB_BRIDGE = {
          base: () => window.location.origin,
          user: () => m.owner,
          token: () => tokenRef.current(),
          toast: (s) => setNote(s),
        };
        const page = html.replace(
          "<head>",
          "<head><script>window.BestAndroid=parent.__KAB_BRIDGE;</script>",
        );
        url = URL.createObjectURL(
          new Blob([page], { type: "text/html;charset=utf-8" }),
        );
        if (!dead) setSrc(url);
      } catch (e) {
        if (!dead) setErr((e as Error).message || "Kabinetni ochib bo‘lmadi.");
      }
    })();
    return () => {
      dead = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [call, nonce]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  if (err)
    return (
      <div className="mt-6 space-y-3">
        <Alert tone="error">{err}</Alert>
        <button
          className="btn btn-sm"
          onClick={() => {
            setErr(null);
            setNonce((n) => n + 1);
          }}
        >
          Qayta urinish
        </button>
      </div>
    );
  if (!src) return <PageLoader />;
  return (
    <div className="relative mt-6">
      <iframe
        title="Ustoz kabineti"
        src={src}
        allow="camera; clipboard-write; fullscreen"
        className="h-[calc(100vh-170px)] min-h-[600px] w-full rounded-2xl border border-hair bg-white"
      />
      {note && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-xl bg-ink px-4 py-2 text-sm font-medium text-paper shadow-lg">
          {note}
        </div>
      )}
    </div>
  );
}
