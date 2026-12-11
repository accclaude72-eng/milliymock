import { after } from "next/server";
import { z } from "zod";
import { aiSweep, askTeacher, deleteQuestion, myQuestions, questionUploadUrl } from "@/lib/server/classroom";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { requireCandidate } from "@/lib/server/user-auth";

export const maxDuration = 300;

/** The student's questions to their teachers, with answers (teacher's or, after 2 hours, the AI's). */
export const GET = route(async (req) => {
  const { user } = await requireCandidate(req);
  after(() => aiSweep(2).catch(() => 0));
  return ok({ questions: await myQuestions(user.uid) });
});

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("upload"), mime: z.string().max(60), size: z.number().int().positive() }),
  z.object({ action: z.literal("ask"), groupId: z.string().uuid(), text: z.string().trim().min(1).max(2000), imagePath: z.string().max(400).nullable().optional() }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireCandidate(req);
  const b = Input.parse(await readJson(req));
  if (b.action === "upload") return ok(await questionUploadUrl(user.uid, b.mime, b.size));
  if (b.action === "delete") return ok(await deleteQuestion(user.uid, b.id));
  return ok(await askTeacher(user.uid, b.groupId, b.text, b.imagePath ?? null));
});
