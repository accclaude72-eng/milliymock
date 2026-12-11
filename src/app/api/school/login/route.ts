import { z } from "zod";
import { ApiError, clientIp, ok, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/repo";
import { loginAssistant, loginParent, loginStudent, loginTeacher } from "@/lib/server/school";

const Input = z.object({ role: z.enum(["student", "parent", "teacher", "assistant"]), login: z.string().trim().min(3).max(120), password: z.string().min(1).max(200) });

/**
 * Sign-in for the Android apps and the web parent/teacher panels.
 * student/teacher → Supabase session; parent → read-only parent token (never the child's session).
 */
export const POST = route(async (req) => {
  const b = Input.parse(await readJson(req));
  const ip = clientIp(req);
  const okIp = await rateLimit(`school-login:ip:${ip}`, 40, 15 * 60_000);
  const okLogin = await rateLimit(`school-login:${b.role}:${b.login.toLowerCase()}`, 10, 15 * 60_000);
  if (!okIp || !okLogin) throw new ApiError(429, "rate_limited", "Juda ko‘p urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.");
  if (b.role === "parent") {
    const r = await loginParent(b.login, b.password);
    return ok({ role: "parent", parentToken: r.token, expiresAt: r.expiresAt, name: r.childName });
  }
  const r = b.role === "teacher" ? await loginTeacher(b.login, b.password) : b.role === "assistant" ? await loginAssistant(b.login, b.password) : await loginStudent(b.login, b.password);
  return ok({ role: b.role, session: r.session, name: r.name });
});
