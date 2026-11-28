import { requireAdmin } from "@/lib/server/admin-session";
import { assertSameOrigin, ok, readJson, route } from "@/lib/server/http";
import { GrantInput, OpenInput, readOpenLabs, writeOpenLabs, type AccessRow } from "@/lib/server/lab-access";
import { audit } from "@/lib/server/repo";
import { T, must, sb } from "@/lib/server/supabase";
import type { Profile } from "@/lib/types";

/** Students with their lab grants, plus the open-for-everyone switches. */
export const GET = route(async (req) => {
  await requireAdmin();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();
  const [profiles, grants, open] = await Promise.all([
    sb().from(T.profiles).select("id, doc").order("created_ms", { ascending: false }).limit(3000),
    sb().from("lab_access").select("*").limit(5000),
    readOpenLabs(),
  ]);
  const byUser = new Map(((must(grants, "lab grants") ?? []) as AccessRow[]).map((g) => [g.user_id, g]));
  let users = ((must(profiles, "profiles") ?? []) as { id: string; doc: Profile }[]).map((r) => ({ id: r.id, p: r.doc }));
  if (q)
    users = users.filter(({ p }) =>
      [p.firstName, p.lastName, `${p.firstName} ${p.lastName}`, p.email, p.candidateId, p.phone, p.institution].filter(Boolean).some((x) => String(x).toLowerCase().includes(q)),
    );
  return ok({
    open,
    students: users.slice(0, 300).map(({ id, p }) => {
      const g = byUser.get(id);
      return {
        userId: id,
        name: `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() || p.email,
        candidateId: p.candidateId,
        email: p.email,
        institution: p.institution ?? null,
        status: p.status,
        chemistry: g?.chemistry ?? false,
        biology: g?.biology ?? false,
        physics: g?.physics ?? false,
        expiresAt: g?.expires_at ?? null,
        note: g?.note ?? null,
        updatedAt: g?.updated_at ?? null,
      };
    }),
    granted: byUser.size,
  });
});

/** action "grant": set one student's labs; action "open": open/close labs for everyone. */
export const POST = route(async (req) => {
  assertSameOrigin(req);
  await requireAdmin();
  const body = (await readJson(req)) as { action?: string };
  if (body.action === "open") {
    const f = OpenInput.parse(body);
    await writeOpenLabs(f);
    await audit("lab.open", "lab", f);
    return ok({ open: f });
  }
  const g = GrantInput.parse(body);
  const none = !g.chemistry && !g.biology && !g.physics;
  if (none) {
    must(await sb().from("lab_access").delete().eq("user_id", g.userId), "lab revoke");
  } else {
    must(
      await sb()
        .from("lab_access")
        .upsert({ user_id: g.userId, chemistry: g.chemistry, biology: g.biology, physics: g.physics, expires_at: g.expiresAt ?? null, note: g.note ?? null, updated_at: new Date().toISOString() }),
      "lab grant",
    );
  }
  await audit(none ? "lab.revoke" : "lab.grant", `users/${g.userId}`, { chemistry: g.chemistry, biology: g.biology, physics: g.physics, expiresAt: g.expiresAt ?? null });
  return ok({ ok: true });
});
