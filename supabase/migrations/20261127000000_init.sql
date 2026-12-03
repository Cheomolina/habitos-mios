-- Habit Tracker: initial schema.
-- Run once in the Supabase SQL editor, or with the CLI: `npx supabase db push`.
--
-- Security model:
--  * Every habit row belongs to one user (user_id). Row-level security (RLS) only lets a
--    signed-in user see and change their own rows, enforced by Postgres itself.
--  * Global feature switches (app_settings) are readable by everyone, writable only by
--    the admin. Admin = app_metadata.role = 'admin', which users cannot set themselves.
--  * Share links go through one SECURITY DEFINER function that returns only calendar
--    data (no notes, ratings, observations or partner info) for a valid random token.

-- ─── Helpers ──────────────────────────────────────────────────────────────────

create or replace function public.is_admin()
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

-- ─── Habits ───────────────────────────────────────────────────────────────────
-- List-like fields are jsonb, mirroring the front-end model one to one.

create table public.habits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  description   text not null default '',
  objective     text not null default '',
  icon          text not null default '⭐',
  color         text not null default '#6c63ff',
  category      text not null default '',
  status        text not null default 'active' check (status in ('active', 'done', 'archived')),
  reported_date date not null default current_date,
  schedule      jsonb not null default '{}'::jsonb,
  checkins      jsonb not null default '[]'::jsonb,
  skipped       jsonb not null default '[]'::jsonb,
  pauses        jsonb not null default '[]'::jsonb,
  day_log       jsonb not null default '{}'::jsonb,
  observations  jsonb not null default '[]'::jsonb,
  partner       jsonb not null default '{}'::jsonb,
  share_token   uuid unique,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index habits_user_id_idx on public.habits (user_id);

create trigger habits_touch_updated_at
  before update on public.habits
  for each row execute function public.touch_updated_at();

alter table public.habits enable row level security;

create policy "habits: read own" on public.habits
  for select to authenticated using (user_id = (select auth.uid()));
create policy "habits: insert own" on public.habits
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "habits: update own" on public.habits
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "habits: delete own" on public.habits
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.habits to authenticated;

-- ─── Global feature switches (one row) ────────────────────────────────────────

create table public.app_settings (
  id         smallint primary key default 1 check (id = 1),
  features   jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (1) on conflict do nothing;

create trigger app_settings_touch_updated_at
  before update on public.app_settings
  for each row execute function public.touch_updated_at();

alter table public.app_settings enable row level security;

create policy "app_settings: everyone reads" on public.app_settings
  for select to anon, authenticated using (true);
create policy "app_settings: admin updates" on public.app_settings
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select on public.app_settings to anon, authenticated;
grant update on public.app_settings to authenticated;

-- ─── Per-user preferences ─────────────────────────────────────────────────────

create table public.user_settings (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  summary_email text not null default '' check (char_length(summary_email) <= 254),
  updated_at    timestamptz not null default now()
);

create trigger user_settings_touch_updated_at
  before update on public.user_settings
  for each row execute function public.touch_updated_at();

alter table public.user_settings enable row level security;

create policy "user_settings: read own" on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "user_settings: insert own" on public.user_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "user_settings: update own" on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update on public.user_settings to authenticated;

-- ─── Read-only share links ────────────────────────────────────────────────────

create or replace function public.shared_habit(token uuid)
returns jsonb
language sql stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', h.name, 'icon', h.icon, 'color', h.color, 'objective', h.objective,
    'schedule', h.schedule, 'checkins', h.checkins, 'skipped', h.skipped, 'pauses', h.pauses
  )
  from public.habits h
  where h.share_token = token and h.status <> 'archived'
$$;

revoke all on function public.shared_habit(uuid) from public;
grant execute on function public.shared_habit(uuid) to anon, authenticated;
