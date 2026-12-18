import { z } from "zod";
import { requireCeo } from "@/lib/server/admin-session";
import { createAdmin, listAdmins, updateAdmin } from "@/lib/server/ceo";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";

/** Admins: list; create (/adminN with a generated code, shown once); change sections, switch off, new code, end sessions. */
export const GET = route(async () => {
  await requireCeo();
  return ok(await listAdmins());
});

const Perms = z.array(z.string().max(40)).max(40);
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(1).max(60), perms: Perms }),
  z.object({ action: z.literal("update"), n: z.number().int().min(1).max(99), name: z.string().trim().min(1).max(60).optional(), perms: Perms.optional(), active: z.boolean().optional(), regenerate: z.boolean().optional(), logoutAll: z.boolean().optional() }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireCeo();
  const b = Input.parse(await readJson(req));
  if (b.action === "create") return ok(await createAdmin(b.name, b.perms));
  return ok(await updateAdmin(b.n, b));
});
