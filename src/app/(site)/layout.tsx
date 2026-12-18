import { Suspense } from "react";
import { SnowLayer } from "@/components/fx/snow";
import { MobileTabBar } from "@/components/mobile-tabbar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="asosiy" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <Suspense fallback={null}>
        <MobileTabBar />
      </Suspense>
      <SnowLayer />
    </>
  );
}
