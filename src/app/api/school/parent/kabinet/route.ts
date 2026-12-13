import { z } from "zod";
import { ok, readJson, route } from "@/lib/server/http";
import { cabinetOf, sendChat } from "@/lib/server/kabinet-cloud";
import { requireParent } from "@/lib/server/school";

/** Parent's view of the teacher's cabinet: the child's results, attendance, payments; chat with the teacher. */
export const GET = route(async (req) => ok(await cabinetOf(requireParent(req), "p")));

const Input = z.object({ teacherId: z.string().uuid(), sid: z.string().max(64), text: z.string().min(1).max(2000) });

export const POST = route(async (req) => {
  const child = requireParent(req);
  const b = Input.parse(await readJson(req));
  return ok(await sendChat(child, "p", { ...b, k: "d" }));
});
