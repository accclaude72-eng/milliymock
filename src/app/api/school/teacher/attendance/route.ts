import { z } from "zod";
import { groupAttendance, markAttendance } from "@/lib/server/classroom";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { todayUz } from "@/lib/server/plans";
import { requireStaff } from "@/lib/server/staff";

/** Daily roll call (teacher, or an assistant with the "attendance" permission): ?groupId=…&day=YYYY-MM-DD. */
export const GET = route(async (req) => {
  const s = await requireStaff(req, "attendance");
  const u = new URL(req.url).searchParams;
  const id = u.get("groupId") ?? "";
  const day = u.get("day") || todayUz();
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new ApiError(400, "invalid_input", "Guruh yoki sana noto‘g‘ri.");
  return ok(await groupAttendance(s.teacher, id, day));
});

const Input = z.object({
  groupId: z.string().uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  marks: z.array(z.object({ studentId: z.string().uuid(), present: z.boolean() })).min(1).max(300),
});

/** Saves "came / did not come"; parents of absent students get a push and an SMS at once. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const s = await requireStaff(req, "attendance");
  const b = Input.parse(await readJson(req));
  return ok(await markAttendance(s.teacher, b.groupId, b.day ?? todayUz(), b.marks, s.actor));
});
