-- Bad habits: habits to stop, tracked by slips instead of check-ins.
-- Run once in the Supabase SQL editor (after the initial migration), or `npx supabase db push`.

alter table public.habits
  add column if not exists kind           text    not null default 'good' check (kind in ('good', 'bad')),
  add column if not exists slips          jsonb   not null default '{}'::jsonb,  -- { "YYYY-MM-DD": { "level": 1-3, "triggers": [] } }
  add column if not exists urges          jsonb   not null default '{}'::jsonb,  -- { "YYYY-MM-DD": n }
  add column if not exists cheat_budget   jsonb   not null default '{"count": 0, "period": "week"}'::jsonb,
  add column if not exists cost           jsonb   not null default '{}'::jsonb,  -- { money, currency, minutes }
  add column if not exists replacement_id uuid    references public.habits (id) on delete set null,
  -- false = private: no share link, and the app leaves it out of the weekly summary.
  add column if not exists shareable      boolean not null default true;

-- Share links: private habits return nothing; bad habits expose slip dates and their
-- level 1-3 only (never triggers, urges, notes, cost or the replacement habit).
create or replace function public.shared_habit(token uuid)
returns jsonb
language sql stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', h.name, 'icon', h.icon, 'color', h.color, 'objective', h.objective,
    'schedule', h.schedule, 'checkins', h.checkins, 'skipped', h.skipped, 'pauses', h.pauses,
    'kind', h.kind, 'cheat_budget', h.cheat_budget,
    'slips', coalesce((select jsonb_object_agg(e.key, coalesce((e.value->>'level')::int, 1))
                       from jsonb_each(h.slips) as e), '{}'::jsonb)
  )
  from public.habits h
  where h.share_token = token and h.status <> 'archived' and h.shareable
$$;

revoke all on function public.shared_habit(uuid) from public;
grant execute on function public.shared_habit(uuid) to anon, authenticated;

-- Make the API see the new columns right away.
notify pgrst, 'reload schema';
