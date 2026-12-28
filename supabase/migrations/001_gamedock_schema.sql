-- GameDock Multi-verse: core schema and safe row-level security.
-- Run this in Supabase SQL Editor. This migration is idempotent.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

create table if not exists public.game_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  display_name text not null,
  description text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.game_catalog (
  id uuid primary key default gen_random_uuid(),
  category_slug text not null references public.game_categories(slug),
  title text not null,
  description text not null default '',
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','disabled')),
  created_at timestamptz not null default now()
);

create table if not exists public.grand_gist_messages (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 250),
  created_at timestamptz not null default now()
);
create index if not exists grand_gist_messages_created_at_idx
  on public.grand_gist_messages(created_at desc);

create table if not exists public.player_stats (
  player_id uuid primary key references public.profiles(id) on delete cascade,
  played integer not null default 0 check (played >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_presence (
  player_id uuid not null references public.profiles(id) on delete cascade,
  category_slug text not null references public.game_categories(slug),
  last_seen_at timestamptz not null default now(),
  primary key (player_id, category_slug)
);

insert into public.game_categories (slug, display_name, description)
values
 ('arcade','Arcade','Fast-paced action, reflex challenges and pick-up-and-play experiences.'),
 ('cards','Card Games','Classic and original multiplayer card experiences.'),
 ('board','Board Games','Tactical turns, friendly rivalries and tabletop-inspired play.'),
 ('strategy','Strategy','Plan together, outthink opponents and coordinate your next move.'),
 ('trivia','Trivia & Quiz','Test what you know with friends and other players.'),
 ('party','Party Games','Group games, quick rounds and chaotic fun.'),
 ('social','Social Games','Conversation-led games, icebreakers and social play.'),
 ('sports','Sports','Competitive sports-inspired multiplayer games.'),
 ('challenges','Multiplayer Challenges','Cooperative and head-to-head community challenges.'),
 ('experimental','Experimental','Fresh ideas and unusual games from the community.')
on conflict (slug) do nothing;

alter table public.profiles enable row level security;
alter table public.game_categories enable row level security;
alter table public.game_catalog enable row level security;
alter table public.grand_gist_messages enable row level security;
alter table public.player_stats enable row level security;
alter table public.room_presence enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable" on public.profiles
 for select to anon, authenticated using (true);
drop policy if exists "Players create their own profile" on public.profiles;
create policy "Players create their own profile" on public.profiles
 for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Players update their own profile" on public.profiles;
create policy "Players update their own profile" on public.profiles
 for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Active categories are readable" on public.game_categories;
create policy "Active categories are readable" on public.game_categories
 for select to anon, authenticated using (is_active = true);

drop policy if exists "Approved games are readable" on public.game_catalog;
create policy "Approved games are readable" on public.game_catalog
 for select to anon, authenticated using (status = 'approved');

drop policy if exists "Chat is publicly readable" on public.grand_gist_messages;
create policy "Chat is publicly readable" on public.grand_gist_messages
 for select to anon, authenticated using (true);
drop policy if exists "Players send chat as themselves" on public.grand_gist_messages;
create policy "Players send chat as themselves" on public.grand_gist_messages
 for insert to authenticated
 with check (auth.uid() = player_id and char_length(content) between 1 and 250);

drop policy if exists "Leaderboard is publicly readable" on public.player_stats;
create policy "Leaderboard is publicly readable" on public.player_stats
 for select to anon, authenticated using (true);

drop policy if exists "Room presence is readable" on public.room_presence;
create policy "Room presence is readable" on public.room_presence
 for select to anon, authenticated using (true);

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.game_categories, public.game_catalog,
 public.grand_gist_messages, public.player_stats, public.room_presence to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert on public.grand_gist_messages to authenticated;

-- Realtime publication: safe if the table is already a member.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'grand_gist_messages'
  ) then
    alter publication supabase_realtime add table public.grand_gist_messages;
  end if;
exception when undefined_object then
  raise notice 'supabase_realtime publication not found; enable it in Supabase Realtime settings.';
end $$;
