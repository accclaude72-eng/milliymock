"use client";

import { useEffect, useState } from "react";
import { cx } from "@/lib/format-utils";

/*
 * Light / dark switch. The choice is kept on this device (localStorage "mm-mode"); until the visitor
 * picks one, the site follows the phone or computer setting. The boot script in the root layout sets
 * data-mode before the first paint, so there is no white flash.
 */

type Mode = "light" | "dark";
const KEY = "mm-mode";

function current(): Mode {
  return document.documentElement.getAttribute("data-mode") === "dark" ? "dark" : "light";
}

export function setMode(m: Mode) {
  const d = document.documentElement;
  d.classList.add("mode-anim");
  d.setAttribute("data-mode", m);
  try {
    localStorage.setItem(KEY, m);
  } catch {}
  window.setTimeout(() => d.classList.remove("mode-anim"), 450);
  window.dispatchEvent(new CustomEvent("mm-mode", { detail: m }));
}

export function ModeToggle({ className }: { className?: string }) {
  const [mode, setM] = useState<Mode>("light");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the mode the boot script set
    setM(current());
    // Follow the device setting while the visitor has not picked one.
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSys = () => {
      let chosen: string | null = null;
      try {
        chosen = localStorage.getItem(KEY);
      } catch {}
      if (chosen === "light" || chosen === "dark") return;
      const m: Mode = mq.matches ? "dark" : "light";
      document.documentElement.setAttribute("data-mode", m);
      setM(m);
    };
    const onSet = (e: Event) => setM((e as CustomEvent<Mode>).detail);
    mq.addEventListener("change", onSys);
    window.addEventListener("mm-mode", onSet);
    return () => {
      mq.removeEventListener("change", onSys);
      window.removeEventListener("mm-mode", onSet);
    };
  }, []);
  const dark = mode === "dark";
  return (
    <button
      type="button"
      className={cx("btn btn-ghost btn-sm !px-2.5", className)}
      aria-label={dark ? "Kunduzgi rejim" : "Tungi rejim"}
      title={dark ? "Kunduzgi rejim" : "Tungi rejim"}
      onClick={() => setMode(dark ? "light" : "dark")}
    >
      <span aria-hidden className={cx("inline-block text-base leading-none transition-transform duration-500 motion-reduce:transition-none", dark ? "rotate-[360deg]" : "rotate-0")}>
        {dark ? "☀︎" : "☾"}
      </span>
    </button>
  );
}
