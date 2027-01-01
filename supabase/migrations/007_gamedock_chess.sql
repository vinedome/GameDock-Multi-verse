-- GameDock Chess. Run in the EXISTING GameDock Supabase project.
-- Clients can read their own matches/moves; all mutations go through chess-api.
create extension if not exists pgcrypto;
create table if not exists public.gamedock_chess_matches(
 id uuid primary key default gen_random_uuid(), room_code text not null unique,
 white_id uuid not null references auth.users(id), black_id uuid references auth.users(id),
 status text not null default 'waiting' check(status in('waiting','active','finished')),
 fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', pgn text not null default '', turn char(1) not null default 'w' check(turn in('w','b')),
 white_ms bigint not null, black_ms bigint not null, increment_ms bigint not null default 0,
 last_tick_at timestamptz, clock_running boolean not null default false, time_control integer not null,
 draw_offer_by uuid references auth.users(id), result text, end_reason text,
 version bigint not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(black_id is null or black_id<>white_id), check(time_control in(1,3,5,10,15,30))
);
create table if not exists public.gamedock_chess_moves(
 id uuid primary key default gen_random_uuid(), match_id uuid not null references public.gamedock_chess_matches(id) on delete cascade,
 seq integer not null, player_id uuid not null references auth.users(id), uci text not null, san text not null, fen text not null, created_at timestamptz not null default now(), unique(match_id,seq), unique(match_id,uci,seq)
);
create table if not exists public.gamedock_chess_results(
 match_id uuid primary key references public.gamedock_chess_matches(id) on delete cascade,
 white_id uuid not null references auth.users(id), black_id uuid not null references auth.users(id), result text not null check(result in('white','black','draw')),
 reason text not null, verified boolean not null default true, created_at timestamptz not null default now()
);
create index if not exists gd_chess_waiting_idx on public.gamedock_chess_matches(time_control,created_at) where status='waiting';
create index if not exists gd_chess_moves_idx on public.gamedock_chess_moves(match_id,seq);
alter table public.gamedock_chess_matches enable row level security;
alter table public.gamedock_chess_moves enable row level security;
alter table public.gamedock_chess_results enable row level security;
drop policy if exists "Chess participants read matches" on public.gamedock_chess_matches;
create policy "Chess participants read matches" on public.gamedock_chess_matches for select to authenticated using(auth.uid()=white_id or auth.uid()=black_id);
drop policy if exists "Chess participants read moves" on public.gamedock_chess_moves;
create policy "Chess participants read moves" on public.gamedock_chess_moves for select to authenticated using(exists(select 1 from public.gamedock_chess_matches m where m.id=match_id and (auth.uid()=m.white_id or auth.uid()=m.black_id)));
drop policy if exists "Chess participants read results" on public.gamedock_chess_results;
create policy "Chess participants read results" on public.gamedock_chess_results for select to authenticated using(auth.uid()=white_id or auth.uid()=black_id);
revoke insert,update,delete on public.gamedock_chess_matches,public.gamedock_chess_moves,public.gamedock_chess_results from anon,authenticated;
grant select on public.gamedock_chess_matches,public.gamedock_chess_moves,public.gamedock_chess_results to authenticated;
-- Atomic version-checked commit. Only service_role can call this function.
create or replace function public.gamedock_chess_commit(p_match_id uuid,p_expected_version bigint,p_fen text,p_pgn text,p_turn char(1),p_white_ms bigint,p_black_ms bigint,p_increment_ms bigint,p_finished boolean,p_result text,p_reason text,p_uci text,p_san text,p_player_id uuid,p_draw_offer uuid default null)
returns public.gamedock_chess_matches language plpgsql security definer set search_path=public as $$
declare m public.gamedock_chess_matches%rowtype; n integer;
begin
 select * into m from public.gamedock_chess_matches where id=p_match_id for update;
 if not found then raise exception 'Match not found'; end if;
 if m.version<>p_expected_version then raise exception 'MATCH_VERSION_CONFLICT'; end if;
 if m.status<>'active' then raise exception 'Match is not active'; end if;
 if p_player_id is null or (p_player_id<>m.white_id and p_player_id is distinct from m.black_id) then raise exception 'Player is not a participant in this match'; end if;
 if p_uci is not null and ((m.turn='w' and p_player_id<>m.white_id) or (m.turn='b' and p_player_id<>m.black_id)) then raise exception 'It is not this player turn'; end if;
 if p_uci is not null then
  select coalesce(max(seq),0)+1 into n from public.gamedock_chess_moves where match_id=p_match_id;
  insert into public.gamedock_chess_moves(match_id,seq,player_id,uci,san,fen) values(p_match_id,n,p_player_id,p_uci,p_san,p_fen);
 end if;
 update public.gamedock_chess_matches set fen=p_fen,pgn=p_pgn,turn=p_turn,white_ms=p_white_ms,black_ms=p_black_ms,
  increment_ms=p_increment_ms,last_tick_at=case when p_finished then null else now() end,clock_running=not p_finished,
  status=case when p_finished then 'finished' else status end,result=p_result,end_reason=p_reason,draw_offer_by=p_draw_offer,
  version=version+1,updated_at=now() where id=p_match_id returning * into m;
 if p_finished then
  insert into public.gamedock_chess_results(match_id,white_id,black_id,result,reason) values(m.id,m.white_id,m.black_id,p_result,p_reason) on conflict(match_id) do nothing;
 end if;
 return m;
end $$;
revoke all on function public.gamedock_chess_commit(uuid,bigint,text,text,char,bigint,bigint,bigint,boolean,text,text,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.gamedock_chess_commit(uuid,bigint,text,text,char,bigint,bigint,bigint,boolean,text,text,text,text,uuid,uuid) to service_role;
-- Atomic public matchmaking. SKIP LOCKED prevents two joiners from taking the same waiting room.
create or replace function public.gamedock_chess_matchmake(p_player_id uuid,p_time_control integer,p_room_code text)
returns public.gamedock_chess_matches language plpgsql security definer set search_path=public as $$
declare m public.gamedock_chess_matches%rowtype;
begin
 if p_player_id is null then raise exception 'Player identity is required'; end if;
 if p_time_control is null or p_time_control not in (1,3,5,10,15,30) then raise exception 'Invalid time control'; end if;
 if p_room_code !~ '^[A-HJ-NP-Z2-9]{8}$' then raise exception 'Invalid room code'; end if;
 select * into m from public.gamedock_chess_matches
  where status='waiting' and black_id is null and time_control=p_time_control and white_id<>p_player_id
  order by created_at,id limit 1 for update skip locked;
 if found then
  update public.gamedock_chess_matches set black_id=p_player_id,status='active',clock_running=true,
   last_tick_at=now(),version=version+1,updated_at=now()
   where id=m.id returning * into m;
 else
  insert into public.gamedock_chess_matches(room_code,white_id,status,white_ms,black_ms,time_control)
   values(p_room_code,p_player_id,'waiting',p_time_control*60000,p_time_control*60000,p_time_control)
   returning * into m;
 end if;
 return m;
end $$;
revoke all on function public.gamedock_chess_matchmake(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.gamedock_chess_matchmake(uuid,integer,text) to service_role;

-- Publish match and move changes to Supabase Realtime.
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='gamedock_chess_matches') then alter publication supabase_realtime add table public.gamedock_chess_matches; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='gamedock_chess_moves') then alter publication supabase_realtime add table public.gamedock_chess_moves; end if;
exception when undefined_object then raise notice 'Enable supabase_realtime publication'; end $$;
