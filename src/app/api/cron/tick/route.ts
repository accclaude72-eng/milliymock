import { timingSafeEqual } from "node:crypto";
import { aiSweep, ensureQuiz } from "@/lib/server/classroom";
import { checkSheets } from "@/lib/server/ai-tests";
import { route } from "@/lib/server/http";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const maxDuration = 300;

/**
 * Every 15 minutes (GitHub Actions, .github/workflows/tick.yml): the hourly chemistry quiz and
 * AI answers to student questions a teacher has not answered within 2 hours.
 */
export const GET = route(async (req) => {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return new Response("cron not configured", { status: 503 });
  if (!same(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("forbidden", { status: 403 });
  const quiz = await ensureQuiz().catch((e) => ({ error: String(e) }));
  const answered = await aiSweep(4).catch(() => 0);
  const sheets = await checkSheets(4).catch(() => 0);
  return Response.json({ ok: true, quiz, answered, sheets });
});
