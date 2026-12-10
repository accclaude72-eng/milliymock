import { z } from "zod";
import { ok, readJson, route } from "@/lib/server/http";
import { requireParent } from "@/lib/server/school";
import { must, sb } from "@/lib/server/supabase";
import { requireUser } from "@/lib/server/user-auth";

const Input = z.object({ token: z.string().min(20).max(4096) });

/** Student and parent apps register their Firebase token so the server can push notifications instantly. */
export const POST = route(async (req) => {
  const b = Input.parse(await readJson(req));
  const isParent = (req.headers.get("authorization") ?? "").startsWith("Bearer p1.");
  const uid = isParent ? requireParent(req) : (await requireUser(req)).uid;
  must(await sb().from("push_tokens").upsert({ token: b.token, user_id: uid, app: isParent ? "parent" : "student", updated_at: new Date().toISOString() }), "push token");
  return ok({ ok: true });
});

/** Logout: the phone stops receiving this account's notifications. */
export const DELETE = route(async (req) => {
  const b = Input.parse(await readJson(req));
  const isParent = (req.headers.get("authorization") ?? "").startsWith("Bearer p1.");
  const uid = isParent ? requireParent(req) : (await requireUser(req)).uid;
  must(await sb().from("push_tokens").delete().eq("token", b.token).eq("user_id", uid), "push token delete");
  return ok({ ok: true });
});
