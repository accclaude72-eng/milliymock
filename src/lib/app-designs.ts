/*
 * Android app designs the CEO sets online. Each app (student, teacher, parent, assistant, admin, SMS)
 * reads its design at start and repaints itself: palette, light/dark, header style and corner shape.
 * Shared by the server (validation) and the CEO panel (presets, preview). No I/O.
 */

export const APPS = [
  { key: "student", label: "O‘quvchi" },
  { key: "teacher", label: "O‘qituvchi" },
  { key: "parent", label: "Ota-ona" },
  { key: "assistant", label: "Assistent" },
  { key: "admin", label: "Admin" },
  { key: "sms", label: "SMS" },
] as const;
export type AppKey = (typeof APPS)[number]["key"];

export interface AppDesign {
  preset: string;
  /** Buttons, links, selected tabs. */
  primary: string;
  /** Header gradient start and dark accents. */
  deep: string;
  /** Soft highlight (rings, chips, dark-mode accents). */
  glow: string;
  mode: "system" | "light" | "dark";
  header: "gradient" | "flat" | "glass";
  corners: "round" | "soft" | "sharp";
  /** Interactive snow over the app. */
  snow: boolean;
}

const D = (preset: string, primary: string, deep: string, glow: string, mode: AppDesign["mode"] = "system", header: AppDesign["header"] = "gradient", corners: AppDesign["corners"] = "round"): AppDesign => ({ preset, primary, deep, glow, mode, header, corners, snow: true });

/** Ten ready designs. */
export const PRESETS: { id: string; name: string; note: string; d: AppDesign }[] = [
  { id: "klassik", name: "BEST Klassik", note: "Akademik ko‘k, sokin va ishonchli", d: D("klassik", "#3868E8", "#101B36", "#8FB0FF") },
  { id: "okean", name: "Okean", note: "Feruza va chuqur dengiz rangi", d: D("okean", "#0E9AA7", "#063B44", "#6EE7DB") },
  { id: "zumrad", name: "Zumrad", note: "Yashil — tinch, ko‘zni toliqtirmaydi", d: D("zumrad", "#17A77B", "#0C2A22", "#7FE0BF") },
  { id: "binafsha", name: "Binafsha", note: "Zamonaviy, ijodiy", d: D("binafsha", "#6A5AE0", "#14122E", "#B4A8FF", "system", "glass") },
  { id: "quyosh", name: "Quyosh", note: "Iliq to‘q sariq, quvnoq", d: D("quyosh", "#D9822B", "#2A1708", "#FFC46B") },
  { id: "gilos", name: "Gilos", note: "Yorqin qizg‘ish-pushti", d: D("gilos", "#D64563", "#2C0E17", "#FF9AB0", "system", "gradient", "soft") },
  { id: "grafit", name: "Grafit", note: "Qat’iy biznes uslubi, tekis sarlavha", d: D("grafit", "#334155", "#0F172A", "#94A3B8", "system", "flat", "sharp") },
  { id: "tun", name: "Tun", note: "Doim tungi rejim, ko‘zni asraydi", d: D("tun", "#7FA2FF", "#0A1226", "#A5BDFF", "dark", "glass") },
  { id: "samarqand", name: "Samarqand", note: "Lojuvard va oltin", d: D("samarqand", "#1E5FA8", "#0B2545", "#F2B84B", "system", "gradient", "soft") },
  { id: "bahor", name: "Bahor", note: "Yangi yashil, doim kunduzgi", d: D("bahor", "#4CAF50", "#123B1E", "#C5E86C", "light", "flat", "round") },
];

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** A clean design from untrusted input, or null. */
export function parseDesign(x: unknown): AppDesign | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, ok: readonly T[], def: T): T => (ok.includes(v as T) ? (v as T) : def);
  if (![o.primary, o.deep, o.glow].every((c) => typeof c === "string" && HEX.test(c))) return null;
  return {
    preset: typeof o.preset === "string" ? o.preset.slice(0, 40) : "custom",
    primary: (o.primary as string).toUpperCase(),
    deep: (o.deep as string).toUpperCase(),
    glow: (o.glow as string).toUpperCase(),
    mode: pick(o.mode, ["system", "light", "dark"] as const, "system"),
    header: pick(o.header, ["gradient", "flat", "glass"] as const, "gradient"),
    corners: pick(o.corners, ["round", "soft", "sharp"] as const, "round"),
    snow: o.snow !== false,
  };
}
