import { z } from "zod";
import { ok, readJson, route } from "@/lib/server/http";
import { cabinetOf, markSolved, sendChat } from "@/lib/server/kabinet-cloud";
import { requireUser } from "@/lib/server/user-auth";

/** The student's "Ustoz kabineti": results, wrong questions, chat from every teacher's program. */
export const GET = route(async (req) => {
  const u = await requireUser(req);
  return ok(await cabinetOf(u.uid, "s"));
});

const Input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("chat"), teacherId: z.string().uuid(), sid: z.string().max(64), k: z.enum(["d", "g"]), g: z.string().max(64).optional(), text: z.string().max(2000), img: z.string().max(700_000).optional() }),
  z.object({ op: z.literal("solved"), teacherId: z.string().uuid(), sid: z.string().max(64), fan: z.string().max(40), key: z.string().max(64), n: z.number().int().min(1).max(500), done: z.boolean() }),
]);

export const POST = route(async (req) => {
  const u = await requireUser(req);
  const b = Input.parse(await readJson(req));
  if (b.op === "chat") return ok(await sendChat(u.uid, "s", b));
  return ok(await markSolved(u.uid, b));
});
