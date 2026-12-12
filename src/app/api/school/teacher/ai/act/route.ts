import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/repo";
import { requireTeacher } from "@/lib/server/school";
import { resolveTeacherPending, runTeacherAgent, teacherPending, teacherRuns } from "@/lib/server/teacher-agent";

/**
 * The teacher's AI agents doing work on the site (in the teacher's own name, own groups only).
 * GET → recent runs and actions waiting for confirmation. POST {task, agent} → run. PATCH {id, decision}.
 */
export const maxDuration = 300;

export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const [runs, pending] = await Promise.all([teacherRuns(t), teacherPending(t)]);
  return ok({ runs, pending });
});

const Run = z.object({ task: z.string().trim().min(3).max(4000), agent: z.enum(["1", "2"]).default("1") });

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const auth = req.headers.get("authorization");
  if (!auth) throw new ApiError(401, "unauthenticated", "Avval tizimga kiring.");
  const b = Run.parse(await readJson(req));
  if (!(await rateLimit(`tagent:${t.user_id}`, 30, 24 * 3600e3))) throw new ApiError(429, "rate_limited", "Bugungi AI amallar limiti tugadi (30 ta).");
  return ok(await runTeacherAgent(t, Number(b.agent) as 1 | 2, b.task, new URL(req.url).origin, auth));
});

const Decide = z.object({ id: z.string().regex(/^[0-9a-f]{12}$/), decision: z.enum(["confirm", "decline"]) });

export const PATCH = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const auth = req.headers.get("authorization");
  if (!auth) throw new ApiError(401, "unauthenticated", "Avval tizimga kiring.");
  const b = Decide.parse(await readJson(req));
  return ok(await resolveTeacherPending(t, b.id, b.decision, new URL(req.url).origin, auth));
});
