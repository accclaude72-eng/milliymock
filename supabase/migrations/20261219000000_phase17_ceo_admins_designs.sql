-- Phase 17: CEO panel.
-- admin_accounts: admins the CEO generates (/admin2, /admin3 …) — scrypt hash of their code, the sections
--   they may open, and a token version the CEO bumps to end their sessions. Row n = 1 is optional: it lets
--   the CEO limit or switch off the original admin (whose code stays in ADMIN_CODE_HASH).
-- app_designs: the Android apps' design (palette, light/dark, header, corners) the CEO sets online.
-- Server-only (RLS on, no policies).
create table if not exists public.admin_accounts (
  n int primary key check (n between 1 and 99),
  name text not null check (char_length(name) between 1 and 60),
  perms text[] not null default '{}',
  code_hash text check (code_hash is null or code_hash like 'scrypt:%'),
  active boolean not null default true,
  token_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz,
  check (n = 1 or code_hash is not null)
);
alter table public.admin_accounts enable row level security;
revoke all on public.admin_accounts from anon, authenticated;

create table if not exists public.app_designs (
  app text primary key check (app in ('student', 'teacher', 'parent', 'assistant', 'admin', 'sms')),
  design jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.app_designs enable row level security;
revoke all on public.app_designs from anon, authenticated;
