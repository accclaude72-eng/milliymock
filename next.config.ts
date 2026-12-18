import type { NextConfig } from "next";

const e = process.env;

const nextConfig: NextConfig = {
  // Expose ONLY the public Supabase values to the browser, accepting either naming style
  // (NEXT_PUBLIC_SUPABASE_* or SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_ANON_KEY).
  // The secret key is never listed here.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: e.NEXT_PUBLIC_SUPABASE_URL ?? e.SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? e.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? e.SUPABASE_PUBLISHABLE_KEY ?? e.SUPABASE_ANON_KEY ?? "",
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Old APK links (shared before the rename) keep working.
  async redirects() {
    return ["oquvchi", "ota-ona", "oqituvchi"].map((s) => ({ source: `/ilovalar/milliy-mock-${s}.apk`, destination: `/ilovalar/best-academy-${s}.apk`, permanent: true }));
  },
  // /admin2, /admin3 … — the sign-in of an admin the CEO generated (each with their own code).
  async rewrites() {
    return [{ source: "/admin:n(\\d+)", destination: "/admin/kirish?n=:n" }];
  },
  async headers() {
    return [
      {
        // The service worker must always be re-checked so updates reach users quickly.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        // Android app downloads.
        source: "/ilovalar/:file(.+\\.apk)",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Cache-Control", value: "public, max-age=3600, must-revalidate" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
