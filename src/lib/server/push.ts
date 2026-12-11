import "server-only";
import { createSign } from "node:crypto";
import { sb } from "@/lib/server/supabase";

/**
 * Firebase Cloud Messaging (HTTP v1) without extra dependencies.
 * Needs FIREBASE_SERVICE_ACCOUNT (the service-account JSON, raw or base64) in the environment; without it pushes are skipped.
 */
interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let account: ServiceAccount | null | undefined;
let cached: { token: string; exp: number } | null = null;

function sa(): ServiceAccount | null {
  if (account !== undefined) return account;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return (account = null);
  try {
    const j = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as ServiceAccount;
    account = j.project_id && j.client_email && j.private_key ? j : null;
  } catch {
    account = null;
  }
  return account;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

async function accessToken(a: ServiceAccount): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: a.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(a.private_key).toString("base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }),
  });
  if (!r.ok) throw new Error(`fcm auth ${r.status}`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

export interface PushMessage {
  /** Shown as a notification. Omit both for a silent "sync" message. */
  title?: string;
  body?: string;
  /** "inbox" | "sync" | ... — apps decide what to do. */
  type: string;
  id?: string;
}

/** Sends to every registered phone of these users (students and the parents of those students). Never throws. */
export async function pushTo(userIds: string[], m: PushMessage, apps?: ("student" | "parent")[]): Promise<number> {
  const a = sa();
  if (!a || !userIds.length) return 0;
  try {
    let q = sb().from("push_tokens").select("token").in("user_id", [...new Set(userIds)]);
    if (apps?.length) q = q.in("app", apps);
    const { data, error } = await q;
    if (error || !data?.length) return 0;
    const auth = await accessToken(a);
    const dead: string[] = [];
    let sent = 0;
    const tokens = (data as { token: string }[]).map((t) => t.token);
    for (let i = 0; i < tokens.length; i += 50) {
      await Promise.all(
        tokens.slice(i, i + 50).map(async (token) => {
          const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
            method: "POST",
            headers: { authorization: `Bearer ${auth}`, "content-type": "application/json" },
            body: JSON.stringify({
              message: {
                token,
                // Data-only + high priority: the app's own service wakes up and shows it, even when the app is closed.
                data: { type: m.type, id: m.id ?? "", title: m.title ?? "", body: m.body ?? "" },
                android: { priority: "HIGH", ttl: "86400s" },
              },
            }),
          }).catch(() => null);
          if (r?.ok) sent++;
          else if (r && (r.status === 404 || r.status === 400)) dead.push(token);
        }),
      );
    }
    if (dead.length) await sb().from("push_tokens").delete().in("token", dead);
    return sent;
  } catch (e) {
    console.error("[push] failed", e);
    return 0;
  }
}

/** Students of a group (their parents' phones are registered under the same ids). */
export async function groupStudentIds(groupId: string): Promise<string[]> {
  const { data } = await sb().from("group_students").select("user_id").eq("group_id", groupId);
  return ((data ?? []) as { user_id: string }[]).map((r) => r.user_id);
}
