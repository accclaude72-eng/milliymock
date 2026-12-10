import Link from "next/link";

/** New Year banner on the home page; shown only while the "Yangi yil" theme is on (.ny-only, themes-4.css). */
export function NewYearBanner() {
  return (
    <section className="ny-only mx-auto max-w-7xl px-4 pt-6 sm:px-6" aria-label="Yangi yil tabrigi">
      <div className="relative overflow-hidden rounded-[22px] border border-white/15 shadow-[0_30px_60px_-30px_rgba(225,29,46,0.6)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- single static banner */}
        <img src="/brand/newyear-santa.jpg" alt="Santa samolyot oynasi yonida chiptalarni ushlab o‘tiribdi" width={1080} height={620} className="block h-[340px] w-full object-cover object-[60%_40%] sm:h-[420px]" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#06102e]/90 via-[#0b1d4a]/55 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center gap-3 p-6 sm:p-10">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo */}
            <img src="/brand/best-logo.png" alt="" width={44} height={44} className="h-11 w-11 rounded-xl bg-white p-1.5" />
            <div className="leading-none text-white">
              <p className="text-xl font-extrabold tracking-[0.18em]">BEST</p>
              <p className="mt-1 text-[0.62rem] font-semibold tracking-[0.24em] text-[#ffd166]">THE BEST OR NOTHING</p>
            </div>
          </div>
          <p className="max-w-md text-3xl font-bold leading-tight text-white sm:text-5xl">
            Yangi yilingiz <span className="text-[#ffd166]">muborak!</span> 🎄
          </p>
          <p className="max-w-md text-sm text-white/85 sm:text-base">Bu go‘zal kunlarni yaqinlaringiz bilan o‘tkazing. 2027-yilda yangi marralar sari — Best bilan!</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Link href="/fanlar" className="btn btn-primary">Bayramona mashq boshlash</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
