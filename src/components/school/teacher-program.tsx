"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, PageLoader } from "@/components/ui";

/*
 * The teacher's workspace on the website IS the USTOZ program: after sign-in this page replaces itself
 * with the program (same structure, sections and look as the app — no site header, no frame), at the
 * same address (/oqituvchi#bugun). The program holds book answer keys, so it is fetched with a
 * short-lived signed link after sign-in and kept only in this browser's cache.
 */

type Call = <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;

const KEY = "mm-teacher-session";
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
    await c.put(key, new Response(text, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
    return text;
  } catch {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("Kabinetni yuklab bo‘lmadi. Internetni tekshiring.");
    return r.text();
  }
}

/** Adds «Chiqish» to the program's own header. */
const LOGOUT = `<script>addEventListener('DOMContentLoaded',function(){document.title='Ustoz kabineti · BEST';var h=document.querySelector('header');if(!h||!window.__KAB_LOGOUT)return;var b=document.createElement('button');b.type='button';b.textContent='Chiqish';b.style.cssText='min-height:40px;padding:0 14px;border-radius:12px;background:rgba(255,255,255,.16);color:inherit;border:1px solid rgba(255,255,255,.35);font-weight:600';b.onclick=function(){if(confirm('Hisobdan chiqasizmi?'))window.__KAB_LOGOUT();};h.appendChild(b);});</script>`;

interface Host extends Window {
  BestAndroid?: unknown;
  __KAB_LOGOUT?: () => void;
  toast?: (m: string) => void;
}

export function TeacherProgram({ call, keepFresh, onLogout }: { call: Call; keepFresh: () => Promise<unknown>; onLogout: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  // Replace the page once: a token refresh later re-renders React, but must not reload the program.
  const done = useRef(false);
  const fns = useRef({ call, keepFresh, onLogout });
  useEffect(() => {
    fns.current = { call, keepFresh, onLogout };
  }, [call, keepFresh, onLogout]);
  useEffect(() => {
    if (done.current) return;
    const { call, keepFresh, onLogout } = fns.current;
    let dead = false;
    (async () => {
      try {
        const m = await call<{ url: string; version: string; owner: string; name?: string }>("/api/school/teacher/kabinet");
        const html = await program(m.url, m.version);
        if (dead) return;
        const w = window as Host;
        // What the program asks its host for (same bridge as the Android app).
        w.BestAndroid = {
          base: () => window.location.origin,
          user: () => m.owner,
          name: () => m.name ?? "",
          token: () => {
            try {
              return (JSON.parse(localStorage.getItem(KEY) ?? "null") as { access_token?: string } | null)?.access_token ?? "";
            } catch {
              return "";
            }
          },
          toast: (s: string) => (typeof w.toast === "function" ? w.toast(s) : window.alert(s)),
        };
        w.__KAB_LOGOUT = () => {
          fns.current.onLogout();
          window.location.replace("/oqituvchi");
        };
        // Keep the session fresh while the program is open (it reads the token on every request).
        window.setInterval(() => void fns.current.keepFresh().catch(() => undefined), 4 * 60_000);
        done.current = true;
        document.open();
        document.write(html.replace("<head>", `<head>${LOGOUT}`));
        document.close();
      } catch (e) {
        if (!dead) setErr((e as Error).message || "Kabinetni ochib bo‘lmadi.");
      }
    })();
    return () => {
      dead = true;
    };
  }, [nonce]);

  if (err)
    return (
      <div className="mx-auto max-w-md space-y-3 px-4 py-12">
        <Alert tone="error">{err}</Alert>
        <div className="flex gap-2">
          <button className="btn btn-sm" onClick={() => { setErr(null); setNonce((n) => n + 1); }}>
            Qayta urinish
          </button>
          <button className="btn-ghost btn-sm" onClick={() => fns.current.onLogout()}>
            Chiqish
          </button>
        </div>
      </div>
    );
  return <PageLoader />;
}
