import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { THEME_IDS, THEMES } from "@/lib/themes";

const app = (f: string) => readFileSync(join(__dirname, "..", "src", "app", f), "utf8");

describe("site themes", () => {
  it("every registered theme id has an entry and vice versa", () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual([...THEME_IDS].sort());
  });
  it("the ATLAS theme is styled and loaded by the root layout", () => {
    expect(app("themes-3.css")).toContain('html[data-theme="atlas"]');
    expect(app("layout.tsx")).toContain('import "./themes-3.css"');
  });
  it("ATLAS keeps readable contrast: dark ink on a light page", () => {
    const t = THEMES.find((x) => x.id === "atlas")!;
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const [bg, , ink, accent] = t.swatch;
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    expect(ratio(bg, ink)).toBeGreaterThan(12); // WCAG AAA for body text
    expect(ratio("#ffffff", accent)).toBeGreaterThan(4.5); // WCAG AA: white text on accent buttons
    expect(ratio(bg, accent)).toBeGreaterThan(4.5); // WCAG AA: accent-coloured links on the page
  });
});

describe("homepage links point to real routes", () => {
  it("every internal link in the new sections and the navigation exists", () => {
    const src = readFileSync(join(__dirname, "..", "src", "components", "landing", "science.tsx"), "utf8") + readFileSync(join(__dirname, "..", "src", "components", "site-header.tsx"), "utf8");
    const hrefs = [...new Set([...src.matchAll(/href: "(\/[^"#?]*)/g), ...src.matchAll(/href="(\/[^"#?]*)/g), ...src.matchAll(/\["(\/[a-z/]+)",/g)].map((m) => m[1]))].filter((h) => h !== "/");
    expect(hrefs.length).toBeGreaterThan(10);
    for (const h of hrefs) {
      // Pages live in the (site) group, or at the app root when they bring their own full-screen layout (/oqituvchi).
      const parts = h.split("/").filter(Boolean);
      const found = [join(__dirname, "..", "src", "app", "(site)", ...parts, "page.tsx"), join(__dirname, "..", "src", "app", ...parts, "page.tsx")].some((f) => {
        try {
          readFileSync(f);
          return true;
        } catch {
          return false;
        }
      });
      expect(found, h).toBe(true);
    }
  });
});
