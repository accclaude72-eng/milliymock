import { z } from "zod";
import { ok, readJson, route } from "@/lib/server/http";
import { checkIn } from "@/lib/server/qr-attendance";
import { requireUser } from "@/lib/server/user-auth";

const Input = z.object({ qr: z.string().max(200).optional(), code: z.string().max(12).optional() }).refine((b) => !!(b.qr || b.code));

/** Student marks themselves present by scanning the teacher's QR (or typing its 6 digits). */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  const b = Input.parse(await readJson(req));
  return ok(await checkIn(user.uid, b));
});
