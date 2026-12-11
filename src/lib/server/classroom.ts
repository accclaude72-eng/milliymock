import "server-only";
import { randomBytes } from "node:crypto";
import { dayStreak, parseQuiz, quizPoints, quizPrompt, slotOf } from "@/lib/chem-quiz";
import { ApiError } from "@/lib/server/http";
import { todayUz } from "@/lib/server/plans";
import { pushTo } from "@/lib/server/push";
import { audit, rateLimit } from "@/lib/server/repo";
import { assertTeachesGroup, fullName, profilesOf, type TeacherRow } from "@/lib/server/school";
import { askAgent } from "@/lib/server/school-live";
import { readUrl } from "@/lib/server/storage";
import { must, sb } from "@/lib/server/supabase";
import { loginsOf } from "@/lib/server/accounts";
import { smsParents } from "@/lib/server/sms";

/* ============================================================ attendance */

const dayOk = (day: string) => {
  const today = todayUz();
  const diff = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000;
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && diff >= 0 && diff <= 7;
};

/** Every student of the group with today's mark (null = not marked yet). */
export async function groupAttendance(t: TeacherRow, groupId: string, day = todayUz()) {
  await assertTeachesGroup(t.user_id, groupId);
  const mem = (must(await sb().from("group_students").select("user_id").eq("group_id", groupId), "members") ?? []) as { user_id: string }[];
  const ids = mem.map((m) => m.user_id);
  const [profiles, logins, marks] = await Promise.all([
    profilesOf(ids),
    loginsOf(ids),
    ids.length ? sb().from("attendance").select("student_id, present").eq("group_id", groupId).eq("day", day) : Promise.resolve({ data: [], error: null }),
  ]);
  const byId = new Map(((must(marks, "attendance") ?? []) as { student_id: string; present: boolean }[]).map((r) => [r.student_id, r.present]));
  const rows = ids
    .map((id) => {
      const p = profiles.get(id);
      return { studentId: id, name: p ? fullName(p) : "O‘quvchi", login: logins.get(id) ?? null, present: byId.has(id) ? byId.get(id)! : null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { day, rows, present: rows.filter((r) => r.present === true).length, absent: rows.filter((r) => r.present === false).length };
}

/**
 * Saves marks. A student newly marked absent → their parent's phone gets an instant alert
 * (and an inbox note). Switching back to "came" removes that alert.
 */
export async function markAttendance(t: TeacherRow, groupId: string, day: string, marks: { studentId: string; present: boolean }[], actor = `teacher:${t.user_id}`) {
  if (!dayOk(day)) throw new ApiError(400, "bad_day", "Faqat bugun yoki oxirgi 7 kun uchun yo‘qlama qilish mumkin.");
  const g = await assertTeachesGroup(t.user_id, groupId);
  const mem = new Set(((must(await sb().from("group_students").select("user_id").eq("group_id", groupId), "members") ?? []) as { user_id: string }[]).map((m) => m.user_id));
  const valid = marks.filter((m) => mem.has(m.studentId));
  if (!valid.length) return { saved: 0, alerted: 0 };
  const before = new Map(
    ((must(await sb().from("attendance").select("student_id, present").eq("group_id", groupId).eq("day", day).in("student_id", valid.map((m) => m.studentId)), "attendance before") ?? []) as {
      student_id: string;
      present: boolean;
    }[]).map((r) => [r.student_id, r.present]),
  );
  must(
    await sb().from("attendance").upsert(
      valid.map((m) => ({ group_id: groupId, student_id: m.studentId, day, present: m.present, teacher_id: t.user_id, marked_at: new Date().toISOString() })),
      { onConflict: "group_id,student_id,day" },
    ),
    "attendance save",
  );
  const ref = `att:${groupId}:${day}`;
  const newlyAbsent = valid.filter((m) => !m.present && before.get(m.studentId) !== false).map((m) => m.studentId);
  const nowPresent = valid.filter((m) => m.present && before.get(m.studentId) === false).map((m) => m.studentId);
  let alerted = 0;
  if (newlyAbsent.length) {
    const profiles = await profilesOf(newlyAbsent);
    const rows = newlyAbsent.map((id) => {
      const name = profiles.get(id)?.firstName ?? "Farzandingiz";
      return {
        user_id: id,
        kind: "attendance",
        ref,
        title: `⚠️ ${name} bugun darsga kelmadi`.slice(0, 160),
        body: `${g.name} · ${day}\nO‘qituvchi: ${t.first_name} ${t.last_name}${t.phone ? ` (${t.phone})` : ""}.\nIltimos, sababini o‘qituvchiga bildiring.`,
      };
    });
    // (app_inbox's unique index is partial, so no upsert: skip students already alerted today.)
    const had = new Set(((must(await sb().from("app_inbox").select("user_id").eq("ref", ref).in("user_id", newlyAbsent), "absence had") ?? []) as { user_id: string }[]).map((r) => r.user_id));
    const fresh = rows.filter((r) => !had.has(r.user_id));
    const saved = (fresh.length ? (must(await sb().from("app_inbox").insert(fresh).select("id, user_id, title, body"), "absence inbox") ?? []) : []) as {
      id: string;
      user_id: string;
      title: string;
      body: string;
    }[];
    // Parents' phones only — instantly.
    await Promise.all(saved.map((r) => pushTo([r.user_id], { type: "inbox", id: r.id, title: r.title, body: r.body.slice(0, 300) }, ["parent"])));
    alerted = saved.length;
    // Also an SMS from the centre's phone to parents whose number is known (works without a smartphone).
    const absentIds = saved.map((r) => r.user_id);
    if (absentIds.length) {
      const [y, m, d] = day.split("-");
      await smsParents(absentIds, "absent", () => ({ guruh: g.name, sana: `${d}.${m}.${y}`, ustoz: `${t.first_name} ${t.last_name}`, ustoz_tel: t.phone ?? "" }), actor).catch((e) => console.error("[sms] absent", e));
    }
  }
  if (nowPresent.length) {
    await sb().from("app_inbox").delete().eq("ref", ref).in("user_id", nowPresent);
    const profiles = await profilesOf(nowPresent);
    await Promise.all(nowPresent.map((id) => pushTo([id], { type: "note", id: `fix:${groupId}:${day}:${id}`, title: `✅ ${profiles.get(id)?.firstName ?? "Farzandingiz"} darsda (tuzatildi)`, body: `${g.name} · ${day}` }, ["parent"])));
  }
  await audit("attendance.mark", `groups/${groupId}`, { day, n: valid.length, absent: newlyAbsent.length }, actor);
  return { saved: valid.length, alerted };
}

/** A student's last 30 days of attendance (student and parent dashboards). */
export async function attendanceOf(uid: string) {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const rows = (must(await sb().from("attendance").select("group_id, day, present").eq("student_id", uid).gte("day", since).order("day", { ascending: false }).limit(60), "attendance of") ?? []) as {
    group_id: string;
    day: string;
    present: boolean;
  }[];
  const present = rows.filter((r) => r.present).length;
  return { present, absent: rows.length - present, rate: rows.length ? Math.round((present / rows.length) * 100) : null, recent: rows.slice(0, 14).map((r) => ({ day: r.day, present: r.present })) };
}

/* ============================================================ messages */

export async function recordMessage(t: TeacherRow, groupId: string, ref: string, body: string, recipients: number) {
  await sb().from("teacher_messages").insert({ teacher_id: t.user_id, group_id: groupId, ref, body, recipients });
}

export async function messageHistory(t: TeacherRow, groupId?: string) {
  let q = sb().from("teacher_messages").select("id, group_id, body, recipients, created_at").eq("teacher_id", t.user_id).order("created_at", { ascending: false }).limit(100);
  if (groupId) q = q.eq("group_id", groupId);
  const rows = (must(await q, "messages") ?? []) as { id: string; group_id: string; body: string; recipients: number; created_at: string }[];
  const gids = [...new Set(rows.map((r) => r.group_id))];
  const groups = gids.length ? ((must(await sb().from("school_groups").select("id, name").in("id", gids), "groups") ?? []) as { id: string; name: string }[]) : [];
  const names = new Map(groups.map((g) => [g.id, g.name]));
  return rows.map((r) => ({ id: r.id, groupId: r.group_id, groupName: names.get(r.group_id) ?? "", text: r.body, recipients: r.recipients, createdAt: r.created_at }));
}

/** Deletes a message the teacher sent: from the history and from every student's/parent's inbox. */
export async function deleteMessage(t: TeacherRow, id: string) {
  const m = must(await sb().from("teacher_messages").select("id, ref, teacher_id").eq("id", id).maybeSingle(), "message") as { id: string; ref: string; teacher_id: string } | null;
  if (!m || m.teacher_id !== t.user_id) throw new ApiError(404, "not_found", "Xabar topilmadi.");
  const gone = (must(await sb().from("app_inbox").delete().eq("ref", m.ref).select("user_id"), "inbox delete") ?? []) as { user_id: string }[];
  must(await sb().from("teacher_messages").delete().eq("id", id), "message delete");
  if (gone.length) await pushTo(gone.map((g) => g.user_id), { type: "sync" });
  await audit("school.group_message_delete", `messages/${id}`, { n: gone.length }, `teacher:${t.user_id}`);
  return { removed: gone.length };
}

/* ============================================================ student questions */

export const QUESTION_BUCKET = "questions";
const AI_AFTER_MS = 2 * 3600_000;

export async function questionUploadUrl(uid: string, mime: string, size: number) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) throw new ApiError(400, "bad_type", "Faqat rasm (JPG, PNG, WEBP) yuklash mumkin.");
  if (size > 10 * 1024 * 1024) throw new ApiError(413, "too_large", "Rasm 10 MB dan oshmasin.");
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const path = `${uid}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  const { data, error } = await sb().storage.from(QUESTION_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new ApiError(500, "storage_error", "Rasm yuklash uchun ruxsat olinmadi.");
  return { path: data.path, uploadUrl: data.signedUrl };
}

export async function askTeacher(uid: string, groupId: string, body: string, imagePath: string | null) {
  if (!(await rateLimit(`ask:${uid}`, 20, 864e5))) throw new ApiError(429, "rate_limited", "Bugun 20 ta savol yubordingiz. Ertaga davom eting.");
  if (imagePath && !imagePath.startsWith(`${uid}/`)) throw new ApiError(400, "bad_image", "Rasm topilmadi.");
  const member = must(await sb().from("group_students").select("group_id").eq("group_id", groupId).eq("user_id", uid).maybeSingle(), "member");
  if (!member) throw new ApiError(404, "not_found", "Guruh topilmadi.");
  const g = must(await sb().from("school_groups").select("teacher_id").eq("id", groupId).maybeSingle(), "group") as { teacher_id: string | null } | null;
  if (!g?.teacher_id) throw new ApiError(409, "no_teacher", "Bu guruhga o‘qituvchi biriktirilmagan.");
  const q = must(await sb().from("student_questions").insert({ student_id: uid, group_id: groupId, teacher_id: g.teacher_id, body, image_path: imagePath }).select("id").single(), "question") as { id: string };
  return { id: q.id };
}

interface QRow {
  id: string;
  student_id: string;
  group_id: string;
  teacher_id: string | null;
  body: string;
  image_path: string | null;
  status: "open" | "answered" | "ai";
  answer: string | null;
  created_at: string;
  answered_at: string | null;
}

async function shapeQuestions(rows: QRow[], withNames: boolean) {
  const imgs = await Promise.all(rows.map((r) => (r.image_path ? readUrl(QUESTION_BUCKET, r.image_path, 60).catch(() => null) : Promise.resolve(null))));
  const gids = [...new Set(rows.map((r) => r.group_id))];
  const groups = gids.length ? ((must(await sb().from("school_groups").select("id, name").in("id", gids), "groups") ?? []) as { id: string; name: string }[]) : [];
  const gn = new Map(groups.map((g) => [g.id, g.name]));
  const profiles = withNames ? await profilesOf([...new Set(rows.map((r) => r.student_id))]) : new Map();
  return rows.map((r, i) => ({
    id: r.id,
    groupId: r.group_id,
    groupName: gn.get(r.group_id) ?? "",
    studentName: withNames ? (profiles.get(r.student_id) ? fullName(profiles.get(r.student_id)!) : "O‘quvchi") : undefined,
    text: r.body,
    imageUrl: imgs[i],
    status: r.status,
    answer: r.answer,
    createdAt: r.created_at,
    answeredAt: r.answered_at,
    aiAt: r.status === "open" ? new Date(Date.parse(r.created_at) + AI_AFTER_MS).toISOString() : null,
  }));
}

export async function myQuestions(uid: string) {
  const rows = (must(await sb().from("student_questions").select("*").eq("student_id", uid).order("created_at", { ascending: false }).limit(40), "questions") ?? []) as QRow[];
  return shapeQuestions(rows, false);
}

export async function teacherQuestions(t: TeacherRow) {
  const rows = (must(await sb().from("student_questions").select("*").eq("teacher_id", t.user_id).order("created_at", { ascending: false }).limit(80), "questions") ?? []) as QRow[];
  rows.sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1));
  return shapeQuestions(rows, true);
}

async function notifyAnswer(r: Pick<QRow, "id" | "student_id">, title: string, body: string) {
  await sb().from("app_inbox").delete().eq("user_id", r.student_id).eq("ref", `ans:${r.id}`);
  const ins = must(await sb().from("app_inbox").insert({ user_id: r.student_id, kind: "answer", ref: `ans:${r.id}`, title, body: body.slice(0, 4000) }).select("id").single(), "answer inbox") as { id: string };
  await pushTo([r.student_id], { type: "inbox", id: ins.id, title, body: body.slice(0, 300) }, ["student"]);
}

export async function answerQuestion(t: TeacherRow, id: string, answer: string) {
  const r = must(await sb().from("student_questions").select("*").eq("id", id).maybeSingle(), "question") as QRow | null;
  if (!r || r.teacher_id !== t.user_id) throw new ApiError(404, "not_found", "Savol topilmadi.");
  const text = r.status === "ai" && r.answer ? `${answer}\n\n— AI yechimi (avvalroq) —\n${r.answer}`.slice(0, 12000) : answer;
  must(await sb().from("student_questions").update({ status: "answered", answer: text, answered_at: new Date().toISOString() }).eq("id", id), "answer");
  await notifyAnswer(r, `💬 ${t.first_name} ustoz savolingizga javob berdi`, answer);
  return { ok: true };
}

export async function deleteQuestion(uid: string, id: string) {
  const r = must(await sb().from("student_questions").select("id, student_id, image_path").eq("id", id).maybeSingle(), "question") as { id: string; student_id: string; image_path: string | null } | null;
  if (!r || r.student_id !== uid) throw new ApiError(404, "not_found", "Savol topilmadi.");
  must(await sb().from("student_questions").delete().eq("id", id), "question delete");
  if (r.image_path) await sb().storage.from(QUESTION_BUCKET).remove([r.image_path]);
  return { ok: true };
}

/** Questions a teacher has not answered within 2 hours → the AI agent solves them. */
export async function aiSweep(max = 3): Promise<number> {
  const cutoff = new Date(Date.now() - AI_AFTER_MS).toISOString();
  const stale = new Date(Date.now() - 15 * 60_000).toISOString();
  const rows = (must(
    await sb().from("student_questions").select("*").eq("status", "open").lt("created_at", cutoff).or(`ai_started_at.is.null,ai_started_at.lt."${stale}"`).order("created_at").limit(max),
    "overdue questions",
  ) ?? []) as QRow[];
  let done = 0;
  for (const r of rows) {
    // Claim it so parallel sweeps don't answer twice.
    const claim = (must(await sb().from("student_questions").update({ ai_started_at: new Date().toISOString() }).eq("id", r.id).eq("status", "open").or(`ai_started_at.is.null,ai_started_at.lt."${stale}"`).select("id"), "claim") ?? []) as unknown[];
    if (!claim.length) continue;
    try {
      const img = r.image_path ? await readUrl(QUESTION_BUCKET, r.image_path, 60).catch(() => null) : null;
      const ans = await askAgent(
        2,
        `O‘quvchi o‘qituvchisiga savol yubordi, o‘qituvchi 2 soat ichida javob bera olmadi. Sen yordam ber: savolni bosqichma-bosqich ishlab ko‘rsat, yakuniy javobni aniq yoz, oxirida o‘xshash masala uchun 1 ta maslahat ber. Rasm bo‘lsa — undagi masalani o‘qib yech.\n\nO‘quvchi savoli: ${r.body}${img ? `\nRasm: ${img}` : ""}`,
        150_000,
        img ? [img] : [],
      );
      const upd = (must(await sb().from("student_questions").update({ status: "ai", answer: ans.slice(0, 12000), answered_at: new Date().toISOString() }).eq("id", r.id).eq("status", "open").select("id"), "ai answer") ?? []) as unknown[];
      if (upd.length) {
        await notifyAnswer(r, "🤖 AI yordamchi savolingizni yechib berdi", ans);
        done++;
      }
    } catch (e) {
      console.error("[questions] ai", e);
    }
  }
  return done;
}

/* ============================================================ hourly chemistry quiz */

interface QuizRow {
  id: string;
  slot: string;
  idx: number;
  topic: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

/** Makes sure the current hour has its 5 questions (one generator at a time). */
export async function ensureQuiz(now = Date.now()): Promise<{ slot: string; created: number }> {
  const slot = slotOf(now);
  const have = (must(await sb().from("chem_quiz").select("id").eq("slot", slot).limit(1), "quiz check") ?? []) as unknown[];
  if (have.length) return { slot, created: 0 };
  if (!(await rateLimit(`chemgen:${slot}`, 1, 10 * 60_000))) return { slot, created: 0 };
  const items = parseQuiz(await askAgent(1, quizPrompt(slot), 180_000));
  if (items.length < 3) return { slot, created: 0 };
  const ins = await sb()
    .from("chem_quiz")
    .upsert(items.map((q, i) => ({ slot, idx: i + 1, topic: q.topic, question: q.question, options: q.options, answer: q.answer, explanation: q.explanation })), { onConflict: "slot,idx", ignoreDuplicates: true })
    .select("id");
  return { slot, created: (must(ins, "quiz insert") ?? []).length };
}

const firstName = (n: string) => n.split(" ")[0] ?? n;

/** The newest quiz with the user's answers; the right option is revealed only after answering. */
export async function quizFor(uid: string) {
  const latest = (must(await sb().from("chem_quiz").select("slot").order("slot", { ascending: false }).limit(1), "quiz latest") ?? []) as { slot: string }[];
  const slot = latest[0]?.slot ?? null;
  const qs = slot ? ((must(await sb().from("chem_quiz").select("*").eq("slot", slot).order("idx"), "quiz") ?? []) as QuizRow[]) : [];
  const mine = qs.length
    ? ((must(await sb().from("chem_answers").select("question_id, choice, correct").eq("user_id", uid).in("question_id", qs.map((q) => q.id)), "my answers") ?? []) as { question_id: string; choice: number; correct: boolean }[])
    : [];
  const ans = new Map(mine.map((a) => [a.question_id, a]));
  return {
    slot,
    nextAt: new Date(Date.parse(slotOf()) + 3600_000).toISOString(),
    questions: qs.map((q) => {
      const a = ans.get(q.id);
      return { id: q.id, idx: q.idx, topic: q.topic, question: q.question, options: q.options, choice: a?.choice ?? null, correct: a ? a.correct : null, answer: a ? q.answer : null, explanation: a ? q.explanation : null };
    }),
    stats: await quizStats(uid),
  };
}

export async function quizStats(uid: string) {
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const rows = (must(await sb().from("chem_answers").select("correct, answered_at, chem_quiz(slot)").eq("user_id", uid).gte("answered_at", since).limit(5000), "my stats") ?? []) as unknown as {
    correct: boolean;
    answered_at: string;
    chem_quiz: { slot: string } | null;
  }[];
  const uzDay = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 10);
  const today = todayUz();
  const todayRows = rows.filter((r) => uzDay(r.answered_at) === today);
  return {
    points: quizPoints(rows.map((r) => ({ slot: r.chem_quiz?.slot ?? "", correct: r.correct }))),
    answered: rows.length,
    accuracy: rows.length ? Math.round((rows.filter((r) => r.correct).length / rows.length) * 100) : null,
    today: todayRows.filter((r) => r.correct).length,
    streak: dayStreak([...new Set(rows.map((r) => uzDay(r.answered_at)))], today),
    leaders: await weekLeaders(),
  };
}

/** Top 10 of the last 7 days (first names only). */
export async function weekLeaders() {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const rows = (must(await sb().from("chem_answers").select("user_id, correct").gte("answered_at", since).eq("correct", true).limit(20000), "leaders") ?? []) as { user_id: string }[];
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.user_id, (by.get(r.user_id) ?? 0) + 10);
  const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const profiles = await profilesOf(top.map(([id]) => id));
  return top.map(([id, pts], i) => {
    const p = profiles.get(id);
    return { rank: i + 1, name: p ? `${firstName(p.firstName || "O‘quvchi")} ${(p.lastName || "").slice(0, 1)}.`.trim() : "O‘quvchi", points: pts };
  });
}

export async function answerQuiz(uid: string, questionId: string, choice: number) {
  const q = must(await sb().from("chem_quiz").select("*").eq("id", questionId).maybeSingle(), "question") as QuizRow | null;
  if (!q) throw new ApiError(404, "not_found", "Savol topilmadi.");
  const correct = q.answer === choice;
  const ins = await sb().from("chem_answers").insert({ question_id: q.id, user_id: uid, choice, correct });
  if (ins.error?.code === "23505") {
    const prev = must(await sb().from("chem_answers").select("choice, correct").eq("question_id", q.id).eq("user_id", uid).maybeSingle(), "prev") as { choice: number; correct: boolean };
    return { correct: prev.correct, choice: prev.choice, answer: q.answer, explanation: q.explanation, again: true };
  }
  must(ins, "answer insert");
  return { correct, choice, answer: q.answer, explanation: q.explanation, again: false };
}

/** Group view for the teacher: who answered the quizzes this week and how well. */
export async function groupQuizBoard(t: TeacherRow, groupId: string) {
  await assertTeachesGroup(t.user_id, groupId);
  const ids = ((must(await sb().from("group_students").select("user_id").eq("group_id", groupId), "members") ?? []) as { user_id: string }[]).map((m) => m.user_id);
  if (!ids.length) return [];
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const rows = (must(await sb().from("chem_answers").select("user_id, correct").in("user_id", ids).gte("answered_at", since).limit(20000), "group answers") ?? []) as { user_id: string; correct: boolean }[];
  const profiles = await profilesOf(ids);
  return ids
    .map((id) => {
      const mine = rows.filter((r) => r.user_id === id);
      const ok = mine.filter((r) => r.correct).length;
      const p = profiles.get(id);
      return { studentId: id, name: p ? fullName(p) : "O‘quvchi", answered: mine.length, correct: ok, accuracy: mine.length ? Math.round((ok / mine.length) * 100) : null };
    })
    .sort((a, b) => b.correct - a.correct);
}
