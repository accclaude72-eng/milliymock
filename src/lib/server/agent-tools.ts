import "server-only";
import * as attemptsList from "@/app/api/admin/attempts/route";
import * as attemptOne from "@/app/api/admin/attempts/[id]/route";
import * as attemptPublish from "@/app/api/admin/attempts/[id]/publish/route";
import * as attemptReview from "@/app/api/admin/attempts/[id]/review/route";
import * as auditList from "@/app/api/admin/audit/route";
import * as formatsList from "@/app/api/admin/formats/route";
import * as formatOne from "@/app/api/admin/formats/[id]/route";
import * as materialsList from "@/app/api/admin/materials/route";
import * as materialOne from "@/app/api/admin/materials/[id]/route";
import * as paymentSettings from "@/app/api/admin/payment-settings/route";
import * as payments from "@/app/api/admin/payments/route";
import * as siteTheme from "@/app/api/admin/site-theme/route";
import * as stats from "@/app/api/admin/stats/route";
import * as subjectsList from "@/app/api/admin/subjects/route";
import * as subjectOne from "@/app/api/admin/subjects/[code]/route";
import * as usersList from "@/app/api/admin/users/route";
import * as certificates from "@/app/api/admin/certificates/route";
import * as challengesList from "@/app/api/admin/challenges/route";
import * as challengeOne from "@/app/api/admin/challenges/[id]/route";
import * as discussions from "@/app/api/admin/discussions/route";
import * as flashcardsList from "@/app/api/admin/flashcards/route";
import * as flashcardOne from "@/app/api/admin/flashcards/[id]/route";
import * as gamification from "@/app/api/admin/gamification/route";
import * as adminGroups from "@/app/api/admin/groups/route";
import * as labAccess from "@/app/api/admin/lab-access/route";
import * as overview from "@/app/api/admin/overview/route";
import * as questionBank from "@/app/api/admin/question-bank/route";
import * as sms from "@/app/api/admin/sms/route";
import * as social from "@/app/api/admin/social/route";
import * as staff from "@/app/api/admin/staff/route";
import * as adminStudents from "@/app/api/admin/students/route";
import * as teachers from "@/app/api/admin/teachers/route";
import * as telegram from "@/app/api/admin/telegram/route";
import * as adminTitul from "@/app/api/admin/titul/route";
import * as videosList from "@/app/api/admin/videos/route";
import * as videoOne from "@/app/api/admin/videos/[id]/route";
import * as tHome from "@/app/api/school/teacher/route";
import * as tAiTests from "@/app/api/school/teacher/ai-tests/route";
import * as tAi from "@/app/api/school/teacher/ai/route";
import * as tAssistants from "@/app/api/school/teacher/assistants/route";
import * as tAttendance from "@/app/api/school/teacher/attendance/route";
import * as tGroup from "@/app/api/school/teacher/group/route";
import * as tGroups from "@/app/api/school/teacher/groups/route";
import * as tLessons from "@/app/api/school/teacher/lessons/route";
import * as tMessage from "@/app/api/school/teacher/message/route";
import * as tMessages from "@/app/api/school/teacher/messages/route";
import * as tQuestions from "@/app/api/school/teacher/questions/route";
import * as tQuiz from "@/app/api/school/teacher/quiz/route";
import * as tResults from "@/app/api/school/teacher/results/route";
import * as tReviews from "@/app/api/school/teacher/reviews/route";
import * as tSchedule from "@/app/api/school/teacher/schedule/route";
import * as tSms from "@/app/api/school/teacher/sms/route";
import * as tStudents from "@/app/api/school/teacher/students/route";
import * as tTests from "@/app/api/school/teacher/tests/route";
import * as tTitul from "@/app/api/school/teacher/titul/route";
import * as tTopics from "@/app/api/school/teacher/topics/route";
import * as tTracker from "@/app/api/school/teacher/tracker/route";
import * as userOne from "@/app/api/admin/users/[uid]/route";

/*
 * The agent's "hands": every admin API the panel itself uses, plus every teacher API (run as a chosen
 * teacher with `?asTeacher=<userId>`), called in-process with the current admin's session — so the
 * agent goes through exactly the same validation, audit logging and business rules as a human admin.
 * Not reachable: DB/storage directly, secrets, login/logout, upload tokens, the agent endpoints.
 * Deletes, passwords/accounts, real SMS and money wait for the admin's confirmation in the panel.
 */
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Mod = Partial<Record<Method, unknown>>;

interface Tool {
  pattern: string;
  mod: Mod;
  /** Methods that must wait for a human admin's confirmation in the panel. */
  confirm?: Method[];
  /** POST/PATCH `action` values that must wait for confirmation (passwords, SMS, account changes…). */
  confirmActions?: string[];
  doc: string;
}

const TOOLS: Tool[] = [
  { pattern: "/api/admin/stats", mod: stats, doc: "GET — umumiy statistika (foydalanuvchilar, urinishlar, tekshiruv navbati, oxirgi audit)." },
  { pattern: "/api/admin/materials", mod: materialsList, doc: "GET — barcha test materiallari (id, title, status, subjectCode, price…)." },
  {
    pattern: "/api/admin/materials/:id",
    mod: materialOne,
    confirm: ["DELETE"],
    doc: 'GET — material + kalit. PATCH {meta?:{title,description,revealAnswers,attemptLimit,price}, status?:"draft"|"published"|"archived", key?} — narx (so‘m, 0 = bepul), e’lon qilish, arxivlash. meta yuborilsa title, description, revealAnswers, attemptLimit ham bo‘lishi shart (avval GET qiling). DELETE — o‘chirish (TASDIQ talab qilinadi).',
  },
  { pattern: "/api/admin/attempts", mod: attemptsList, doc: "GET ?status=&subject=&materialId= — urinishlar ro‘yxati (status: in_progress|submitted|pending_review|graded|published)." },
  { pattern: "/api/admin/attempts/:id", mod: attemptOne, doc: "GET — bitta urinish (javoblar, baholash, fayllar)." },
  {
    pattern: "/api/admin/attempts/:id/review",
    mod: attemptReview,
    doc: 'POST {o1?:{"12":"correct"|"incorrect"}, o2?:{"36":{criteria:[{id,score,comment}],comment}}} — shubhali javob va yozma ishlarni baholash.',
  },
  { pattern: "/api/admin/attempts/:id/publish", mod: attemptPublish, doc: 'POST {action:"publish"|"unpublish"} — natijani e’lon qilish.' },
  { pattern: "/api/admin/users", mod: usersList, doc: "GET ?q=&status=active|suspended — nomzodlar ro‘yxati." },
  { pattern: "/api/admin/users/:uid", mod: userOne, confirm: ["PATCH"], doc: 'GET — nomzod va urinishlari. PATCH {action:"suspend"|"activate"|"reset_password"} (TASDIQ talab qilinadi).' },
  { pattern: "/api/admin/formats", mod: formatsList, doc: "GET — imtihon formatlari. POST — format versiyasini nusxalash." },
  { pattern: "/api/admin/formats/:id", mod: formatOne, doc: "PATCH — formatni tahrirlash (to‘liq obyekt; avval GET /api/admin/formats)." },
  { pattern: "/api/admin/subjects", mod: subjectsList, doc: "POST — yangi fan qo‘shish." },
  { pattern: "/api/admin/subjects/:code", mod: subjectOne, doc: "PATCH {name,description,order,activeFormatId,archived} — fanni tahrirlash." },
  { pattern: "/api/admin/audit", mod: auditList, doc: "GET — oxirgi 300 ta audit yozuvi." },
  { pattern: "/api/admin/site-theme", mod: siteTheme, doc: 'GET — joriy dizayn. PUT {theme:"default"|"aurora"|"samarqand"|"minimal"|"terminal"|"konfet"} — sayt dizaynini almashtirish.' },
  { pattern: "/api/admin/payments", mod: payments, confirm: ["POST"], doc: 'GET — to‘lov so‘rovlari (status pending|approved|rejected). POST {uid,materialId,decision:"approved"|"rejected"} (TASDIQ talab qilinadi — pul bilan bog‘liq).' },
  { pattern: "/api/admin/payment-settings", mod: paymentSettings, confirm: ["PUT"], doc: "GET — karta rekvizitlari. PUT {cardNumber,cardHolder,instructions} (TASDIQ talab qilinadi)." },
  { pattern: "/api/admin/overview", mod: overview, doc: "GET — markaz bo‘yicha umumiy ko‘rinish (guruhlar, o‘quvchilar, o‘qituvchilar, ilovalar faolligi)." },
  { pattern: "/api/admin/staff", mod: staff, doc: "GET — o‘qituvchilar va assistentlar faoliyati jurnali (CEO nazorati)." },
  { pattern: "/api/admin/teachers", mod: teachers, confirm: ["POST"], doc: 'GET — o‘qituvchilar (userId, login, ism, fan, faol). POST {action:"create"|"update"|"reset"|"toggle", …} — o‘qituvchi yaratish/tahrirlash/parol/faollik (TASDIQ).' },
  { pattern: "/api/admin/groups", mod: adminGroups, confirmActions: ["delete", "remove"], doc: 'GET — barcha guruhlar va o‘quvchilar. POST {action:"create"|"update"|"delete"|"add"|"remove", …} — guruhlar (delete/remove TASDIQ).' },
  { pattern: "/api/admin/students", mod: adminStudents, confirm: ["POST"], doc: 'POST {action:"create"|"reset", …} — o‘quvchi hisobi yaratish yoki parolini tiklash (TASDIQ).' },
  { pattern: "/api/admin/titul", mod: adminTitul, confirmActions: ["release", "progress", "deleteSheet"], doc: 'GET — guruhlar va titul testlar soni; ?groupId= — guruh testlari; ?id= — test tafsiloti; ?id=&rasch=1 — Rasch. POST {action:"create"|"key"|"solution"|"sheet"|"deleteSheet"|"release"|"progress", …} (release/progress — ota-onalarga SMS, TASDIQ).' },
  { pattern: "/api/admin/sms", mod: sms, confirm: ["POST"], doc: 'GET — SMS shablonlari, navbat, qurilmalar. POST {action:"template"|"device"|"deleteDevice"|"retry"|"test", …} (TASDIQ).' },
  { pattern: "/api/admin/question-bank", mod: questionBank, doc: "GET — savollar banki. POST — savol(lar) qo‘shish/tahrirlash." },
  { pattern: "/api/admin/certificates", mod: certificates, doc: "GET — sertifikatlar. POST — sertifikat berish/sozlash." },
  { pattern: "/api/admin/challenges", mod: challengesList, doc: "GET — challengelar. POST — yangi challenge." },
  { pattern: "/api/admin/challenges/:id", mod: challengeOne, doc: "PATCH — challenge’ni tahrirlash." },
  { pattern: "/api/admin/discussions", mod: discussions, doc: 'GET — muhokamalar va shikoyatlar. POST {action:"dismiss", …}.' },
  { pattern: "/api/admin/flashcards", mod: flashcardsList, doc: "GET — flashcard to‘plamlari. POST — yangi to‘plam." },
  { pattern: "/api/admin/flashcards/:id", mod: flashcardOne, confirmActions: ["delete_card"], doc: 'GET — to‘plam. POST {action:"add"|"update"|"status"|"delete_card", …}.' },
  { pattern: "/api/admin/gamification", mod: gamification, doc: 'GET — ball/daraja qoidalari. POST {action:"rules"|"visibility", …}.' },
  { pattern: "/api/admin/lab-access", mod: labAccess, doc: "GET — laboratoriyaga ruxsatlar. POST — ruxsat berish/olish." },
  { pattern: "/api/admin/social", mod: social, doc: "GET — battle va xonalar. POST — boshqarish." },
  { pattern: "/api/admin/videos", mod: videosList, doc: "GET — video darslar. POST — video qo‘shish." },
  { pattern: "/api/admin/videos/:id", mod: videoOne, doc: 'POST {action:"status"|"update", …}.' },
  { pattern: "/api/admin/telegram", mod: telegram, confirm: ["POST"], doc: "GET — Telegram bot holati. POST — bot sozlamalari (TASDIQ)." },
  // ---- every teacher section (admin: add ?asTeacher=<userId from GET /api/admin/teachers>)
  { pattern: "/api/school/teacher", mod: tHome, doc: "GET — o‘qituvchi bosh sahifasi: guruhlari, o‘quvchilari." },
  { pattern: "/api/school/teacher/group", mod: tGroup, doc: "GET ?groupId= — guruh tafsiloti." },
  { pattern: "/api/school/teacher/groups", mod: tGroups, confirmActions: ["remove"], doc: 'POST {action:"create"|"rename"|"add"|"remove", …} — guruh yaratish, o‘quvchi qo‘shish (remove TASDIQ).' },
  { pattern: "/api/school/teacher/students", mod: tStudents, confirmActions: ["reset"], doc: 'POST {action:"create"|"reset"|"contacts"|"getContacts", …} — o‘quvchi qo‘shish, kontaktlar (reset TASDIQ).' },
  { pattern: "/api/school/teacher/attendance", mod: tAttendance, doc: "GET ?groupId=&date= — yo‘qlama. POST — yo‘qlamani saqlash." },
  { pattern: "/api/school/teacher/topics", mod: tTopics, confirmActions: ["delete", "sms"], doc: 'GET ?groupId= — mavzular va o‘zlashtirish. POST {action:"create"|"delete"|"sms", …} (delete/sms TASDIQ).' },
  { pattern: "/api/school/teacher/ai-tests", mod: tAiTests, confirmActions: ["sms"], doc: 'GET ?groupId= — AI testlar. POST {action:"create", groupId, title, keys:["ABCD…"] (1–10 variant, savollar soni cheklanmagan)} | {action:"sms", testId} (TASDIQ).' },
  { pattern: "/api/school/teacher/titul", mod: tTitul, confirmActions: ["release", "progress", "deleteSheet"], doc: "GET/POST — titul testlar (admin uchun /api/admin/titul qulayroq)." },
  { pattern: "/api/school/teacher/results", mod: tResults, doc: "POST — haftalik natija kiritish. DELETE — o‘chirish (TASDIQ)." },
  { pattern: "/api/school/teacher/tests", mod: tTests, doc: "GET ?groupId= — rejalashtirilgan test sanalari. POST {groupId,title,startsAt}. DELETE (TASDIQ)." },
  { pattern: "/api/school/teacher/schedule", mod: tSchedule, doc: "GET — dars jadvali va eslatmalar. POST — qo‘shish. DELETE (TASDIQ)." },
  { pattern: "/api/school/teacher/lessons", mod: tLessons, doc: "POST — dars materiali (test, video, fayl, havola, matn) joylash. DELETE (TASDIQ)." },
  { pattern: "/api/school/teacher/reviews", mod: tReviews, doc: "POST — o‘quvchi topshirig‘ini tekshirish/baholash. DELETE (TASDIQ)." },
  { pattern: "/api/school/teacher/messages", mod: tMessages, confirmActions: ["delete"], doc: 'GET ?groupId= — guruh xabarlari. POST — xabar yuborish; {action:"delete"} (TASDIQ).' },
  { pattern: "/api/school/teacher/message", mod: tMessage, doc: "POST — o‘quvchi/ota-onaga ilova ichida xabar (push)." },
  { pattern: "/api/school/teacher/sms", mod: tSms, confirm: ["POST"], doc: "GET ?groupId= — SMS tarixi. POST — ota-onalarga SMS (TASDIQ, pulli)." },
  { pattern: "/api/school/teacher/questions", mod: tQuestions, doc: "GET — o‘quvchilarning rasmli savollari. POST {id, answer} — javob berish." },
  { pattern: "/api/school/teacher/assistants", mod: tAssistants, confirm: ["POST"], doc: 'GET — assistentlar. POST {action:"create"|"update"|"reset", …} (TASDIQ).' },
  { pattern: "/api/school/teacher/quiz", mod: tQuiz, doc: "GET ?groupId= — Chaqmoq (jonli viktorina) holati." },
  { pattern: "/api/school/teacher/tracker", mod: tTracker, doc: "GET — o‘quvchilar ilovaga qachon kirgani." },
  { pattern: "/api/school/teacher/ai", mod: tAi, doc: 'POST {groupId?, agent:"1"|"2"|"both", kind:"analyze"|"feedback"|"questions"|"lesson"|"free", text} — guruh tahlili, savollar tuzish, dars rejasi. GET — natijalar.' },
];

export const TOOL_DOCS = TOOLS.map((t) => `${t.pattern} — ${t.doc}`).join("\n");

/** The teacher's own agents: only their own sections (no admin APIs, no AI-agent route itself). */
const TEACHER_TOOLS = TOOLS.filter((t) => t.pattern.startsWith("/api/school/teacher") && t.pattern !== "/api/school/teacher/ai" && t.pattern !== "/api/school/teacher/assistants");
export const TEACHER_TOOL_DOCS = TEACHER_TOOLS.map((t) => `${t.pattern} — ${t.doc.replace(" (admin uchun /api/admin/titul qulayroq)", "")}`).join("\n");
export type Scope = "admin" | "teacher";
const toolsOf = (scope: Scope) => (scope === "teacher" ? TEACHER_TOOLS : TOOLS);

export interface AgentAction {
  method: Method;
  path: string;
  body?: unknown;
  reason?: string;
}

function match(path: string, scope: Scope = "admin"): { tool: Tool; params: Record<string, string> } | null {
  const clean = path.split("?")[0].replace(/\/+$/, "");
  for (const tool of toolsOf(scope)) {
    const a = tool.pattern.split("/");
    const b = clean.split("/");
    if (a.length !== b.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < a.length; i++) {
      if (a[i].startsWith(":")) {
        if (!/^[a-zA-Z0-9_-]{1,64}$/.test(b[i])) ok = false;
        else params[a[i].slice(1)] = b[i];
      } else if (a[i] !== b[i]) ok = false;
    }
    if (ok) return { tool, params };
  }
  return null;
}

/** Checks an action without running it. */
export function classify(a: AgentAction, scope: Scope = "admin"): { ok: true; needsConfirm: boolean } | { ok: false; error: string } {
  const METHODS = ["GET", "POST", "PATCH", "PUT", "DELETE"];
  if (!a || typeof a.path !== "string" || !METHODS.includes(a.method)) return { ok: false, error: "method/path noto‘g‘ri" };
  if (a.path.length > 300) return { ok: false, error: "path juda uzun" };
  if (scope === "teacher" && /[?&]asTeacher=/.test(a.path)) return { ok: false, error: "asTeacher ishlatib bo‘lmaydi" };
  const m = match(a.path, scope);
  if (!m) return { ok: false, error: `ruxsat etilmagan yo‘l: ${a.path}` };
  if (typeof m.tool.mod[a.method] !== "function") return { ok: false, error: `${a.method} bu yo‘lda yo‘q` };
  const act = a.body && typeof a.body === "object" ? String((a.body as { action?: unknown }).action ?? "") : "";
  return { ok: true, needsConfirm: a.method === "DELETE" || !!m.tool.confirm?.includes(a.method) || (!!act && !!m.tool.confirmActions?.includes(act)) };
}

/** Runs an (already classified) action through the real admin route handler. */
export async function runAction(a: AgentAction, origin: string, scope: Scope = "admin", auth?: string): Promise<{ status: number; data: unknown }> {
  const m = match(a.path, scope);
  if (!m) return { status: 400, data: { error: "ruxsat etilmagan yo‘l" } };
  const handler = m.tool.mod[a.method] as Handler;
  const hasBody = a.method !== "GET" && a.method !== "DELETE" && a.body !== undefined;
  const req = new Request(new URL(a.path, origin), {
    method: a.method,
    headers: { ...(hasBody ? { "Content-Type": "application/json" } : {}), ...(auth ? { Authorization: auth } : {}) },
    body: hasBody ? JSON.stringify(a.body) : undefined,
  });
  const res = await handler(req, { params: Promise.resolve(m.params) });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data };
}
