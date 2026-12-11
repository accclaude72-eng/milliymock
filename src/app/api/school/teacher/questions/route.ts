import { after } from "next/server";
import { z } from "zod";
import { aiSweep, answerQuestion, teacherQuestions } from "@/lib/server/classroom";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/school";

export const maxDuration = 300;

/** Students' questions to this teacher (open ones first). Overdue ones are handed to the AI in the background. */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  after(() => aiSweep(2).catch(() => 0));
  return ok({ questions: await teacherQuestions(t) });
});

const Input = z.object({ id: z.string().uuid(), answer: z.string().trim().min(1).max(6000) });

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  return ok(await answerQuestion(t, b.id, b.answer));
});
