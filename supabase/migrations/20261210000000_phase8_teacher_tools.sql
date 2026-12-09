-- Phase 8: teachers manage their own groups, tests with full solutions, per-student answer reviews.

-- Who created the group (admin or the teacher) — shown to the admin under the teacher's name.
alter table public.school_groups add column if not exists created_by_teacher boolean not null default false;

-- A lesson of kind 'test' carries the original test file plus its full solution (file and/or text).
alter table public.group_lessons drop constraint if exists group_lessons_kind_check;
alter table public.group_lessons add constraint group_lessons_kind_check check (kind in ('video', 'file', 'link', 'text', 'test'));
alter table public.group_lessons add column if not exists solution_path text check (char_length(solution_path) <= 400);
alter table public.group_lessons add column if not exists solution_name text check (char_length(solution_name) <= 200);
alter table public.group_lessons add column if not exists solution_mime text check (char_length(solution_mime) <= 120);
alter table public.group_lessons add column if not exists solution_text text check (char_length(solution_text) <= 8000);

-- Teacher's check of one student's answer sheet: photos of the sheet + per-question marks.
-- items: [{ "q": "5", "ok": false, "correct": "B", "note": "...", "image": "<storage path of solution photo>" }]
create table if not exists public.answer_reviews (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  teacher_id uuid references public.teachers (user_id) on delete set null,
  title      text not null check (char_length(title) between 1 and 140),
  sheets     jsonb not null default '[]'::jsonb,
  items      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint answer_reviews_sheets_chk check (jsonb_typeof(sheets) = 'array' and jsonb_array_length(sheets) <= 20),
  constraint answer_reviews_items_chk check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 200)
);
create index if not exists answer_reviews_student_idx on public.answer_reviews (student_id, created_at desc);
create index if not exists answer_reviews_group_idx on public.answer_reviews (group_id, created_at desc);

alter table public.answer_reviews enable row level security;
drop policy if exists "own review or teacher" on public.answer_reviews;
create policy "own review or teacher" on public.answer_reviews for select to authenticated
  using (student_id = (select auth.uid()) or public.is_group_teacher(group_id));
