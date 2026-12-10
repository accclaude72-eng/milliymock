import { z } from "zod";
import { ApiError, assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/repo";
import { assertTeachesGroup, requireTeacher } from "@/lib/server/school";
import { askAgent, groupContext, type AgentNo } from "@/lib/server/school-live";
import { must, sb } from "@/lib/server/supabase";

export const maxDuration = 300;

const KINDS = {
  analyze: "Guruh natijalarini chuqur tahlil qil: kim o‘syapti, kim tushyapti, kimga alohida e’tibor kerak, umumiy xulosa va keyingi haftaga aniq reja.",
  feedback: "Har bir o‘quvchiga alohida 2–3 gaplik shaxsiy fikr va aniq maslahat yoz (o‘quvchi va ota-onaga yuborish mumkin bo‘lgan ohangda).",
  questions: "Ko‘rsatilgan mavzu bo‘yicha test savollari tuz: har birida A–D variantlar, to‘g‘ri javob va qisqa yechim.",
  lesson: "Ko‘rsatilgan mavzu bo‘yicha 45 daqiqalik dars rejasi tuz: maqsad, tushuntirish, misollar, mashqlar, uyga vazifa.",
  free: "O‘qituvchining topshirig‘ini bajar.",
} as const;

const Input = z.object({
  groupId: z.string().uuid().nullable().optional(),
  agent: z.enum(["1", "2", "both"]),
  kind: z.enum(Object.keys(KINDS) as [keyof typeof KINDS, ...(keyof typeof KINDS)[]]),
  text: z.string().trim().max(4000).default(""),
});

/** Teacher gives a task to the AI agents; with "both" the work is split between them and runs in parallel. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  const t = await requireTeacher(req);
  const b = Input.parse(await readJson(req));
  if (!(await rateLimit(`ai:${t.user_id}`, 40, 24 * 3600e3))) throw new ApiError(429, "rate_limited", "Bugungi AI topshiriqlar limiti tugadi (40 ta).");
  if ((b.kind === "questions" || b.kind === "lesson" || b.kind === "free") && !b.text) throw new ApiError(400, "need_text", "Topshiriq matnini (mavzu) yozing.");
  if ((b.kind === "analyze" || b.kind === "feedback") && !b.groupId) throw new ApiError(400, "need_group", "Guruhni tanlang.");
  const ctx = b.groupId ? (await assertTeachesGroup(t.user_id, b.groupId), await groupContext(b.groupId)) : null;
  const agents: AgentNo[] = b.agent === "both" ? [1, 2] : [Number(b.agent) as AgentNo];
  const base = `Topshiriq: ${KINDS[b.kind]}${b.text ? `\nO‘qituvchi izohi / mavzu: ${b.text}` : ""}${t.subject ? `\nFan: ${t.subject}` : ""}`;
  const parts = agents.map((n, i) => {
    if (agents.length === 1) return `${base}${ctx ? `\n\n${ctx.text}` : ""}`;
    // Parallel split: students (feedback) or questions are divided between the agents.
    if (b.kind === "feedback" && ctx) {
      const half = ctx.students.filter((_, j) => j % 2 === i);
      return `${base}\n\nFaqat shu o‘quvchilar uchun yoz:\n${half.map((s) => s.line).join("\n") || "—"}`;
    }
    if (b.kind === "questions") return `${base}\nSavollarning ${i === 0 ? "birinchi" : "ikkinchi"} yarmini tuz (raqamlashni ${i === 0 ? "1 dan" : "yarmidan keyingi raqamdan"} boshla).${ctx ? `\n\n${ctx.text}` : ""}`;
    return `${base}\n${i === 0 ? "Asosiy javobni ber." : "Muqobil yondashuv bilan boshqacha variant ber."}${ctx ? `\n\n${ctx.text}` : ""}`;
  });
  const rows = (must(
    await sb()
      .from("ai_tasks")
      .insert(agents.map((n) => ({ teacher_id: t.user_id, group_id: b.groupId ?? null, agent: n, kind: b.kind, prompt: (b.text || KINDS[b.kind]).slice(0, 6000), status: "running" as const, result: null })))
      .select("id, agent"),
    "ai insert",
  ) ?? []) as { id: string; agent: number }[];
  const results = await Promise.all(
    agents.map(async (n, i) => {
      const id = rows.find((r) => r.agent === n)!.id;
      try {
        const text = await askAgent(n, parts[i]);
        await sb().from("ai_tasks").update({ status: "done", result: text.slice(0, 60000), finished_at: new Date().toISOString() }).eq("id", id);
        return { id, agent: n, status: "done", result: text };
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Xatolik";
        await sb().from("ai_tasks").update({ status: "error", result: msg, finished_at: new Date().toISOString() }).eq("id", id);
        return { id, agent: n, status: "error", result: msg };
      }
    }),
  );
  return ok({ results });
});

/** The teacher's recent AI tasks. */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const rows = (must(await sb().from("ai_tasks").select("id, group_id, agent, kind, prompt, status, result, created_at").eq("teacher_id", t.user_id).order("created_at", { ascending: false }).limit(40), "ai tasks") ?? []) as {
    id: string; group_id: string | null; agent: number; kind: string; prompt: string; status: string; result: string | null; created_at: string;
  }[];
  const stale = Date.now() - 6 * 60_000;
  return ok({
    tasks: rows.map((r) => ({ id: r.id, groupId: r.group_id, agent: r.agent, kind: r.kind, prompt: r.prompt, status: r.status === "running" && Date.parse(r.created_at) < stale ? "error" : r.status, result: r.result, createdAt: r.created_at })),
  });
});
