import { APPS, type AppKey } from "@/lib/app-designs";
import { designs } from "@/lib/server/ceo";
import { ApiError, ok, route } from "@/lib/server/http";

/** Public: the design an Android app should wear (null = its built-in look). No secrets in it. */
export const GET = route(async (req) => {
  const app = new URL(req.url).searchParams.get("app") ?? "";
  if (!APPS.some((a) => a.key === app)) throw new ApiError(400, "invalid_input", "Ilova noto‘g‘ri.");
  return ok({ design: (await designs())[app as AppKey] ?? null });
});
