import "server-only";
import { createHash } from "node:crypto";
import { GRACE, WINDOW_MS, attCode, codeValid, parseQr, qrPayload, windowOf } from "@/lib/att-qr";
import { markAttendance } from "@/lib/server/classroom";
import { ApiError } from "@/lib/server/http";
import { todayUz } from "@/lib/server/plans";
import { rateLimit } from "@/lib/server/repo";
import type { GroupRow, TeacherRow } from "@/lib/server/school";
import { must, sb } from "@/lib/server/supabase";

/** Server-only key, derived from an existing secret so no new env var is needed. */
function secret(): string {
  const base = process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new ApiError(503, "not_configured", "QR yo‘qlama sozlanmagan.");
  return createHash("sha256").update(`qr-attendance|${base}`).digest("hex");
}

/** The code the teacher's screen shows now (the caller has already checked the teacher owns the group). */
export function currentQr(groupId: string) {
  const now = Date.now();
  const w = windowOf(now);
  const day = todayUz();
  const code = attCode(secret(), groupId, day, w);
  return { qr: qrPayload(groupId, w, code), code, day, refreshInMs: (w + 1) * WINDOW_MS - now, validForMs: (GRACE + 1) * WINDOW_MS };
}

/** A student marks themselves present with a scanned QR or the 6 digits typed from the teacher's screen. */
export async function checkIn(studentId: string, input: { qr?: string; code?: string }) {
  if (!(await rateLimit(`checkin:${studentId}`, 12, 10 * 60_000))) throw new ApiError(429, "rate_limited", "Juda ko‘p urinish. 10 daqiqadan so‘ng qayta urinib ko‘ring.");
  const mine = ((must(await sb().from("group_students").select("group_id").eq("user_id", studentId), "my groups") ?? []) as { group_id: string }[]).map((r) => r.group_id);
  if (!mine.length) throw new ApiError(404, "no_group", "Siz hali hech qaysi guruhga qo‘shilmagansiz.");
  const day = todayUz();
  const now = Date.now();
  const key = secret();
  let groupId: string | null = null;
  if (input.qr) {
    const p = parseQr(input.qr);
    if (!p) throw new ApiError(400, "bad_qr", "Bu BEST yo‘qlama QR kodi emas.");
    if (!mine.includes(p.groupId)) throw new ApiError(403, "not_member", "Bu QR boshqa guruhniki.");
    if (codeValid(key, p.groupId, day, p.code, now)) groupId = p.groupId;
  } else if (input.code && /^\d{6}$/.test(input.code)) {
    groupId = mine.find((g) => codeValid(key, g, day, input.code!, now)) ?? null;
  }
  if (!groupId) throw new ApiError(400, "expired", "Kod eskirgan yoki noto‘g‘ri. O‘qituvchi ekranidagi yangi kodni skanerlang.");
  const g = must(await sb().from("school_groups").select("*").eq("id", groupId).maybeSingle(), "group") as GroupRow | null;
  if (!g) throw new ApiError(404, "not_found", "Guruh topilmadi.");
  const t = must(await sb().from("teachers").select("*").eq("user_id", g.teacher_id).maybeSingle(), "teacher") as TeacherRow | null;
  if (!t) throw new ApiError(404, "not_found", "O‘qituvchi topilmadi.");
  const before = must(await sb().from("attendance").select("present").eq("group_id", groupId).eq("student_id", studentId).eq("day", day).maybeSingle(), "att") as { present: boolean } | null;
  if (before?.present) return { group: g.name, day, already: true };
  await markAttendance(t, groupId, day, [{ studentId, present: true }], `student:${studentId}`);
  return { group: g.name, day, already: false };
}
