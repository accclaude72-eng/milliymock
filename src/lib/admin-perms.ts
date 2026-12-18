/*
 * What a generated admin (/admin2, /admin3 …) may be allowed to do. The CEO picks these per admin.
 * Each permission covers admin pages (menu entries) and the /api/admin/<segment> routes behind them.
 * Shared by the server (enforcement) and the panels (menus, checkboxes). No I/O.
 */

export interface AdminPerm {
  key: string;
  label: string;
  pages: string[];
  api: string[];
}

export const ADMIN_PERMS: AdminPerm[] = [
  { key: "materiallar", label: "Test materiallari, fanlar, savollar bazasi", pages: ["/admin/materiallar", "/admin/formatlar"], api: ["materials", "formats", "subjects", "question-bank", "storage-token"] },
  { key: "natijalar", label: "Natijalar, sertifikatlar va bot", pages: ["/admin/natijalar", "/admin/sertifikatlar"], api: ["attempts", "certificates", "telegram"] },
  { key: "foydalanuvchilar", label: "Foydalanuvchilar va o‘quvchilar", pages: ["/admin/foydalanuvchilar"], api: ["users", "students"] },
  { key: "oqituvchilar", label: "O‘qituvchilar, guruhlar va ularning panellari", pages: ["/admin/oqituvchilar", "/admin/oqituvchi-paneli", "/admin/nazorat"], api: ["teachers", "groups", "staff"] },
  { key: "titul", label: "Titul testlar va skaner", pages: ["/admin/titul"], api: ["titul"] },
  { key: "sms", label: "SMS markazi", pages: ["/admin/sms"], api: ["sms"] },
  { key: "tolovlar", label: "To‘lovlar", pages: ["/admin/tolovlar"], api: ["payments", "payment-settings"] },
  { key: "dizayn", label: "Sayt dizayni", pages: ["/admin/dizayn"], api: ["site-theme"] },
  { key: "agent", label: "AI agent", pages: ["/admin/agent"], api: ["agent"] },
  { key: "kontent", label: "Challenge, battle, kartalar, videolar, muhokamalar, laboratoriya", pages: ["/admin/challenge", "/admin/ijtimoiy", "/admin/kartalar", "/admin/videolar", "/admin/muhokamalar", "/admin/laboratoriya"], api: ["challenges", "social", "flashcards", "videos", "discussions", "gamification", "lab-access"] },
  { key: "jurnal", label: "Audit jurnali", pages: ["/admin/jurnal"], api: ["audit"] },
];

export const ALL_PERMS = ADMIN_PERMS.map((p) => p.key);

/** API segments every signed-in admin may use (their own dashboard and session). */
const OPEN_API = new Set(["overview", "stats", "login", "logout", "me"]);

/** The permission a /api/admin/... path needs; "" = open to any admin; null = unknown (denied to limited admins). */
export function permForApi(pathname: string): string | null {
  const seg = pathname.replace(/^\/api\/admin\/?/, "").split("/")[0] ?? "";
  if (!seg || OPEN_API.has(seg)) return "";
  return ADMIN_PERMS.find((p) => p.api.includes(seg))?.key ?? null;
}

/** The permission an admin page needs ("" for the dashboard). */
export function permForPage(pathname: string): string | null {
  if (pathname === "/admin") return "";
  const hit = ADMIN_PERMS.find((p) => p.pages.some((x) => pathname === x || pathname.startsWith(x + "/")));
  return hit ? hit.key : null;
}

export const cleanPerms = (xs: string[]) => [...new Set(xs)].filter((x) => ALL_PERMS.includes(x));
