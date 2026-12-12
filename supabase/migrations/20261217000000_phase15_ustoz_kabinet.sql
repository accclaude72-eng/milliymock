-- Phase 15: "Ustoz kabineti" — the original USTOZ program inside the teacher app.
-- One data document per teacher (their assistants share it). Server-only: RLS on, no policies.
create table if not exists public.teacher_kabinet (
  teacher_id uuid primary key references public.teachers(user_id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.teacher_kabinet enable row level security;

-- The program itself (contains book answer keys): private bucket, handed out only by signed URL to signed-in staff.
insert into storage.buckets (id, name, public) values ('kabinet', 'kabinet', false) on conflict (id) do nothing;
