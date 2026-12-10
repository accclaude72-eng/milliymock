import { z } from "zod";
import { ok, readJson, route } from "@/lib/server/http";
import { requireParent } from "@/lib/server/school";
import { recordPresence } from "@/lib/server/school-live";
import { requireUser } from "@/lib/server/user-auth";

const Input = z.object({
  app: z.enum(["student", "parent", "teacher"]),
  platform: z.string().max(40).nullable().optional(),
  version: z.string().max(20).nullable().optional(),
  consent: z.boolean().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  accuracy: z.number().min(0).max(100000).nullable().optional(),
});

/** Apps report "opened" (tracker) and, for students who allowed it, their location. */
export const POST = route(async (req) => {
  const b = Input.parse(await readJson(req));
  const isParent = (req.headers.get("authorization") ?? "").startsWith("Bearer p1.");
  const uid = isParent ? requireParent(req) : (await requireUser(req)).uid;
  const app = isParent ? "parent" : b.app === "teacher" ? "teacher" : "student";
  await recordPresence({ uid, app, platform: b.platform, version: b.version, consent: b.consent, lat: b.lat, lng: b.lng, accuracy: b.accuracy });
  return ok({ ok: true });
});
