import { z } from "zod";
import { createStudent, resetStudent } from "@/lib/server/accounts";
import { requireAdmin } from "@/lib/server/admin-session";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";

const Name = z.string().trim().min(1).max(60);
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), firstName: Name, lastName: Name, groupIds: z.array(z.string().uuid()).max(10).default([]), phone: z.string().trim().max(30).optional().nullable(), parentPhone: z.string().trim().max(30).optional().nullable(), parentName: z.string().trim().max(80).optional().nullable() }),
  z.object({ action: z.literal("reset"), studentId: z.string().uuid() }),
]);

/** Admin creates a student with a short login + password (shown once) and puts them into groups. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireAdmin();
  const b = Input.parse(await readJson(req));
  if (b.action === "reset") return ok(await resetStudent(b.studentId, "admin"));
  const r = await createStudent(b.firstName, b.lastName, [...new Set(b.groupIds)], "admin", { phone: b.phone, parentPhone: b.parentPhone, parentName: b.parentName });
  return ok({ studentId: r.userId, login: r.login, password: r.password, candidateId: r.candidateId, name: `${b.firstName} ${b.lastName}` });
});
