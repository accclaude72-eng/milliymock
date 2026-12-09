import { z } from "zod";
import { ApiError, clientIp, ok, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/repo";
import { refreshSession } from "@/lib/server/school";

const Input = z.object({ refreshToken: z.string().min(8).max(500) });

/** Exchanges an app refresh token for a fresh session. */
export const POST = route(async (req) => {
  if (!(await rateLimit(`school-refresh:ip:${clientIp(req)}`, 120, 15 * 60_000))) throw new ApiError(429, "rate_limited", "Juda ko‘p so‘rov.");
  const { refreshToken } = Input.parse(await readJson(req));
  return ok({ session: await refreshSession(refreshToken) });
});
