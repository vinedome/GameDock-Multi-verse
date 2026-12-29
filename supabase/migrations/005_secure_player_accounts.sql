-- Secure GameDock player PINs and recovery codes. Additive; existing profiles are preserved.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
alter table public.profiles add column if not exists avatar_url text, add column if not exists username_changed_at timestamptz, add column if not exists contact_email text, add column if not exists contact_email_verified_at timestamptz;

-- Preserve public chat posts when a player deletes their account; sender becomes anonymous.
do $$ declare c record; begin
 for c in select conname from pg_constraint where conrelid='public.grand_gist_messages'::regclass and contype='f' and pg_get_constraintdef(oid) ilike '%player_id%' loop
  execute format('alter table public.grand_gist_messages drop constraint %I',c.conname);
 end loop;
 alter table public.grand_gist_messages alter column player_id drop not null;
 alter table public.grand_gist_messages add constraint grand_gist_messages_player_id_fkey foreign key(player_id) references public.profiles(id) on delete set null;
end $$;

create table if not exists public.gamedock_player_credentials(user_id uuid primary key references auth.users(id) on delete cascade,pin_hash text not null,recovery_hash text not null,auth_email text not null unique,failed_attempts int not null default 0,locked_until timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
alter table public.gamedock_player_credentials add column if not exists recovery_failed_attempts int not null default 0;
alter table public.gamedock_player_credentials add column if not exists recovery_locked_until timestamptz;
alter table public.gamedock_player_credentials enable row level security;
revoke all on public.gamedock_player_credentials from anon,authenticated;
grant select,insert,update,delete on public.gamedock_player_credentials to service_role;

create or replace function public.gamedock_enforce_username_cooldown() returns trigger language plpgsql set search_path=public as $$ begin
 if new.username is distinct from old.username then
  if old.username_changed_at is not null and now()<old.username_changed_at+interval '7 days' then raise exception 'Username can only be changed once every 7 days.'; end if;
  if old.username_changed_at is null and now()>old.created_at+interval '7 days' then new.username_changed_at:=now(); elsif old.username_changed_at is null then new.username_changed_at:=null; end if;
 end if; return new; end; $$;
drop trigger if exists gamedock_username_cooldown on public.profiles;
create trigger gamedock_username_cooldown before update of username on public.profiles for each row execute function public.gamedock_enforce_username_cooldown();

create or replace function public.gamedock_set_player_pin(p_user_id uuid,p_pin text,p_recovery_code text,p_auth_email text) returns void language plpgsql security definer set search_path=public,extensions as $$ begin
 if p_pin !~ '^[A-Za-z0-9]{8,32}$' then raise exception 'PIN must contain 8–32 letters and numbers.'; end if;
 insert into public.gamedock_player_credentials(user_id,pin_hash,recovery_hash,auth_email) values(p_user_id,extensions.crypt(p_pin,extensions.gen_salt('bf',12)),extensions.crypt(p_recovery_code,extensions.gen_salt('bf',12)),p_auth_email)
 on conflict(user_id) do nothing; if not found then raise exception 'A PIN is already configured. Use Change PIN instead.'; end if; end; $$;
revoke all on function public.gamedock_set_player_pin(uuid,text,text,text) from public,anon,authenticated; grant execute on function public.gamedock_set_player_pin(uuid,text,text,text) to service_role;

create or replace function public.gamedock_check_player_pin(p_username text,p_pin text) returns table(user_id uuid,auth_email text) language plpgsql security definer set search_path=public,extensions as $$ declare c public.gamedock_player_credentials%rowtype; begin
 select cred.* into c from public.gamedock_player_credentials cred join public.profiles p on p.id=cred.user_id where lower(p.username)=lower(trim(p_username));
 if not found then raise exception 'Username or PIN is incorrect.'; end if;
 if c.locked_until is not null and c.locked_until>now() then return; end if;
 if extensions.crypt(p_pin,c.pin_hash)=c.pin_hash then update public.gamedock_player_credentials set failed_attempts=0,locked_until=null where gamedock_player_credentials.user_id=c.user_id; return query select c.user_id,c.auth_email;
 else update public.gamedock_player_credentials set failed_attempts=failed_attempts+1,locked_until=case when failed_attempts+1>=8 then now()+interval '15 minutes' else locked_until end where gamedock_player_credentials.user_id=c.user_id; return; end if; end; $$;
revoke all on function public.gamedock_check_player_pin(text,text) from public,anon,authenticated; grant execute on function public.gamedock_check_player_pin(text,text) to service_role;

create or replace function public.gamedock_check_recovery(p_username text,p_recovery_code text) returns table(user_id uuid,auth_email text) language plpgsql security definer set search_path=public,extensions as $$ declare c public.gamedock_player_credentials%rowtype; begin
 select cred.* into c from public.gamedock_player_credentials cred join public.profiles p on p.id=cred.user_id where lower(p.username)=lower(trim(p_username));
 if not found then raise exception 'Username or recovery code is incorrect.'; end if;
 if c.recovery_locked_until is not null and c.recovery_locked_until>now() then raise exception 'Recovery is temporarily locked. Try again later.'; end if;
 if extensions.crypt(p_recovery_code,c.recovery_hash)<>c.recovery_hash then
  update public.gamedock_player_credentials set recovery_failed_attempts=recovery_failed_attempts+1,recovery_locked_until=case when recovery_failed_attempts+1>=5 then now()+interval '30 minutes' else recovery_locked_until end where gamedock_player_credentials.user_id=c.user_id;
  raise exception 'Username or recovery code is incorrect.';
 end if;
 update public.gamedock_player_credentials set recovery_failed_attempts=0,recovery_locked_until=null where gamedock_player_credentials.user_id=c.user_id;
 return query select c.user_id,c.auth_email; end; $$;
revoke all on function public.gamedock_check_recovery(text,text) from public,anon,authenticated; grant execute on function public.gamedock_check_recovery(text,text) to service_role;

create or replace function public.gamedock_update_recovery(p_user_id uuid,p_pin text,p_recovery_code text) returns void language plpgsql security definer set search_path=public,extensions as $$ begin
 if p_pin !~ '^[A-Za-z0-9]{8,32}$' then raise exception 'PIN must contain 8–32 letters and numbers.'; end if;
 update public.gamedock_player_credentials set pin_hash=extensions.crypt(p_pin,extensions.gen_salt('bf',12)),recovery_hash=extensions.crypt(p_recovery_code,extensions.gen_salt('bf',12)),failed_attempts=0,locked_until=null,updated_at=now() where user_id=p_user_id;
 if not found then raise exception 'Player account not found.'; end if; end; $$;
revoke all on function public.gamedock_update_recovery(uuid,text,text) from public,anon,authenticated; grant execute on function public.gamedock_update_recovery(uuid,text,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('profile-avatars','profile-avatars',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Profile avatars are publicly readable" on storage.objects;
create policy "Profile avatars are publicly readable" on storage.objects for select to anon,authenticated using(bucket_id='profile-avatars');
drop policy if exists "Players upload their own profile avatars" on storage.objects;
create policy "Players upload their own profile avatars" on storage.objects for insert to authenticated with check(bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Players update their own profile avatars" on storage.objects;
create policy "Players update their own profile avatars" on storage.objects for update to authenticated using(bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Players delete their own profile avatars" on storage.objects;
create policy "Players delete their own profile avatars" on storage.objects for delete to authenticated using(bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
notify pgrst,'reload schema';
create table if not exists public.gamedock_email_verifications(user_id uuid primary key references auth.users(id) on delete cascade,email text not null,code_hash text not null,expires_at timestamptz not null,attempts int not null default 0,created_at timestamptz not null default now());
alter table public.gamedock_email_verifications enable row level security;
revoke all on public.gamedock_email_verifications from anon,authenticated;
grant select,insert,update,delete on public.gamedock_email_verifications to service_role;

create or replace function public.gamedock_change_player_pin(p_user_id uuid,p_current_pin text,p_new_pin text,p_recovery_code text) returns text language plpgsql security definer set search_path=public,extensions as $$ declare c public.gamedock_player_credentials%rowtype; next_code text; begin
 if p_new_pin !~ '^[A-Za-z0-9]{8,32}$' then raise exception 'PIN must contain 8–32 letters and numbers.'; end if;
 select * into c from public.gamedock_player_credentials where user_id=p_user_id for update;
 if not found or extensions.crypt(p_current_pin,c.pin_hash)<>c.pin_hash then raise exception 'Current PIN is incorrect.'; end if;
 update public.gamedock_player_credentials set pin_hash=extensions.crypt(p_new_pin,extensions.gen_salt('bf',12)),recovery_hash=extensions.crypt(p_recovery_code,extensions.gen_salt('bf',12)),failed_attempts=0,locked_until=null,recovery_failed_attempts=0,recovery_locked_until=null,updated_at=now() where user_id=p_user_id;
 return c.auth_email; end; $$;
revoke all on function public.gamedock_change_player_pin(uuid,text,text,text) from public,anon,authenticated; grant execute on function public.gamedock_change_player_pin(uuid,text,text,text) to service_role;
