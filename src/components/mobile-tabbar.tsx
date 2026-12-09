"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/format-utils";

const TABS = [
  { href: "/", label: "Asosiy", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z", match: (p: string) => p === "/" },
  { href: "/imtihonlar", label: "Testlar", icon: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2 5h6M9 12h6M9 16h4", match: (p: string) => p.startsWith("/imtihon") || p.startsWith("/fanlar") },
  { href: "/lab", label: "Lab", icon: "M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10", match: (p: string) => p.startsWith("/lab") },
  { href: "/kabinet/guruh", label: "Guruhim", icon: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M15.5 3.1a3.5 3.5 0 0 1 0 6.8", match: (p: string) => p.startsWith("/kabinet/guruh") || p.startsWith("/kabinet/a-plus") },
  { href: "/kabinet", label: "Kabinet", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0", match: (p: string) => p === "/kabinet" || (p.startsWith("/kabinet/") && !p.startsWith("/kabinet/guruh") && !p.startsWith("/kabinet/a-plus")) },
];

/** Thumb-reachable navigation on phones (hidden on wide screens and inside full-screen tools). */
export function MobileTabBar() {
  const path = usePathname() ?? "/";
  // Exams and 3D labs need the whole screen.
  if (/^\/(imtihon\/|lab\/.+)/.test(path)) return null;
  return (
    <>
      <div className="h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden" aria-hidden />
      <nav aria-label="Asosiy bo‘limlar" className="fixed inset-x-0 bottom-0 z-40 border-t border-hair bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="mx-auto grid h-16 max-w-lg grid-cols-5">
          {TABS.map((t) => {
            const on = t.match(path);
            return (
              <li key={t.href}>
                <Link href={t.href} prefetch={false} aria-current={on ? "page" : undefined} className={cx("flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium", on ? "text-accent" : "text-muted")}>
                  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={on ? 2.2 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={t.icon} />
                  </svg>
                  {t.label}
                  <span className={cx("h-0.5 w-5 rounded-full", on ? "bg-accent" : "bg-transparent")} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
