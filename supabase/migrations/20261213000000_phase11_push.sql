-- Phase 11: Firebase push tokens so student and parent phones get notifications instantly, even with the app closed.
-- Written only by the server (service role). Parent devices are stored under the child's user id with app = 'parent'.
create table if not exists public.push_tokens (
  token      text primary key check (char_length(token) between 20 and 4096),
  user_id    uuid not null references auth.users (id) on delete cascade,
  app        text not null check (app in ('student', 'parent')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
drop policy if exists "own tokens" on public.push_tokens;
create policy "own tokens" on public.push_tokens for select to authenticated using (user_id = (select auth.uid()));
