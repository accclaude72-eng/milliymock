-- Phase 13: CEO / teacher-admins / assistants, SMS through the centre's own Android phone,
-- topic plans with mastery, and AI-checked tests (answer keys never leave the server).
-- Everything is written by the server (service role). Tables without a select policy are server-only.

-- ───────────────────────────────────────────────────────────── phone numbers
create table if not exists public.student_contacts (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  phone        text check (phone ~ '^\+?[0-9]{9,15}$'),
  parent_phone text check (parent_phone ~ '^\+?[0-9]{9,15}$'),
  parent_name  text check (char_length(parent_name) <= 80),
  updated_at   timestamptz not null default now()
);
alter table public.student_contacts enable row level security;
drop policy if exists "own contacts" on public.student_contacts;
create policy "own contacts" on public.student_contacts for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────────────────────────────────────────── assistants
-- Created by a teacher (teacher-admin); permissions are chosen by that teacher. Logins start with "a.".
create table if not exists public.assistants (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  teacher_id uuid not null references public.teachers (user_id) on delete cascade,
  login      text not null unique,
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name  text not null check (char_length(last_name) between 1 and 60),
  perms      text[] not null default '{}' check (perms <@ array['attendance','tests','students','sms']::text[]),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assistants_teacher_idx on public.assistants (teacher_id);
alter table public.assistants enable row level security;
drop policy if exists "own assistant row" on public.assistants;
create policy "own assistant row" on public.assistants for select to authenticated using (user_id = (select auth.uid()) or teacher_id = (select auth.uid()));

alter table public.app_logins drop constraint if exists app_logins_role_check;
alter table public.app_logins add constraint app_logins_role_check check (role in ('student', 'teacher', 'assistant'));
alter table public.app_logins drop constraint if exists app_logins_prefix_chk;
alter table public.app_logins add constraint app_logins_prefix_chk
  check (((role = 'teacher') = (login like 't.%')) and ((role = 'assistant') = (login like 'a.%')));

-- ───────────────────────────────────────────────────────────── SMS
create table if not exists public.sms_templates (
  key        text primary key check (key in ('absent', 'mastery', 'test', 'custom')),
  body       text not null check (char_length(body) between 1 and 480),
  updated_at timestamptz not null default now()
);
insert into public.sms_templates (key, body) values
  ('absent',  'Hurmatli ota-ona! Farzandingiz {ism} {familiya} bugun ({sana}) {guruh} darsiga kelmadi. Ustoz: {ustoz} {ustoz_tel}. {markaz}'),
  ('mastery', '{markaz}: {ism} "{mavzu}" mavzusini {foiz}% o''zlashtirdi. {izoh}'),
  ('test',    '{markaz}: {ism} "{mavzu}" testidan {ball}/{jami} ({foiz}%) natija oldi.'),
  ('custom',  '{markaz}: {matn}')
on conflict (key) do nothing;
alter table public.sms_templates enable row level security;

-- The centre's Android phone(s) that send the SMS. Only a hash of the device token is stored.
create table if not exists public.sms_devices (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 60),
  token_hash   text not null unique,
  active       boolean not null default true,
  last_seen_at timestamptz,
  sent_total   integer not null default 0,
  created_at   timestamptz not null default now()
);
alter table public.sms_devices enable row level security;

create table if not exists public.sms_outbox (
  id          uuid primary key default gen_random_uuid(),
  phone       text not null check (phone ~ '^\+?[0-9]{9,15}$'),
  body        text not null check (char_length(body) between 1 and 640),
  kind        text not null check (kind in ('absent', 'mastery', 'test', 'custom')),
  student_id  uuid references auth.users (id) on delete set null,
  created_by  text not null check (char_length(created_by) <= 80),
  status      text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  device_id   uuid references public.sms_devices (id) on delete set null,
  attempts    smallint not null default 0,
  error       text check (char_length(error) <= 300),
  created_at  timestamptz not null default now(),
  taken_at    timestamptz,
  sent_at     timestamptz
);
create index if not exists sms_outbox_queue_idx on public.sms_outbox (created_at) where status in ('queued', 'sending');
create index if not exists sms_outbox_recent_idx on public.sms_outbox (created_at desc);
alter table public.sms_outbox enable row level security;

-- ───────────────────────────────────────────────────────────── topic plan
create table if not exists public.group_topics (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 140),
  planned_on date,
  created_by text not null check (char_length(created_by) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists group_topics_group_idx on public.group_topics (group_id, planned_on);
alter table public.group_topics enable row level security;
drop policy if exists "member or teacher" on public.group_topics;
create policy "member or teacher" on public.group_topics for select to authenticated
  using (public.is_group_member(group_id) or public.is_group_teacher(group_id));

-- ───────────────────────────────────────────────────────────── AI-checked tests
-- keys: one array of answers per variant, e.g. [["A","C","B"],["D","A","C"]]. Server-only.
create table if not exists public.graded_tests (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  topic_id   uuid references public.group_topics (id) on delete set null,
  title      text not null check (char_length(title) between 1 and 140),
  variants   smallint not null check (variants between 1 and 3),
  keys       jsonb not null check (jsonb_typeof(keys) = 'array'),
  created_by text not null check (char_length(created_by) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists graded_tests_group_idx on public.graded_tests (group_id, created_at desc);
alter table public.graded_tests enable row level security;

create table if not exists public.graded_sheets (
  id          uuid primary key default gen_random_uuid(),
  test_id     uuid not null references public.graded_tests (id) on delete cascade,
  student_id  uuid not null references auth.users (id) on delete cascade,
  image_path  text not null check (char_length(image_path) <= 400),
  status      text not null default 'pending' check (status in ('pending', 'checking', 'done', 'error')),
  variant     smallint,
  answers     jsonb,
  correct     integer,
  total       integer,
  error       text check (char_length(error) <= 300),
  created_by  text not null check (char_length(created_by) <= 80),
  created_at  timestamptz not null default now(),
  checked_at  timestamptz,
  unique (test_id, student_id)
);
create index if not exists graded_sheets_pending_idx on public.graded_sheets (created_at) where status in ('pending', 'checking');
create index if not exists graded_sheets_student_idx on public.graded_sheets (student_id, created_at desc);
alter table public.graded_sheets enable row level security;
drop policy if exists "own sheet" on public.graded_sheets;
create policy "own sheet" on public.graded_sheets for select to authenticated using (student_id = (select auth.uid()));

-- Private bucket for answer-sheet photos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sheets', 'sheets', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
