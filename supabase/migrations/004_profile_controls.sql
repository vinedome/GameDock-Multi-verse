-- GameDock profile controls: safe, additive migration.
-- Run once in Supabase SQL Editor. Existing player profiles are preserved.

alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists username_changed_at timestamptz;

-- Public avatar bucket; uploads are restricted to each signed-in player's folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars','profile-avatars',true,5242880,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Profile avatars are publicly readable" on storage.objects;
create policy "Profile avatars are publicly readable"
on storage.objects for select to anon, authenticated
using (bucket_id = 'profile-avatars');

drop policy if exists "Players upload their own profile avatars" on storage.objects;
create policy "Players upload their own profile avatars"
on storage.objects for insert to authenticated
with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Players update their own profile avatars" on storage.objects;
create policy "Players update their own profile avatars"
on storage.objects for update to authenticated
using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Players delete their own profile avatars" on storage.objects;
create policy "Players delete their own profile avatars"
on storage.objects for delete to authenticated
using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.gamedock_enforce_username_cooldown()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.username is distinct from old.username then
    if old.username_changed_at is not null
       and now() < old.username_changed_at + interval '7 days' then
      raise exception 'Username can only be changed once every 7 days.';
    end if;
    new.username_changed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists gamedock_username_cooldown on public.profiles;
create trigger gamedock_username_cooldown
before update of username on public.profiles
for each row execute function public.gamedock_enforce_username_cooldown();
