import { z } from "zod";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { smsParents, templates } from "@/lib/server/sms";
import { requireStaff, staffGroup } from "@/lib/server/staff";
import { smsParts } from "@/lib/sms";
import { ApiError } from "@/lib/server/http";
import { must, sb } from "@/lib/server/supabase";

/** The SMS templates (so the apps can show a preview). */
export const GET = route(async (req) => {
  await requireStaff(req, "sms");
  return ok({ templates: await templates() });
});

const Input = z.object({ groupId: z.string().uuid(), studentIds: z.array(z.string().uuid()).max(300).optional(), text: z.string().trim().min(1).max(400) });

/** Free-text SMS to the parents of the whole group (or chosen students), through the "custom" template. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const s = await requireStaff(req, "sms");
  const b = Input.parse(await readJson(req));
  const g = await staffGroup(s, b.groupId);
  const members = ((must(await sb().from("group_students").select("user_id").eq("group_id", b.groupId), "members") ?? []) as { user_id: string }[]).map((m) => m.user_id);
  const ids = b.studentIds?.length ? b.studentIds.filter((x) => members.includes(x)) : members;
  if (!ids.length) throw new ApiError(400, "empty", "O‘quvchi tanlanmagan.");
  const r = await smsParents(ids, "custom", () => ({ guruh: g.name, matn: b.text }), s.actor);
  await audit("sms.custom", `groups/${b.groupId}`, { queued: r.queued }, s.actor);
  return ok({ ...r, parts: r.preview ? smsParts(r.preview).parts : 0 });
});
