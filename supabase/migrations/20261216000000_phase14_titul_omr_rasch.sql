-- Phase 14: answer-sheet ("titul") tests checked by the OMR scanner, assistant review, Rasch and release.
-- Extends the phase-13 graded tests. Keys, solutions and Rasch data stay server-only (no select policy on graded_tests).

-- ───────────────────────────────────────────────────────────── tests
alter table public.graded_tests drop constraint if exists graded_tests_variants_check;
alter table public.graded_tests add constraint graded_tests_variants_check check (variants between 1 and 10);
alter table public.graded_tests
  add column if not exists layout       jsonb,                                   -- {secs, nv, lang}; null = old AI-photo test
  add column if not exists kind         text not null default 'topic',
  add column if not exists rmode        text not null default 'oddiy',
  add column if not exists held_on      date,
  add column if not exists extra_groups uuid[] not null default '{}',
  add column if not exists solutions    jsonb not null default '[]'::jsonb,       -- one text per variant
  add column if not exists rasch        jsonb,                                   -- snapshot fixed at release
  add column if not exists released_at  timestamptz,
  add column if not exists released_by  text check (char_length(released_by) <= 80);
alter table public.graded_tests drop constraint if exists graded_tests_kind_check;
alter table public.graded_tests add constraint graded_tests_kind_check check (kind in ('topic', 'daily', 'weekly'));
alter table public.graded_tests drop constraint if exists graded_tests_rmode_check;
alter table public.graded_tests add constraint graded_tests_rmode_check check (rmode in ('oddiy', 'ikkala', 'rasch'));
alter table public.graded_tests drop constraint if exists graded_tests_solutions_check;
alter table public.graded_tests add constraint graded_tests_solutions_check check (jsonb_typeof(solutions) = 'array' and pg_column_size(solutions) < 200000);

-- ───────────────────────────────────────────────────────────── sheets
alter table public.graded_sheets alter column image_path drop not null;
alter table public.graded_sheets drop constraint if exists graded_sheets_status_check;
alter table public.graded_sheets add constraint graded_sheets_status_check check (status in ('pending', 'checking', 'review', 'done', 'error'));
alter table public.graded_sheets
  add column if not exists source      text not null default 'ai',
  add column if not exists omr         jsonb,              -- the scanner's own reading: {answers, written, flags}
  add column if not exists overrides   jsonb,              -- reviewer verdicts by slot index
  add column if not exists written     jsonb,
  add column if not exists score       numeric(7, 2),
  add column if not exists max_score   numeric(7, 2),
  add column if not exists reviewed_by text check (char_length(reviewed_by) <= 80),
  add column if not exists reviewed_at timestamptz;
alter table public.graded_sheets drop constraint if exists graded_sheets_source_check;
alter table public.graded_sheets add constraint graded_sheets_source_check check (source in ('ai', 'omr', 'manual'));
-- Students no longer read their sheet directly: before release it would show the key.
-- They get it from the server, which hides everything until the teacher releases the results.
drop policy if exists "own sheet" on public.graded_sheets;

-- ───────────────────────────────────────────────────────────── 4-digit student number printed on the sheet
create table if not exists public.omr_ids (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  no         integer not null unique check (no between 1000 and 9999),
  created_at timestamptz not null default now()
);
alter table public.omr_ids enable row level security;
drop policy if exists "own number" on public.omr_ids;
create policy "own number" on public.omr_ids for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────────────────────────────────────────── SMS template for progress reports
alter table public.sms_templates drop constraint if exists sms_templates_key_check;
alter table public.sms_templates add constraint sms_templates_key_check check (key in ('absent', 'mastery', 'test', 'custom', 'progress'));
insert into public.sms_templates (key, body) values
  ('progress', '{markaz}: {ism} o''zlashtirishi {foiz}%, guruhda {orin}-o''rin ({jami} ta). {mavzular}')
on conflict (key) do nothing;
