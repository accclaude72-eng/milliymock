import { z } from "zod";
import { buildExam, examMeta } from "@/lib/server/exam";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { requireStaff } from "@/lib/server/staff";

/** Subjects and topics available for printable exams. */
export const GET = route(async (req) => {
  await requireStaff(req, "tests");
  return ok(await examMeta());
});

const Input = z.object({
  groupId: z.string().uuid(),
  title: z.string().trim().min(1).max(140),
  subject: z.string().trim().min(1).max(60),
  topics: z.array(z.string().max(200)).max(50).default([]),
  count: z.number().int().min(5).max(100),
  variants: z.number().int().min(1).max(6),
});

/** Builds a printable exam (HTML the phone prints or saves as PDF) with the teacher's key page. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const s = await requireStaff(req, "tests");
  return ok(await buildExam(s, Input.parse(await readJson(req))));
});
