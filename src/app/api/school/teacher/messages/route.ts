import { z } from "zod";
import { deleteMessage, messageHistory } from "@/lib/server/classroom";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/school";

/** History of the teacher's group messages (?groupId= to filter). */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const g = new URL(req.url).searchParams.get("groupId");
  return ok({ messages: await messageHistory(t, g && /^[0-9a-f-]{36}$/i.test(g) ? g : undefined) });
});

const Input = z.object({ action: z.literal("delete"), id: z.string().uuid() });

/** Deletes a sent message everywhere (students' and parents' inboxes). */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  return ok(await deleteMessage(t, b.id));
});
