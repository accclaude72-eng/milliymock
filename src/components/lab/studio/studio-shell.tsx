"use client";

/* Molecular Studio shell: Search (PubChem / RCSB PDB) and Builder share one page. */

import Link from "next/link";
import { useState } from "react";
import { cx } from "@/lib/format-utils";
import type { SMol } from "@/lib/lab/molstudio";
import MolecularStudio from "./molecular-studio";
import MoleculeSearch from "./molecule-search";
import "../lab.css";

type Tab = "search" | "build";

export default function StudioShell() {
  const [tab, setTab] = useState<Tab>("search");
  const [seed, setSeed] = useState<{ mol: SMol; name: string; key: number } | null>(null);

  return (
    <div className="lab-root text-ink">
      <div className="flex flex-wrap items-center gap-3 border-b border-hair bg-card px-3 py-2">
        <Link href="/lab" className="inline-flex min-h-10 min-w-10 items-center text-sm font-bold sm:min-w-0" aria-label="Laboratoriyalar ro‘yxati">
          <span className="sm:hidden" aria-hidden>←</span>
          <span className="hidden sm:inline">
            Best <span className="text-muted">·</span> <span className="text-accent">ATLAS LAB</span>
          </span>
        </Link>
        <span className="text-sm font-semibold">Molecular Studio</span>
        <nav className="flex overflow-hidden rounded-lg border border-hair text-sm" aria-label="Studio bo‘limlari">
          {(
            [
              ["search", "🔎 Qidiruv · PubChem / PDB"],
              ["build", "🛠 Konstruktor"],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button key={k} className={cx("px-3 py-1.5", tab === k ? "bg-ink text-paper" : "hover:bg-paper-2")} onClick={() => setTab(k)} aria-pressed={tab === k}>
              {l}
            </button>
          ))}
        </nav>
      </div>
      {/* search stays mounted so results survive switching tabs */}
      <div className={tab === "search" ? undefined : "hidden"}>
        <MoleculeSearch
          onOpenBuilder={(mol, name) => {
            setSeed({ mol, name, key: Date.now() });
            setTab("build");
          }}
        />
      </div>
      {tab === "build" && <MolecularStudio key={seed?.key ?? 0} seed={seed ?? undefined} embedded />}
    </div>
  );
}
