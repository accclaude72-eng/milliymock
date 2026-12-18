import { z } from "zod";
import { APPS } from "@/lib/app-designs";
import { requireCeo } from "@/lib/server/admin-session";
import { designs, resetDesign, setDesign } from "@/lib/server/ceo";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";

/** The Android apps' designs, changed online (the apps pick them up on their next start). */
export const GET = route(async () => {
  await requireCeo();
  return ok({ designs: await designs() });
});

const App = z.enum(APPS.map((a) => a.key) as [string, ...string[]]);
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set"), apps: z.array(App).min(1).max(6), design: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal("reset"), apps: z.array(App).min(1).max(6) }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireCeo();
  const b = Input.parse(await readJson(req));
  for (const app of b.apps) {
    if (b.action === "set") await setDesign(app as never, b.design);
    else await resetDesign(app as never);
  }
  return ok({ designs: await designs() });
});
