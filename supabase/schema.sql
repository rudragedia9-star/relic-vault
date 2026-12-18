-- Run this ONCE in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again (it skips things that already exist).

-- ============ Games ============
create table if not exists public.games (
  id             bigint generated always as identity primary key,
  title          text not null check (char_length(title) between 1 and 80),
  genre          text not null,
  platform       text not null,
  status         text not null default 'live' check (status in ('live', 'maintenance', 'coming_soon')),
  version        text check (char_length(version) <= 30),
  size           text check (char_length(size) <= 30),
  description    text not null check (char_length(description) <= 5000),
  download_url   text not null check (download_url ~* '^https?://'),
  thumbnail_path text,
  uploader_name  text check (char_length(uploader_name) <= 40),
  downloads      bigint not null default 0,
  hidden         boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists games_created_idx on public.games (created_at desc);
create index if not exists games_status_idx on public.games (status);

-- ============ Reports (players flag broken / bad games) ============
create table if not exists public.reports (
  id         bigint generated always as identity primary key,
  game_id    bigint not null references public.games(id) on delete cascade,
  reason     text not null,
  created_at timestamptz not null default now()
);
create index if not exists reports_game_idx on public.reports (game_id);

-- ============ Rate limiting (stops upload spam) ============
create table if not exists public.rate_events (
  id         bigint generated always as identity primary key,
  key        text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_events_key_idx on public.rate_events (key, created_at);

-- Lock the tables: the public API keys get NO access. Only the website's server
-- (using the secret key) can read/write.
alter table public.games enable row level security;
alter table public.reports enable row level security;
alter table public.rate_events enable row level security;

-- The website's server (secret key = service_role) needs table access. Newer Supabase
-- projects don't grant this automatically, so grant it explicitly.
grant select, insert, update, delete on public.games, public.reports, public.rate_events to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ============ Functions used by the website ============
create or replace function public.increment_downloads(p_id bigint)
returns void language sql security definer set search_path = public as $$
  update games set downloads = downloads + 1 where id = p_id and not hidden;
$$;

create or replace function public.site_stats()
returns json language sql security definer set search_path = public as $$
  select json_build_object(
    'games',     (select count(*) from games where not hidden),
    'live',      (select count(*) from games where not hidden and status = 'live'),
    'downloads', (select coalesce(sum(downloads), 0) from games where not hidden)
  );
$$;

-- Returns true if allowed (and records the hit), false if over the limit.
create or replace function public.rate_limit_hit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from rate_events where created_at < now() - interval '2 days';
  select count(*) into n from rate_events
    where key = p_key and created_at > now() - make_interval(secs => p_window_seconds);
  if n >= p_limit then return false; end if;
  insert into rate_events (key) values (p_key);
  return true;
end;
$$;

revoke all on function public.increment_downloads(bigint) from public, anon, authenticated;
revoke all on function public.site_stats() from public, anon, authenticated;
revoke all on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.increment_downloads(bigint) to service_role;
grant execute on function public.site_stats() to service_role;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;

-- ============ Storage bucket for thumbnails ============
-- Public read (so images show on the site), max 5 MB, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbnails', 'thumbnails', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
