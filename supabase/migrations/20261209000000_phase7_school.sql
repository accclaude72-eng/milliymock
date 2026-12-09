-- Phase 7: teachers, groups, weekly results and group lessons (web panels + Android apps).
-- All writes go through server routes (secret key, after their own checks); the policies
-- below only let a signed-in user READ their own rows straight from Supabase.

-- ───────────────────────────────────────────────────────────── teachers
-- A teacher is a Supabase auth user created by the admin with a generated login + password.
create table if not exists public.teachers (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  login      text not null unique check (login ~ '^[a-z0-9._-]{3,40}$'),
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name  text not null check (char_length(last_name) between 1 and 60),
  subject    text check (char_length(subject) <= 80),
  phone      text check (char_length(phone) <= 30),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────────────────────────────────────────────────────── groups
create table if not exists public.school_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 80),
  subject    text check (char_length(subject) <= 80),
  teacher_id uuid references public.teachers (user_id) on delete set null,
  note       text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists school_groups_teacher_idx on public.school_groups (teacher_id);

create table if not exists public.group_students (
  group_id uuid not null references public.school_groups (id) on delete cascade,
  user_id  uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_students_user_idx on public.group_students (user_id);

-- ───────────────────────────────────────────────────────────── weekly results
-- Seen by the student and (through the server, read-only) by their parent.
create table if not exists public.weekly_results (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  title      text not null check (char_length(title) between 1 and 120),
  score      numeric(7, 2) not null check (score >= 0),
  max_score  numeric(7, 2) not null check (max_score > 0),
  note       text check (char_length(note) <= 500),
  teacher_id uuid references public.teachers (user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint weekly_results_score_chk check (score <= max_score),
  constraint weekly_results_monday_chk check (extract(isodow from week_start) = 1),
  unique (group_id, student_id, week_start, title)
);
create index if not exists weekly_results_student_idx on public.weekly_results (student_id, week_start desc);
create index if not exists weekly_results_group_idx on public.weekly_results (group_id, week_start desc);

-- ───────────────────────────────────────────────────────────── extra lessons
-- Videos, files and links for a group. Students only — never shown to parents.
create table if not exists public.group_lessons (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.school_groups (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 140),
  body         text check (char_length(body) <= 4000),
  kind         text not null check (kind in ('video', 'file', 'link', 'text')),
  url          text check (char_length(url) <= 1000),
  storage_path text check (char_length(storage_path) <= 400),
  file_name    text check (char_length(file_name) <= 200),
  mime         text check (char_length(mime) <= 120),
  size_bytes   bigint check (size_bytes >= 0),
  teacher_id   uuid references public.teachers (user_id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists group_lessons_group_idx on public.group_lessons (group_id, created_at desc);

-- Private bucket for uploaded lesson files (read only through short-lived signed URLs).
insert into storage.buckets (id, name, public, file_size_limit)
values ('lessons', 'lessons', false, 52428800)
on conflict (id) do nothing;

-- ───────────────────────────────────────────────────────────── RLS
alter table public.teachers       enable row level security;
alter table public.school_groups  enable row level security;
alter table public.group_students enable row level security;
alter table public.weekly_results enable row level security;
alter table public.group_lessons  enable row level security;

-- Membership check that does not recurse through group_students' own policy.
create or replace function public.is_group_member(g uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_students s where s.group_id = g and s.user_id = (select auth.uid()))
$$;
create or replace function public.is_group_teacher(g uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.school_groups s where s.id = g and s.teacher_id = (select auth.uid()))
$$;
revoke all on function public.is_group_member(uuid) from public, anon;
revoke all on function public.is_group_teacher(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_teacher(uuid) to authenticated;

drop policy if exists "own teacher row" on public.teachers;
create policy "own teacher row" on public.teachers for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "member or teacher reads group" on public.school_groups;
create policy "member or teacher reads group" on public.school_groups for select to authenticated
  using (teacher_id = (select auth.uid()) or public.is_group_member(id));

drop policy if exists "own membership or teacher" on public.group_students;
create policy "own membership or teacher" on public.group_students for select to authenticated
  using (user_id = (select auth.uid()) or public.is_group_teacher(group_id));

drop policy if exists "own results or teacher" on public.weekly_results;
create policy "own results or teacher" on public.weekly_results for select to authenticated
  using (student_id = (select auth.uid()) or public.is_group_teacher(group_id));

drop policy if exists "member or teacher reads lessons" on public.group_lessons;
create policy "member or teacher reads lessons" on public.group_lessons for select to authenticated
  using (public.is_group_member(group_id) or public.is_group_teacher(group_id));
