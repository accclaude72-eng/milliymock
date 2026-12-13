-- Phase 16: "Ustoz kabineti" cloud — what the original USTOZ program shared between teacher and student.
-- natija = results published to a student's cabinet, savol = wrong questions with solutions,
-- mashq = "re-solved" marks written by the student, chat = teacher ↔ student / group messages,
-- link = the program's student (sid) ↔ the platform student account.
-- Server-only (RLS on, no policies): every read and write goes through API routes that check who may see what.
create table if not exists public.kabinet_cloud (
  teacher_id uuid not null references public.teachers(user_id) on delete cascade,
  col text not null check (col in ('natija', 'savol', 'mashq', 'chat', 'link')),
  doc_id text not null check (char_length(doc_id) between 1 and 160),
  student_id uuid references auth.users(id) on delete set null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (teacher_id, col, doc_id)
);
create index if not exists kabinet_cloud_student on public.kabinet_cloud (student_id, col) where student_id is not null;
create index if not exists kabinet_cloud_recent on public.kabinet_cloud (teacher_id, col, updated_at desc);
alter table public.kabinet_cloud enable row level security;
revoke all on public.kabinet_cloud from anon, authenticated;
