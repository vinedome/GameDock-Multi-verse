-- Fix admin activation when pgcrypto is installed in the extensions schema.
create or replace function public.gamedock_claim_primary_admin(p_code text)
returns void language plpgsql security definer
set search_path = public
as $$
declare b public.gamedock_admin_bootstrap%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in before activating administrator access.';
  end if;

  select * into b
  from public.gamedock_admin_bootstrap
  where id = true
  for update;

  if not found or b.claimed_at is not null then
    raise exception 'The primary administrator activation code has already been used.';
  end if;

  if encode(
    extensions.digest(convert_to(coalesce(p_code, ''), 'UTF8'), 'sha256'),
    'hex'
  ) <> b.code_hash then
    raise exception 'The administrator activation code is incorrect.';
  end if;

  insert into public.gamedock_admins(user_id, role)
  values (auth.uid(), 'owner')
  on conflict (user_id) do nothing;

  update public.gamedock_admin_bootstrap
  set claimed_at = now(),
      code_hash = encode(
        extensions.digest(convert_to(gen_random_uuid()::text, 'UTF8'), 'sha256'),
        'hex'
      )
  where id = true;
end;
$$;

revoke all on function public.gamedock_claim_primary_admin(text) from public;
grant execute on function public.gamedock_claim_primary_admin(text) to authenticated;
