import "server-only";
import { randomInt } from "node:crypto";
import { type ExamQ, makeVariants, renderPaper } from "@/lib/exam-paper";
import { ApiError } from "@/lib/server/http";
import { todayUz } from "@/lib/server/plans";
import { type BankRow, revealMap } from "@/lib/server/question-bank";
import { audit } from "@/lib/server/repo";
import { type Staff, staffGroup } from "@/lib/server/staff";
import { must, sb } from "@/lib/server/supabase";

/*
 * Printable exams from the real question bank. Only questions from materials whose answers are
 * already revealed to students are used, so a printed key never leaks a live mock exam's answers.
 */

type Lite = Pick<BankRow, "id" | "material_id" | "subject_code" | "topic" | "type">;

async function usable(subject?: string): Promise<Lite[]> {
  let q = sb().from("question_bank").select("id, material_id, subject_code, topic, type").eq("active", true);
  if (subject) q = q.eq("subject_code", subject);
  const rows = (must(await q.limit(20000), "bank") ?? []) as Lite[];
  const reveal = await revealMap(rows.map((r) => r.material_id));
  return rows.filter((r) => reveal.get(r.material_id)?.reveal);
}

/** Subjects and topics the teacher can build an exam from, with how many questions each has. */
export async function examMeta() {
  const rows = await usable();
  const subj = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const m = subj.get(r.subject_code) ?? new Map<string, number>();
    const t = r.topic?.trim() || "Aralash";
    m.set(t, (m.get(t) ?? 0) + 1);
    subj.set(r.subject_code, m);
  }
  return {
    subjects: [...subj].map(([code, m]) => ({
      code,
      total: [...m.values()].reduce((a, b) => a + b, 0),
      topics: [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    })),
  };
}

export interface ExamReq {
  groupId: string;
  title: string;
  subject: string;
  topics: string[];
  count: number;
  variants: number;
}

export async function buildExam(s: Staff, b: ExamReq) {
  const g = await staffGroup(s, b.groupId);
  const pool = (await usable(b.subject)).filter((r) => !b.topics.length || b.topics.includes(r.topic?.trim() || "Aralash"));
  if (!pool.length) throw new ApiError(404, "empty", "Bu mavzu bo‘yicha bazada savol yo‘q.");
  // Random sample without replacement.
  const ids = pool.map((r) => r.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const pick = ids.slice(0, Math.min(b.count, ids.length));
  const full = (must(await sb().from("question_bank").select("id, type, stem_html, options, correct, material_id, n").in("id", pick), "bank rows") ?? []) as (Pick<BankRow, "id" | "type" | "stem_html" | "options" | "correct" | "material_id" | "n">)[];
  const byId = new Map(full.map((r) => [r.id, r]));
  const qs: ExamQ[] = pick.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r).map((r) => ({ id: r.id, type: r.type, stem: r.stem_html, options: r.options ?? [], correct: r.correct }));
  const variants = makeVariants(qs, b.variants, randomInt(1, 2 ** 31));
  const html = renderPaper({ centre: "BEST ACADEMY", title: b.title, group: g.name, teacher: `${s.teacher.first_name} ${s.teacher.last_name}`, date: todayUz() }, variants);
  await audit("school.exam_pdf", `groups/${g.id}`, { subject: b.subject, count: qs.length, variants: b.variants }, s.actor);
  return { html, questions: qs.length, available: pool.length, variants: b.variants };
}
