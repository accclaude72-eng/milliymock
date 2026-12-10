-- Phase 9: AI agents for teachers, progress alerts, weekly-test countdown, app tracker and opt-in location.
-- Everything is written by the server (service role); browsers/apps only read their own rows.

-- In-app notifications (progress alerts, test start, AI notes). Parents read their child's rows through the server.
create table if not exists public.app_inbox (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('progress_up', 'progress_down', 'test', 'note')),
  title      text not null check (char_length(title) between 1 and 160),
  body       text not null default '' check (char_length(body) <= 4000),
  ref        text check (char_length(ref) <= 120),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create unique index if not exists app_inbox_ref_uq on public.app_inbox (user_id, ref) where ref is not null;
create index if not exists app_inbox_user_idx on public.app_inbox (user_id, created_at desc);
alter table public.app_inbox enable row level security;
drop policy if exists "own inbox" on public.app_inbox;
create policy "own inbox" on public.app_inbox for select to authenticated using (user_id = (select auth.uid()));

-- Weekly test date set by the teacher; students and parents see a countdown.
create table if not exists public.group_tests (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 140),
  starts_at  timestamptz not null,
  teacher_id uuid references public.teachers (user_id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists group_tests_group_idx on public.group_tests (group_id, starts_at desc);
alter table public.group_tests enable row level security;
drop policy if exists "member or teacher" on public.group_tests;
create policy "member or teacher" on public.group_tests for select to authenticated
  using (public.is_group_member(group_id) or public.is_group_teacher(group_id));

-- App tracker: last time each user opened an app; location only when the user allowed it.
create table if not exists public.app_presence (
  user_id          uuid not null references auth.users (id) on delete cascade,
  app              text not null check (app in ('student', 'parent', 'teacher')),
  platform         text check (char_length(platform) <= 40),
  version          text check (char_length(version) <= 20),
  opens            integer not null default 1,
  last_seen_at     timestamptz not null default now(),
  location_consent boolean not null default false,
  lat              double precision check (lat between -90 and 90),
  lng              double precision check (lng between -180 and 180),
  accuracy_m       real,
  located_at       timestamptz,
  primary key (user_id, app)
);
create index if not exists app_presence_seen_idx on public.app_presence (last_seen_at desc);
alter table public.app_presence enable row level security;
drop policy if exists "own presence" on public.app_presence;
create policy "own presence" on public.app_presence for select to authenticated using (user_id = (select auth.uid()));

-- Tasks teachers give to the AI agents, and their answers.
create table if not exists public.ai_tasks (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teachers (user_id) on delete cascade,
  group_id    uuid references public.school_groups (id) on delete set null,
  agent       smallint not null check (agent in (1, 2)),
  kind        text not null check (char_length(kind) <= 40),
  prompt      text not null check (char_length(prompt) between 1 and 6000),
  status      text not null default 'running' check (status in ('running', 'done', 'error')),
  result      text check (char_length(result) <= 60000),
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists ai_tasks_teacher_idx on public.ai_tasks (teacher_id, created_at desc);
alter table public.ai_tasks enable row level security;
drop policy if exists "own ai tasks" on public.ai_tasks;
create policy "own ai tasks" on public.ai_tasks for select to authenticated using (teacher_id = (select auth.uid()));
