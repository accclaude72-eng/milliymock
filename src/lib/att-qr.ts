/*
 * QR attendance codes: pure helpers, no I/O. The teacher's screen shows a QR (and the same 6 digits as
 * text) that changes every 30 seconds; a student scans it or types the digits to mark themselves present.
 * The code is an HMAC of group + day + time window, so it cannot be guessed or reused the next day, and a
 * photo sent to a friend stops working within about a minute.
 */
import { createHmac } from "node:crypto";

export const WINDOW_MS = 30_000;
/** How many earlier windows are still accepted (scan + network delay). */
export const GRACE = 2;
export const QR_PREFIX = "BEST-ATT";

export const windowOf = (now: number) => Math.floor(now / WINDOW_MS);

export function attCode(secret: string, groupId: string, day: string, w: number): string {
  const h = createHmac("sha256", secret).update(`att-qr|${groupId}|${day}|${w}`).digest();
  return String(h.readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

export const qrPayload = (groupId: string, w: number, code: string) => `${QR_PREFIX}|${groupId}|${w}|${code}`;

export function parseQr(s: string): { groupId: string; w: number; code: string } | null {
  const m = /^BEST-ATT\|([0-9a-f-]{36})\|(\d{1,12})\|(\d{6})$/i.exec(s.trim());
  return m ? { groupId: m[1].toLowerCase(), w: Number(m[2]), code: m[3] } : null;
}

/** True when `code` was shown for this group today within the accepted windows. */
export function codeValid(secret: string, groupId: string, day: string, code: string, now: number): boolean {
  const w = windowOf(now);
  for (let i = 0; i <= GRACE; i++) if (attCode(secret, groupId, day, w - i) === code) return true;
  return false;
}
