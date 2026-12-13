import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { createAccount, deleteDoc, listDocs, listUsers, me, putDoc, READ_COLS, removeUser } from "@/lib/server/kabinet-cloud";
import { requireStaff } from "@/lib/server/staff";

/**
 * Cloud for the USTOZ program (what it used Firebase for): GET ?me=1 → who is signed in;
 * GET ?col=natija|savol|mashq|chat → that collection; GET ?users=yordamchi → assistants.
 * POST {op: set|delete|account|removeUser}.
 */
export const GET = route(async (req) => {
  const s = await requireStaff(req, "tests");
  const u = new URL(req.url).searchParams;
  if (u.get("me")) return ok(me(s));
  if (u.get("users")) return ok({ users: await listUsers(s, u.get("users")!, u.get("fan")) });
  const col = u.get("col") ?? "";
  if (!(READ_COLS as readonly string[]).includes(col)) throw new ApiError(400, "invalid_input", "Noto‘g‘ri bo‘lim.");
  const since = u.get("since");
  return ok(await listDocs(s, col as (typeof READ_COLS)[number], since && !Number.isNaN(Date.parse(since)) ? since : null));
});

const Id = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:-]+$/);
const Input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("set"), col: z.enum(["natija", "savol", "chat"]), id: Id, data: z.record(z.string(), z.unknown()) }),
  z.object({ op: z.literal("delete"), col: z.enum(["natija", "savol", "chat"]), id: Id }),
  z.object({ op: z.literal("account"), kind: z.enum(["oquvchi", "yordamchi"]), sid: z.string().max(64).optional(), name: z.string().trim().min(1).max(120) }),
  z.object({ op: z.literal("removeUser"), uid: z.string().uuid() }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const s = await requireStaff(req, "tests");
  const b = Input.parse(await readJson(req));
  if (b.op === "set") return ok(await putDoc(s, b.col, b.id, b.data));
  if (b.op === "delete") return ok(await deleteDoc(s, b.col, b.id));
  if (b.op === "account") return ok(await createAccount(s, b.kind, b.sid, b.name));
  return ok(await removeUser(s, b.uid));
});
