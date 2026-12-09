"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { RequireCandidate } from "@/components/guards";
import { Alert, PageLoader } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { LabCodeForm } from "./lab-code-form";

export type LabId = "chemistry" | "biology" | "physics";
const NAMES: Record<LabId, string> = { chemistry: "Kimyo", biology: "Biologiya", physics: "Fizika" };

/** Lets a student into a lab only when the admin granted access (or opened the lab for everyone). */
export function RequireLab({ lab, children }: { lab: LabId; children: React.ReactNode }) {
  return (
    <Suspense fallback={<PageLoader />}>
      <RequireCandidate>{() => <Gate lab={lab}>{children}</Gate>}</RequireCandidate>
    </Suspense>
  );
}

function Gate({ lab, children }: { lab: LabId; children: React.ReactNode }) {
  const [state, setState] = useState<{ allowed: boolean; expiresAt: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    api<{ labs: Record<LabId, boolean>; expiresAt: string | null }>("/api/me/lab-access")
      .then((d) => setState({ allowed: d.labs[lab], expiresAt: d.expiresAt }))
      .catch((e) => setErr(errorText(e)));
  }, [lab, nonce]);
  if (err)
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Alert tone="error" title="Ruxsatni tekshirib bo‘lmadi">
          {err}
        </Alert>
      </div>
    );
  if (!state) return <PageLoader label="Ruxsat tekshirilmoqda…" />;
  if (!state.allowed)
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl" aria-hidden>
          🔒
        </p>
        <h1 className="display mt-4 text-4xl">{NAMES[lab]} laboratoriyasi yopiq</h1>
        <p className="mt-3 text-ink-2">Bu laboratoriyaga kirish uchun administrator sizga ruxsat berishi kerak. O‘qituvchingiz yoki administrator bilan bog‘laning va o‘quvchi ID raqamingizni ayting.</p>
        <LabCodeForm onUnlocked={() => setNonce((n) => n + 1)} />
        <Link href="/lab" className="btn-ghost mt-6 inline-flex">
          Laboratoriyalar ro‘yxati
        </Link>
      </div>
    );
  return <>{children}</>;
}
