import { z } from "zod";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/repo";
import { requireTeacher } from "@/lib/server/school";
import { ApiError } from "@/lib/server/http";
import { PERMS, PERM_LABELS, createAssistant, listAssistants, resetAssistant, updateAssistant } from "@/lib/server/staff";

/** The teacher's assistants and the permissions they can be given. */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  return ok({ assistants: await listAssistants(t.user_id), perms: PERMS.map((p) => ({ key: p, label: PERM_LABELS[p] })) });
});

const Perm = z.enum(PERMS);
const Name = z.string().trim().min(1).max(60);
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), firstName: Name, lastName: Name, perms: z.array(Perm).max(10) }),
  z.object({ action: z.literal("update"), userId: z.string().uuid(), perms: z.array(Perm).max(10).optional(), active: z.boolean().optional() }),
  z.object({ action: z.literal("reset"), userId: z.string().uuid() }),
]);

/** create → short "a." login + password (shown once); update → permissions / on-off; reset → new password. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  if (b.action === "create") {
    if (!(await rateLimit(`mkassistant:${t.user_id}`, 20, 864e5))) throw new ApiError(429, "rate_limited", "Bugun 20 tadan ortiq assistent yaratib bo‘lmaydi.");
    return ok(await createAssistant(t, b.firstName, b.lastName, b.perms));
  }
  if (b.action === "reset") return ok(await resetAssistant(t, b.userId));
  return ok(await updateAssistant(t, b.userId, { perms: b.perms, active: b.active }));
});
