import { z } from "zod";
import { createTopic, deleteTopic, smsMastery, topicsWithMastery } from "@/lib/server/ai-tests";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { requireStaff } from "@/lib/server/staff";

/** Planned topics of a group with mastery (from AI-checked tests), overall and per student. */
export const GET = route(async (req) => {
  const s = await requireStaff(req, "tests");
  const g = new URL(req.url).searchParams.get("groupId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(g)) throw new ApiError(400, "invalid_input", "Guruh ko‘rsatilmagan.");
  return ok({ topics: await topicsWithMastery(s, g) });
});

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), groupId: z.string().uuid(), title: z.string().trim().min(1).max(140), plannedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
  z.object({ action: z.literal("sms"), id: z.string().uuid(), note: z.string().trim().max(160).default("") }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const b = Input.parse(await readJson(req));
  const s = await requireStaff(req, b.action === "sms" ? "sms" : "tests");
  if (b.action === "create") return ok(await createTopic(s, b.groupId, b.title, b.plannedOn ?? null));
  if (b.action === "delete") return ok(await deleteTopic(s, b.id));
  return ok(await smsMastery(s, b.id, b.note));
});
