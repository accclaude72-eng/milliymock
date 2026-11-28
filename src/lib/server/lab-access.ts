import "server-only";
import { z } from "zod";
import { must, sb } from "./supabase";

/*
 * Virtual-lab access. Each lab is closed unless the admin either opened it for everyone
 * (app_settings 'lab.open') or granted it to the student (lab_access row, optional expiry).
 */

export const LABS = ["chemistry", "biology", "physics"] as const;
export type LabId = (typeof LABS)[number];
export type LabFlags = Record<LabId, boolean>;

export const NONE: LabFlags = { chemistry: false, biology: false, physics: false };

export async function readOpenLabs(): Promise<LabFlags> {
  const r = must(await sb().from("app_settings").select("value").eq("key", "lab.open").maybeSingle(), "lab open");
  const v = (r?.value ?? {}) as Partial<LabFlags>;
  return { chemistry: !!v.chemistry, biology: !!v.biology, physics: !!v.physics };
}

export async function writeOpenLabs(flags: LabFlags) {
  must(await sb().from("app_settings").upsert({ key: "lab.open", value: flags, updated_at: new Date().toISOString() }), "lab open write");
}

export interface AccessRow {
  user_id: string;
  chemistry: boolean;
  biology: boolean;
  physics: boolean;
  expires_at: string | null;
  note: string | null;
  granted_at: string;
  updated_at: string;
}

export function activeFlags(row: AccessRow | null, now = Date.now()): LabFlags {
  if (!row) return NONE;
  if (row.expires_at && Date.parse(row.expires_at) < now) return NONE;
  return { chemistry: row.chemistry, biology: row.biology, physics: row.physics };
}

/** Effective access for one student: open-for-all OR personal grant. */
export async function accessFor(userId: string): Promise<{ labs: LabFlags; open: LabFlags; grant: AccessRow | null }> {
  const [open, row] = await Promise.all([readOpenLabs(), sb().from("lab_access").select("*").eq("user_id", userId).maybeSingle()]);
  const grant = must(row, "lab access") as AccessRow | null;
  const own = activeFlags(grant);
  const labs = Object.fromEntries(LABS.map((l) => [l, open[l] || own[l]])) as LabFlags;
  return { labs, open, grant };
}

export const GrantInput = z.object({
  userId: z.string().uuid(),
  chemistry: z.boolean(),
  biology: z.boolean(),
  physics: z.boolean(),
  expiresAt: z.string().datetime().nullable().optional(),
  note: z.string().max(300).nullable().optional(),
});

export const OpenInput = z.object({ chemistry: z.boolean(), biology: z.boolean(), physics: z.boolean() });
