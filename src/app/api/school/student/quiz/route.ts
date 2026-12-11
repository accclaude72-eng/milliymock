import { after } from "next/server";
import { z } from "zod";
import { answerQuiz, ensureQuiz, quizFor } from "@/lib/server/classroom";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/repo";
import { requireCandidate } from "@/lib/server/user-auth";

export const maxDuration = 300;

/** "Kimyo chaqmoq": the newest 5 AI questions of the hour, the student's points, streak and the weekly top 10. */
export const GET = route(async (req) => {
  const { user } = await requireCandidate(req);
  after(() => ensureQuiz().catch((e) => console.error("[quiz] generate", e)));
  return ok(await quizFor(user.uid));
});

const Input = z.object({ questionId: z.string().uuid(), choice: z.number().int().min(0).max(3) });

/** One answer per question; the right option and explanation come back only now. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireCandidate(req);
  if (!(await rateLimit(`quiz:${user.uid}`, 300, 3600_000))) throw new ApiError(429, "rate_limited", "Juda tez. Birozdan so‘ng davom eting.");
  const b = Input.parse(await readJson(req));
  return ok(await answerQuiz(user.uid, b.questionId, b.choice));
});
