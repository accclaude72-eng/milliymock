/*
 * SMS texts: templates with {placeholders}, kept in the GSM-7 alphabet when possible
 * (Uzbek ‘ ’ ʻ would switch the whole SMS to UCS-2 = 70 chars per part instead of 160). No I/O.
 */

export const SMS_KEYS = ["absent", "mastery", "test", "custom", "progress"] as const;
export type SmsKey = (typeof SMS_KEYS)[number];

export const SMS_VARS: Record<SmsKey, string[]> = {
  absent: ["ism", "familiya", "guruh", "sana", "ustoz", "ustoz_tel", "markaz"],
  mastery: ["ism", "familiya", "guruh", "mavzu", "foiz", "izoh", "markaz"],
  test: ["ism", "familiya", "guruh", "mavzu", "ball", "jami", "foiz", "markaz"],
  custom: ["ism", "familiya", "guruh", "matn", "markaz"],
  progress: ["ism", "familiya", "guruh", "foiz", "orin", "jami", "mavzular", "markaz"],
};

export const SMS_DEFAULTS: Record<SmsKey, string> = {
  absent: "Hurmatli ota-ona! Farzandingiz {ism} {familiya} bugun ({sana}) {guruh} darsiga kelmadi. Ustoz: {ustoz} {ustoz_tel}. {markaz}",
  mastery: '{markaz}: {ism} "{mavzu}" mavzusini {foiz}% o\'zlashtirdi. {izoh}',
  test: '{markaz}: {ism} "{mavzu}" testidan {ball}/{jami} ({foiz}%) natija oldi.',
  custom: "{markaz}: {matn}",
  progress: "{markaz}: {ism} o'zlashtirishi {foiz}%, guruhda {orin}-o'rin ({jami} ta). {mavzular}",
};

const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";

/** Uzbek apostrophes and typographic quotes → plain ASCII, so the SMS stays in GSM-7. */
export function smsNormalize(s: string): string {
  return s
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

/** Fills {name} placeholders; unknown ones are removed. */
export function renderSms(template: string, vars: Record<string, string | number | null | undefined>): string {
  return smsNormalize(template.replace(/\{([a-z_]+)\}/g, (_, k: string) => (vars[k] === null || vars[k] === undefined ? "" : String(vars[k])))).replace(/\s+([.,!?])/g, "$1");
}

export function isGsm(s: string): boolean {
  return [...s].every((c) => GSM.includes(c));
}

/** How many SMS parts the text costs (160/153 for GSM-7, 70/67 for UCS-2). */
export function smsParts(s: string): { parts: number; chars: number; gsm: boolean } {
  const gsm = isGsm(s);
  const n = [...s].length;
  const one = gsm ? 160 : 70;
  const multi = gsm ? 153 : 67;
  return { parts: n === 0 ? 0 : n <= one ? 1 : Math.ceil(n / multi), chars: n, gsm };
}

/** "90 123 45 67", "+998901234567", "998 90…" → "+998901234567"; null when it is not a phone number. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = raw.replace(/[^\d+]/g, "");
  const digits = d.replace(/\+/g, "");
  if (/^\d{9}$/.test(digits)) return `+998${digits}`;
  if (/^998\d{9}$/.test(digits)) return `+${digits}`;
  if (/^\d{10,15}$/.test(digits)) return `+${digits}`;
  return null;
}
