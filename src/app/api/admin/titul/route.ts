import { z } from "zod";
import { requireAdmin } from "@/lib/server/admin-session";
import { must, sb } from "@/lib/server/supabase";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { adminOverview, adminStaffForGroup, adminStaffForTest, createTitul, deleteSheet, listTituls, raschPreview, releaseTitul, saveSheet, setKey, setSolution, shareProgress, sheetUpload, titulDetail } from "@/lib/server/titul";

/**
 * Admin (CEO) full control over answer-sheet tests in every group: the same actions as the teacher
 * (build, keys, scan, review, solutions, Rasch, release, progress share), logged as "admin".
 */
export const maxDuration = 120;
const uuid = /^[0-9a-f-]{36}$/i;

export const GET = route(async (req) => {
  await requireAdmin();
  const u = new URL(req.url).searchParams;
  const id = u.get("id");
  if (id && uuid.test(id)) {
    const s = await adminStaffForTest(id);
    return ok(u.get("rasch") ? await raschPreview(s, id) : await titulDetail(s, id));
  }
  const tp = u.get("topicsOf");
  if (tp && uuid.test(tp)) return ok({ topics: (must(await sb().from("group_topics").select("id, title").eq("group_id", tp).order("planned_on", { nullsFirst: false }), "topics") ?? []) as { id: string; title: string }[] });
  const g = u.get("groupId");
  if (g) {
    if (!uuid.test(g)) throw new ApiError(400, "invalid_input", "Guruh noto‘g‘ri.");
    return ok({ tests: await listTituls(await adminStaffForGroup(g), g) });
  }
  return ok({ groups: await adminOverview() });
});

const Sec = z.object({ ty: z.enum(["C", "M", "F", "S", "W"]), n: z.number(), o: z.string().max(10).optional(), k: z.number().optional(), p: z.number().optional(), m: z.array(z.number()).max(500).optional(), h: z.boolean().optional(), t: z.string().max(60).optional() });
const Ans = z.string().regex(/^([A-H]|[TFNY]|-|\*|\?)$/);
const Input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    groupId: z.string().uuid(),
    extraGroups: z.array(z.string().uuid()).max(20).default([]),
    title: z.string().trim().min(1).max(140),
    topicId: z.string().uuid().nullable().optional(),
    kind: z.enum(["topic", "daily", "weekly"]),
    rmode: z.enum(["oddiy", "ikkala", "rasch"]),
    heldOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    spec: z.object({ secs: z.array(Sec).min(1).max(60), nv: z.number().int().min(1).max(10), lang: z.enum(["uz", "en"]).optional() }),
  }),
  z.object({ action: z.literal("key"), id: z.string().uuid(), variant: z.number().int().min(1).max(10), key: z.string().max(2000) }),
  z.object({ action: z.literal("solution"), id: z.string().uuid(), variant: z.number().int().min(1).max(10), text: z.string().max(20000) }),
  z.object({ action: z.literal("upload"), id: z.string().uuid(), studentId: z.string().uuid() }),
  z.object({
    action: z.literal("sheet"),
    id: z.string().uuid(),
    studentId: z.string().uuid(),
    variant: z.number().int().min(1).max(10),
    answers: z.array(Ans).max(10000),
    written: z.record(z.string(), z.number().min(0).max(99).nullable()).default({}),
    flags: z.array(z.string().max(120)).max(300).default([]),
    overrides: z.record(z.string().regex(/^\d{1,3}$/), z.boolean()).default({}),
    imagePath: z.string().max(400).nullable().optional(),
    confirm: z.boolean(),
  }),
  z.object({ action: z.literal("deleteSheet"), id: z.string().uuid(), studentId: z.string().uuid() }),
  z.object({ action: z.literal("release"), id: z.string().uuid() }),
  z.object({ action: z.literal("progress"), groupId: z.string().uuid() }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireAdmin();
  const b = Input.parse(await readJson(req));
  if (b.action === "create") return ok(await createTitul(await adminStaffForGroup(b.groupId), { groupId: b.groupId, extraGroups: b.extraGroups, title: b.title, topicId: b.topicId ?? null, kind: b.kind, rmode: b.rmode, heldOn: b.heldOn ?? null, spec: b.spec }));
  if (b.action === "progress") return ok(await shareProgress(await adminStaffForGroup(b.groupId), b.groupId));
  const s = await adminStaffForTest(b.id);
  switch (b.action) {
    case "key":
      return ok(await setKey(s, b.id, b.variant, b.key));
    case "solution":
      return ok(await setSolution(s, b.id, b.variant, b.text));
    case "upload":
      return ok(await sheetUpload(s, b.id, b.studentId));
    case "sheet":
      return ok(await saveSheet(s, b.id, { studentId: b.studentId, variant: b.variant, answers: b.answers, written: b.written, flags: b.flags, overrides: b.overrides, imagePath: b.imagePath ?? null, confirm: b.confirm }));
    case "deleteSheet":
      return ok(await deleteSheet(s, b.id, b.studentId));
    case "release":
      return ok(await releaseTitul(s, b.id));
  }
});
