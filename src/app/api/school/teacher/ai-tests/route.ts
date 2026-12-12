import { after } from "next/server";
import { z } from "zod";
import { checkSheets, createTest, listTests, sheetUploadUrl, smsTestResults, submitSheet, testDetail } from "@/lib/server/ai-tests";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { requireStaff } from "@/lib/server/staff";
import { parseKey } from "@/lib/sheet-check";

export const maxDuration = 300;
const uuid = /^[0-9a-f-]{36}$/i;

/** ?groupId= → the group's AI tests; ?id= → one test with every student's sheet and result. */
export const GET = route(async (req) => {
  const s = await requireStaff(req, "tests");
  const u = new URL(req.url).searchParams;
  const id = u.get("id");
  if (id && uuid.test(id)) {
    after(() => checkSheets(3).catch(() => 0));
    return ok(await testDetail(s, id));
  }
  const g = u.get("groupId") ?? "";
  if (!uuid.test(g)) throw new ApiError(400, "invalid_input", "Guruh ko‘rsatilmagan.");
  return ok({ tests: await listTests(s, g) });
});

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), groupId: z.string().uuid(), title: z.string().trim().min(1).max(140), topicId: z.string().uuid().nullable().optional(), keys: z.array(z.string().max(100000)).min(1).max(10) }),
  z.object({ action: z.literal("upload"), testId: z.string().uuid(), studentId: z.string().uuid() }),
  z.object({ action: z.literal("submit"), testId: z.string().uuid(), studentId: z.string().uuid(), path: z.string().max(400) }),
  z.object({ action: z.literal("sms"), testId: z.string().uuid() }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  const b = Input.parse(await readJson(req));
  const s = await requireStaff(req, b.action === "sms" ? "sms" : "tests");
  if (b.action === "create") return ok(await createTest(s, b.groupId, b.title, b.topicId ?? null, b.keys.map(parseKey)));
  if (b.action === "upload") return ok(await sheetUploadUrl(s, b.testId, b.studentId));
  if (b.action === "sms") return ok(await smsTestResults(s, b.testId));
  const r = await submitSheet(s, b.testId, b.studentId, b.path);
  after(() => checkSheets(2).catch(() => 0));
  return ok(r);
});
