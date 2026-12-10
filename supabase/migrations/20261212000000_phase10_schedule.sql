-- Phase 10: weekly lesson schedule per group. Students and parents get a reminder 1 hour before and at the start.
-- Written only by the server (service role); members and the group's teacher can read.
create table if not exists public.group_schedule (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.school_groups (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 80),
  weekdays   smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  at_time    time not null,
  teacher_id uuid references public.teachers (user_id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists group_schedule_group_idx on public.group_schedule (group_id);
alter table public.group_schedule enable row level security;
drop policy if exists "member or teacher" on public.group_schedule;
create policy "member or teacher" on public.group_schedule for select to authenticated
  using (public.is_group_member(group_id) or public.is_group_teacher(group_id));
