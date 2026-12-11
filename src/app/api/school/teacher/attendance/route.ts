import { z } from "zod";
import { groupAttendance, markAttendance } from "@/lib/server/classroom";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { todayUz } from "@/lib/server/plans";
import { requireTeacher } from "@/lib/server/school";

/** Daily roll call: ?groupId=…&day=YYYY-MM-DD (today by default). */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const u = new URL(req.url).searchParams;
  const id = u.get("groupId") ?? "";
  const day = u.get("day") || todayUz();
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new ApiError(400, "invalid_input", "Guruh yoki sana noto‘g‘ri.");
  return ok(await groupAttendance(t, id, day));
});

const Input = z.object({
  groupId: z.string().uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  marks: z.array(z.object({ studentId: z.string().uuid(), present: z.boolean() })).min(1).max(300),
});

/** Saves "came / did not come"; parents of absent students get a push at once. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  return ok(await markAttendance(t, b.groupId, b.day ?? todayUz(), b.marks));
});
