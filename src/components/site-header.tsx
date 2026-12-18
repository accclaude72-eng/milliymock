"use client";

import { ModeToggle } from "@/components/fx/mode-toggle";
import { SnowToggle } from "@/components/fx/snow";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "./auth-provider";
import { Logo } from "./ui";
import { cx } from "@/lib/format-utils";

type NavLink = { href: string; label: string; hint?: string };
type NavGroup = { label: string; items: NavLink[] };

/** Main navigation, grouped by product area. */
const GROUPS: NavGroup[] = [
  {
    label: "Imtihonlar",
    items: [
      { href: "/imtihonlar", label: "Mock imtihonlar", hint: "To‘liq variant, mavzu bo‘yicha, diagnostika" },
      { href: "/fanlar", label: "Fanlar va formatlar", hint: "Biologiya, kimyo, matematika, fizika, Multilevel" },
      { href: "/challenge", label: "Kunlik challenge", hint: "Streak va XP" },
      { href: "/battle", label: "Battle", hint: "Do‘st bilan bellashuv" },
      { href: "/reyting", label: "Reyting" },
    ],
  },
  {
    label: "Virtual fan",
    items: [
      { href: "/lab/kimyo", label: "Kimyo laboratoriyasi", hint: "Tenglama → 3D tajriba" },
      { href: "/lab/biologiya", label: "Biologiya laboratoriyasi", hint: "Hujayra, DNK, mikroskop, anatomiya" },
      { href: "/lab/fizika", label: "Fizika laboratoriyasi", hint: "Mexanika, elektr, optika, to‘lqinlar" },
      { href: "/lab/molekula", label: "Molecular Studio", hint: "PubChem / PDB qidiruvi va konstruktor" },
      { href: "/lab/titrlash", label: "Titrlash", hint: "pH egri chizig‘i va indikatorlar" },
      { href: "/lab", label: "Barcha laboratoriyalar" },
    ],
  },
  {
    label: "O‘quv",
    items: [
      { href: "/kartalar", label: "Kartochkalar", hint: "SM-2 takrorlash" },
      { href: "/videolar", label: "Video darslar" },
      { href: "/xonalar", label: "O‘quv xonalari" },
      { href: "/dostlar", label: "Do‘stlar" },
      { href: "/intro", label: "Platforma bilan tanishuv" },
    ],
  },
  {
    label: "Maktab",
    items: [
      { href: "/kabinet/guruh", label: "Guruhim", hint: "Haftalik natijalar va qo‘shimcha darslar" },
      { href: "/kabinet/a-plus", label: "A+ sertifikat yo‘li", hint: "95%+ natija sari bosqichlar" },
      { href: "/ota-ona", label: "Ota-onalar paneli", hint: "Farzand natijalarini kuzatish" },
      { href: "/oqituvchi", label: "O‘qituvchi paneli", hint: "Natija va darslarni yuklash" },
      { href: "/ilovalar", label: "Android ilovalar", hint: "O‘quvchi, ota-ona, o‘qituvchi" },
    ],
  },
];
const SINGLE: NavLink[] = [{ href: "/#savollar", label: "Savollar" }];

const isActive = (pathname: string | null, href: string) => !!pathname && (pathname === href || (href !== "/lab" && pathname.startsWith(href + "/")) || (href === "/lab" && pathname === "/lab"));

function DesktopNav({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Asosiy menyu" className="hidden flex-1 items-center gap-1 xl:flex">
      {GROUPS.map((g) => {
        const active = g.items.some((i) => isActive(pathname, i.href));
        return (
          <div key={g.label} className="group relative">
            <button
              type="button"
              aria-haspopup="true"
              className={cx(
                "flex items-center gap-1 whitespace-nowrap rounded-[2px] px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink",
                active && "bg-paper-2 text-ink",
              )}
            >
              {g.label}
              <span aria-hidden className="text-[10px] opacity-60 transition-transform group-hover:rotate-180 group-focus-within:rotate-180">
                ▾
              </span>
            </button>
            {/* opens on hover and on keyboard focus (focus-within), closes when focus leaves */}
            <div className="invisible absolute left-0 top-full z-50 pt-2 opacity-0 transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
              <ul className="sheet-hard min-w-[300px] p-2">
                {g.items.map((i) => (
                  <li key={i.href}>
                    <Link href={i.href} className={cx("block rounded-[3px] px-3 py-2 hover:bg-paper-2", isActive(pathname, i.href) && "bg-paper-2")}>
                      <span className="block text-sm font-semibold text-ink">{i.label}</span>
                      {i.hint && <span className="block text-xs text-muted">{i.hint}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
      {SINGLE.map((n) => (
        <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-[2px] px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink">
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

/** Reads the URL, so it must stream behind a Suspense boundary (Cache Components). */
function DesktopNavWithPath() {
  return <DesktopNav pathname={usePathname()} />;
}

export function SiteHeader() {
  const { user, profile, loading, signOut } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const authed = !!user;
  const doSignOut = async () => {
    await signOut();
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b-[1.5px] border-ink bg-paper/95 backdrop-blur-sm no-print">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="shrink-0 text-[1.05rem]" aria-label="Best — bosh sahifa">
          <Logo />
        </Link>
        <Suspense fallback={<DesktopNav pathname={null} />}>
          <DesktopNavWithPath />
        </Suspense>
        <div className="ml-auto hidden items-center gap-2 xl:flex">
          <SnowToggle />
          <ModeToggle />
          {loading ? (
            <span className="skeleton h-9 w-40" />
          ) : authed ? (
            <>
              <Link href="/kabinet" className="btn btn-sm">
                <span className="num text-xs text-muted">{profile?.candidateId ?? "Kabinet"}</span>
                <span>Kabinet</span>
              </Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={doSignOut}>
                Chiqish
              </button>
            </>
          ) : (
            <>
              <Link href="/kirish" className="btn btn-ghost btn-sm">
                Kirish
              </Link>
              <Link href="/royxatdan-otish" className="btn btn-primary btn-sm">
                Ro‘yxatdan o‘tish
              </Link>
            </>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1 xl:hidden">
          <SnowToggle />
          <ModeToggle />
        </div>
        <button
          type="button"
          className="btn btn-sm xl:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Yopish" : "Menyu"}
        </button>
      </div>
      {open && (
        <div
          id="mobile-nav"
          className="fixed inset-x-0 top-16 z-40 h-[calc(100dvh-4rem)] overflow-y-auto border-t-[1.5px] border-ink bg-paper animate-fade xl:hidden"
          onClick={(e) => {
            // Close the menu after any link/button inside it is activated.
            if ((e.target as HTMLElement).closest("a,button")) setOpen(false);
          }}
        >
          <nav aria-label="Mobil menyu" className="flex flex-col px-4 py-4">
            {GROUPS.map((g) => (
              <div key={g.label} className="border-b border-hair py-3">
                <p className="eyebrow mb-1 text-accent">{g.label}</p>
                {g.items.map((i) => (
                  <Link key={i.href} href={i.href} className="flex items-baseline justify-between gap-4 py-2">
                    <span className="display text-2xl">{i.label}</span>
                    {i.hint && <span className="hidden text-right text-xs text-muted sm:block">{i.hint}</span>}
                  </Link>
                ))}
              </div>
            ))}
            {SINGLE.map((n) => (
              <Link key={n.href} href={n.href} className="border-b border-hair py-3">
                <span className="display text-2xl">{n.label}</span>
              </Link>
            ))}
            <div className="mt-6 grid gap-2">
              {authed ? (
                <>
                  <Link href="/kabinet" className="btn btn-ink">
                    Shaxsiy kabinet
                  </Link>
                  <button type="button" className="btn" onClick={doSignOut}>
                    Chiqish
                  </button>
                </>
              ) : (
                <>
                  <Link href="/royxatdan-otish" className="btn btn-primary">
                    Ro‘yxatdan o‘tish
                  </Link>
                  <Link href="/kirish" className="btn">
                    Kirish
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
