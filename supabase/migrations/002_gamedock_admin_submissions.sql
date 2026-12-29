-- GameDock community submissions and primary-admin controls.
-- IMPORTANT: Replace the bootstrap code phrase below with a long private code
-- before running this migration. Keep that code out of GitHub and never share it.
create extension if not exists pgcrypto;

create table if not exists public.gamedock_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('owner','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.gamedock_admin_bootstrap (
  id boolean primary key default true check (id = true),
  code_hash text not null,
  claimed_at timestamptz
);

-- Replace this sample phrase with your own long random activation code.
insert into public.gamedock_admin_bootstrap(id,code_hash)
values (true, encode(digest('REPLACE-WITH-YOUR-PRIVATE-ONE-TIME-ADMIN-CODE-2026','sha256'),'hex'))
on conflict (id) do nothing;

create table if not exists public.gamedock_game_submissions (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 70),
  description text not null default '' check (char_length(description) <= 500),
  category_slug text not null references public.game_categories(slug),
  storage_path text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','disabled')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);
create index if not exists gamedock_submissions_status_created_idx
  on public.gamedock_game_submissions(status,created_at desc);

alter table public.gamedock_admins enable row level security;
alter table public.gamedock_admin_bootstrap enable row level security;
alter table public.gamedock_game_submissions enable row level security;

create or replace function public.gamedock_is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.gamedock_admins where user_id = auth.uid());
$$;

create or replace function public.gamedock_claim_primary_admin(p_code text)
returns void language plpgsql security definer
set search_path = public
as $$
declare b public.gamedock_admin_bootstrap%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in before activating administrator access.'; end if;
  select * into b from public.gamedock_admin_bootstrap where id = true for update;
  if not found or b.claimed_at is not null then raise exception 'The primary administrator activation code has already been used.'; end if;
  if encode(digest(coalesce(p_code,''),'sha256'),'hex') <> b.code_hash then
    raise exception 'The administrator activation code is incorrect.';
  end if;
  insert into public.gamedock_admins(user_id,role) values(auth.uid(),'owner')
    on conflict(user_id) do nothing;
  update public.gamedock_admin_bootstrap set claimed_at = now(), code_hash = encode(digest(gen_random_uuid()::text,'sha256'),'hex') where id = true;
end $$;

create or replace function public.gamedock_review_submission(p_submission_id uuid,p_decision text)
returns void language plpgsql security definer
set search_path = public
as $$
declare s public.gamedock_game_submissions%rowtype;
begin
  if not public.gamedock_is_admin() then raise exception 'Administrator access required.'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid review decision.'; end if;
  select * into s from public.gamedock_game_submissions where id=p_submission_id for update;
  if not found then raise exception 'Submission not found.'; end if;
  update public.gamedock_game_submissions
    set status=p_decision,reviewed_at=now(),reviewed_by=auth.uid()
    where id=p_submission_id;
  if p_decision='approved' then
    insert into public.game_catalog(category_slug,title,description,status)
    values(s.category_slug,s.title,s.description,'approved');
  end if;
end $$;

drop policy if exists "Admins can read admin roster" on public.gamedock_admins;
create policy "Admins can read admin roster" on public.gamedock_admins
 for select to authenticated using (public.gamedock_is_admin() or user_id=auth.uid());

drop policy if exists "Contributors can create own game submissions" on public.gamedock_game_submissions;
create policy "Contributors can create own game submissions" on public.gamedock_game_submissions
 for insert to authenticated with check (
   auth.uid()=creator_id and status='pending' and
   exists(select 1 from public.profiles p where p.id=auth.uid())
 );
drop policy if exists "Contributors read own submissions and admins read all" on public.gamedock_game_submissions;
create policy "Contributors read own submissions and admins read all" on public.gamedock_game_submissions
 for select to authenticated using (creator_id=auth.uid() or public.gamedock_is_admin());

grant select on public.gamedock_admins,public.gamedock_game_submissions to authenticated;
grant insert on public.gamedock_game_submissions to authenticated;
revoke all on public.gamedock_admin_bootstrap from anon,authenticated;
revoke all on function public.gamedock_claim_primary_admin(text) from public;
grant execute on function public.gamedock_claim_primary_admin(text) to authenticated;
revoke all on function public.gamedock_review_submission(uuid,text) from public;
grant execute on function public.gamedock_review_submission(uuid,text) to authenticated;

-- Private quarantine bucket. Uploaded game ZIPs are not executable or publicly accessible.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('gamedock-game-quarantine','gamedock-game-quarantine',false,104857600,array['application/zip','application/x-zip-compressed','application/octet-stream'])
on conflict(id) do update set public=false,file_size_limit=104857600;

drop policy if exists "Contributors upload to own quarantine folder" on storage.objects;
create policy "Contributors upload to own quarantine folder" on storage.objects
 for insert to authenticated with check (
   bucket_id='gamedock-game-quarantine' and (storage.foldername(name))[1]=auth.uid()::text
 );
drop policy if exists "Contributors read own quarantine uploads and admins read all" on storage.objects;
create policy "Contributors read own quarantine uploads and admins read all" on storage.objects
 for select to authenticated using (
   bucket_id='gamedock-game-quarantine' and
   ((storage.foldername(name))[1]=auth.uid()::text or public.gamedock_is_admin())
 );
drop policy if exists "Contributors delete own quarantine uploads" on storage.objects;
create policy "Contributors delete own quarantine uploads" on storage.objects
 for delete to authenticated using (
   bucket_id='gamedock-game-quarantine' and (storage.foldername(name))[1]=auth.uid()::text
 );
