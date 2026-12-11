-- Phase 12: short generated logins, daily attendance, teacher message history,
-- student questions to teachers (AI answers after 2 hours) and the hourly chemistry quiz.
-- Everything is written by the server (service role); signed-in users only READ their own rows.

-- ───────────────────────────────────────────────────────────── short logins
-- One table for every generated login (students AND teachers): the primary key makes a
-- clash between any two accounts impossible. Teacher logins start with "t.", student logins never do.
create table if not exists public.app_logins (
  login      text primary key check (login ~ '^[a-z0-9.]{4,24}$'),
  user_id    uuid not null unique references auth.users (id) on delete cascade,
  role       text not null check (role in ('student', 'teacher')),
  created_by text check (char_length(created_by) <= 80),
  created_at timestamptz not null default now(),
  constraint app_logins_prefix_chk check ((role = 'teacher') = (login like 't.%'))
);
alter table public.app_logins enable row level security;
drop policy if exists "own login" on public.app_logins;
create policy "own login" on public.app_logins for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────────────────────────────────────────── attendance
create table if not exists public.attendance (
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  day        date not null,
  present    boolean not null,
  teacher_id uuid references public.teachers (user_id) on delete set null,
  marked_at  timestamptz not null default now(),
  primary key (group_id, student_id, day)
);
create index if not exists attendance_student_idx on public.attendance (student_id, day desc);
alter table public.attendance enable row level security;
drop policy if exists "own attendance or teacher" on public.attendance;
create policy "own attendance or teacher" on public.attendance for select to authenticated
  using (student_id = (select auth.uid()) or public.is_group_teacher(group_id));

-- New inbox kinds: absence alerts and answers to a student's question.
alter table public.app_inbox drop constraint if exists app_inbox_kind_check;
alter table public.app_inbox add constraint app_inbox_kind_check
  check (kind in ('progress_up', 'progress_down', 'test', 'note', 'attendance', 'answer'));

-- ───────────────────────────────────────────────────────────── message history
-- What a teacher sent to a group; deleting a row also removes it from every inbox (same ref).
create table if not exists public.teacher_messages (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (user_id) on delete cascade,
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  ref        text not null unique check (char_length(ref) <= 120),
  body       text not null check (char_length(body) between 1 and 1000),
  recipients integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists teacher_messages_teacher_idx on public.teacher_messages (teacher_id, created_at desc);
alter table public.teacher_messages enable row level security;
drop policy if exists "own messages" on public.teacher_messages;
create policy "own messages" on public.teacher_messages for select to authenticated using (teacher_id = (select auth.uid()));

-- ───────────────────────────────────────────────────────────── student questions
create table if not exists public.student_questions (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references auth.users (id) on delete cascade,
  group_id     uuid not null references public.school_groups (id) on delete cascade,
  teacher_id   uuid references public.teachers (user_id) on delete set null,
  body         text not null check (char_length(body) between 1 and 2000),
  image_path   text check (char_length(image_path) <= 400),
  status       text not null default 'open' check (status in ('open', 'answered', 'ai')),
  answer       text check (char_length(answer) <= 12000),
  ai_started_at timestamptz,
  created_at   timestamptz not null default now(),
  answered_at  timestamptz
);
create index if not exists student_questions_student_idx on public.student_questions (student_id, created_at desc);
create index if not exists student_questions_teacher_idx on public.student_questions (teacher_id, status, created_at desc);
create index if not exists student_questions_open_idx on public.student_questions (created_at) where status = 'open';
alter table public.student_questions enable row level security;
drop policy if exists "own question or teacher" on public.student_questions;
create policy "own question or teacher" on public.student_questions for select to authenticated
  using (student_id = (select auth.uid()) or teacher_id = (select auth.uid()));

-- Private bucket for question photos (read only through short-lived signed URLs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('questions', 'questions', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ───────────────────────────────────────────────────────────── hourly chemistry quiz
-- 5 questions per hour written by the AI agent. The right answer never leaves the server
-- before the student has answered (the select policy is not given to anyone).
create table if not exists public.chem_quiz (
  id          uuid primary key default gen_random_uuid(),
  slot        timestamptz not null,
  idx         smallint not null check (idx between 1 and 5),
  topic       text not null check (topic in ('organik', 'aralash')),
  question    text not null check (char_length(question) between 5 and 1500),
  options     jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  answer      smallint not null check (answer between 0 and 3),
  explanation text not null default '' check (char_length(explanation) <= 3000),
  created_at  timestamptz not null default now(),
  unique (slot, idx)
);
create index if not exists chem_quiz_slot_idx on public.chem_quiz (slot desc);
alter table public.chem_quiz enable row level security;

create table if not exists public.chem_answers (
  question_id uuid not null references public.chem_quiz (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  choice      smallint not null check (choice between 0 and 3),
  correct     boolean not null,
  answered_at timestamptz not null default now(),
  primary key (question_id, user_id)
);
create index if not exists chem_answers_user_idx on public.chem_answers (user_id, answered_at desc);
alter table public.chem_answers enable row level security;
drop policy if exists "own chem answers" on public.chem_answers;
create policy "own chem answers" on public.chem_answers for select to authenticated using (user_id = (select auth.uid()));
