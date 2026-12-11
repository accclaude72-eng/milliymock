import { groupQuizBoard, weekLeaders } from "@/lib/server/classroom";
import { ApiError, ok, route } from "@/lib/server/http";
import { requireTeacher } from "@/lib/server/school";

/** Hourly chemistry quiz: how the teacher's group did this week, plus the overall top 10. */
export const GET = route(async (req) => {
  const t = await requireTeacher(req);
  const id = new URL(req.url).searchParams.get("groupId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "invalid_input", "Guruh ko‘rsatilmagan.");
  const [board, leaders] = await Promise.all([groupQuizBoard(t, id), weekLeaders()]);
  return ok({ board, leaders });
});
