"use client";

/* Lazy wrapper: the 3D hero loads only in the browser; a static drawing shows until then. */

import dynamic from "next/dynamic";

function Fallback() {
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden>
      <g fill="none" stroke="currentColor" className="text-hair" strokeWidth="2">
        <path d="M120 110 l30 -17 l30 17 v34 l-30 17 l-30 -17 z M180 110 l28 -10 l18 24 l-18 24 l-28 -10" />
        <path d="M280 60 C300 100, 330 100, 340 140 S300 200, 300 240 M340 60 C320 100, 290 100, 280 140 S320 200, 340 240" />
      </g>
    </svg>
  );
}

const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false, loading: () => <Fallback /> });

export function HeroCanvas() {
  return (
    <div className="absolute inset-0">
      <HeroScene />
    </div>
  );
}
