-- ═══════════════════════════════════════════════════════════════════════════
-- Milliy Mock — Virtual laboratory access.
-- Additive only: one new table. No existing table or row is changed.
-- An administrator grants each student access to the chemistry, biology and
-- physics labs (optionally until a date). Writes go through the server (secret
-- key, admin only); a student may SELECT only their own row.
-- The "open the lab to everyone" switch is stored in the existing app_settings
-- table under the key 'lab.open' (server-only), so it needs no schema change.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.lab_access (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  chemistry   boolean not null default false,
  biology     boolean not null default false,
  physics     boolean not null default false,
  expires_at  timestamptz,
  note        text check (length(note) <= 300),
  granted_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists lab_access_updated_idx on public.lab_access (updated_at desc);

alter table public.lab_access enable row level security;

drop policy if exists "own lab access" on public.lab_access;
create policy "own lab access" on public.lab_access for select to authenticated using (user_id = (select auth.uid()));
