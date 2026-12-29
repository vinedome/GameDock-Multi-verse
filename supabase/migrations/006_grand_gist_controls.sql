-- Grand Gist: owner-only message edits/deletes. Existing messages are preserved.
alter table public.grand_gist_messages add column if not exists edited_at timestamptz;
create index if not exists grand_gist_messages_player_created_idx on public.grand_gist_messages(player_id, created_at desc);
drop policy if exists "Players edit their own chat messages" on public.grand_gist_messages;
create policy "Players edit their own chat messages" on public.grand_gist_messages
 for update to authenticated using (auth.uid() = player_id) with check (auth.uid() = player_id and char_length(content) between 1 and 250);
drop policy if exists "Players delete their own chat messages" on public.grand_gist_messages;
create policy "Players delete their own chat messages" on public.grand_gist_messages
 for delete to authenticated using (auth.uid() = player_id);
grant update (content, edited_at), delete on public.grand_gist_messages to authenticated;
notify pgrst, 'reload schema';
