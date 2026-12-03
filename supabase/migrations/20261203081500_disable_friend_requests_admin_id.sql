create or replace function public.is_sg_game_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.sg_game_profiles p
    where p.id = auth.uid()
      and p.player_id = '7777'
  );
$$;

revoke all on function public.is_sg_game_admin() from public, anon, authenticated;
grant execute on function public.is_sg_game_admin() to authenticated;

revoke all on function public.request_sg_game_friend(text) from public, anon, authenticated;
revoke all on function public.respond_sg_game_friend(text, boolean) from public, anon, authenticated;
revoke all on function public.remove_sg_game_friend(text) from public, anon, authenticated;
