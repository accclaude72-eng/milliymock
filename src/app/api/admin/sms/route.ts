import { z } from "zod";
import { requireAdmin } from "@/lib/server/admin-session";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/repo";
import { enqueue, saveTemplate, smsOverview } from "@/lib/server/sms";
import { must, sb } from "@/lib/server/supabase";
import { SMS_KEYS, normalizePhone, renderSms } from "@/lib/sms";
import { ApiError } from "@/lib/server/http";

/** CEO: SMS templates, the gateway phones and the last 200 messages. */
export const GET = route(async () => {
  await requireAdmin();
  return ok(await smsOverview());
});

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("template"), key: z.enum(SMS_KEYS), body: z.string().trim().min(1).max(480) }),
  z.object({ action: z.literal("device"), id: z.string().uuid(), active: z.boolean() }),
  z.object({ action: z.literal("deleteDevice"), id: z.string().uuid() }),
  z.object({ action: z.literal("retry") }),
  z.object({ action: z.literal("test"), phone: z.string().max(30), text: z.string().trim().min(1).max(300) }),
]);

export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireAdmin();
  const b = Input.parse(await readJson(req));
  if (b.action === "template") await saveTemplate(b.key, b.body);
  else if (b.action === "device") {
    must(await sb().from("sms_devices").update({ active: b.active }).eq("id", b.id), "device");
    await audit(b.active ? "sms.device_on" : "sms.device_off", `sms/devices/${b.id}`);
  } else if (b.action === "deleteDevice") {
    must(await sb().from("sms_devices").delete().eq("id", b.id), "device delete");
    await audit("sms.device_delete", `sms/devices/${b.id}`);
  } else if (b.action === "retry") {
    must(await sb().from("sms_outbox").update({ status: "queued", attempts: 0, error: null }).eq("status", "failed"), "retry");
  } else {
    const phone = normalizePhone(b.phone);
    if (!phone) throw new ApiError(400, "bad_phone", "Telefon raqami noto‘g‘ri.");
    await enqueue([{ phone, body: renderSms(b.text, {}), kind: "custom" }], "admin");
  }
  return ok({ ok: true });
});
