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
revoke all on function public.search_sg_game_players(text) from public, anon, authenticated;
revoke all on function public.set_sg_game_privacy_mode(text) from public, anon, authenticated;
revoke all on function public.send_sg_game_message(text, text) from public, anon, authenticated;
revoke all on function public.get_sg_game_messages(text) from public, anon, authenticated;
revoke all on function public.mark_sg_game_messages_read(text) from public, anon, authenticated;
revoke all on function public.get_sg_game_chats() from public, anon, authenticated;
revoke all on function public.get_sg_game_people_summary() from public, anon, authenticated;
revoke all on function public.get_sg_game_system_messages() from public, anon, authenticated;
revoke all on function public.mark_sg_game_system_messages_read() from public, anon, authenticated;

revoke all on public.sg_game_friendships from anon, authenticated;
revoke all on public.sg_game_direct_messages from anon, authenticated;
revoke all on public.sg_game_system_messages from anon, authenticated;

alter table public.sg_game_profiles
  drop constraint if exists sg_game_profiles_avatar_path_valid;

alter table public.sg_game_profiles
  add constraint sg_game_profiles_avatar_path_valid
  check (
    avatar_path is null
    or avatar_path = (id::text || '/avatar')
    or avatar_path ~ ('^managed/' || player_id || '/[A-Za-z0-9_-]+$')
  );

drop policy if exists "SG game creator can manage managed avatars" on storage.objects;
create policy "SG game creator can manage managed avatars"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'sg-game-avatars'
    and name ~ '^managed/[0-9]{4}/[A-Za-z0-9_-]+$'
    and public.is_sg_game_admin()
  )
  with check (
    bucket_id = 'sg-game-avatars'
    and name ~ '^managed/[0-9]{4}/[A-Za-z0-9_-]+$'
    and public.is_sg_game_admin()
  );

create or replace function public.admin_update_sg_game_profile(
  p_player_id text,
  p_nickname text,
  p_avatar_path text,
  p_clear_avatar boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_target_id uuid;
  v_target_player_id text := btrim(coalesce(p_player_id, ''));
  v_nickname text := nullif(btrim(coalesce(p_nickname, '')), '');
  v_old_nickname text;
  v_new_nickname text;
  v_old_avatar_path text;
  v_new_avatar_path text;
  v_clear_avatar boolean := coalesce(p_clear_avatar, false);
begin
  if v_user_id is null or not public.is_sg_game_admin() then
    raise exception using errcode = '42501', message = 'admin_required';
  end if;
  if v_target_player_id !~ '^[0-9]{4}$' then
    raise exception using errcode = 'P0001', message = 'invalid_player_id';
  end if;

  select id, nickname, avatar_path
  into v_target_id, v_old_nickname, v_old_avatar_path
  from public.sg_game_profiles
  where player_id = v_target_player_id;

  if v_target_id is null then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;
  if v_target_id = v_user_id or v_target_player_id = '7777' then
    raise exception using errcode = 'P0001', message = 'cannot_manage_self';
  end if;
  if v_nickname is not null and not public.is_valid_sg_game_nickname(v_nickname) then
    raise exception using errcode = 'P0001', message = 'nickname_invalid';
  end if;
  if v_clear_avatar and p_avatar_path is not null then
    raise exception using errcode = 'P0001', message = 'invalid_avatar_path';
  end if;

  if p_avatar_path is not null then
    if p_avatar_path !~ ('^managed/' || v_target_player_id || '/[A-Za-z0-9_-]+$') then
      raise exception using errcode = 'P0001', message = 'invalid_avatar_path';
    end if;
    if not exists (
      select 1 from storage.objects
      where bucket_id = 'sg-game-avatars'
        and name = p_avatar_path
    ) then
      raise exception using errcode = 'P0001', message = 'avatar_not_found';
    end if;
    v_new_avatar_path := p_avatar_path;
  elsif v_clear_avatar then
    v_new_avatar_path := null;
  else
    v_new_avatar_path := v_old_avatar_path;
  end if;

  v_new_nickname := coalesce(v_nickname, v_old_nickname);
  begin
    update public.sg_game_profiles
    set nickname = v_new_nickname,
        nickname_claimed = case when v_nickname is null then nickname_claimed else true end,
        avatar_path = v_new_avatar_path,
        avatar_moderation_status = case
          when p_avatar_path is not null or v_clear_avatar then 'approved'
          else avatar_moderation_status
        end
    where id = v_target_id;
  exception when unique_violation then
    raise exception using errcode = 'P0001', message = 'nickname_taken';
  end;

  return jsonb_build_object(
    'player_id', v_target_player_id,
    'nickname', v_new_nickname,
    'avatar_path', v_new_avatar_path,
    'previous_avatar_path', v_old_avatar_path
  );
end;
$$;

revoke all on function public.admin_update_sg_game_profile(text, text, text, boolean) from public, anon;
grant execute on function public.admin_update_sg_game_profile(text, text, text, boolean) to authenticated;

create or replace function public.run_sg_game_console_command(p_command text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_command text := btrim(coalesce(p_command, ''));
  v_parts text[];
  v_target text;
  v_amount integer;
  v_player_id uuid;
  v_affected integer := 0;
begin
  if v_user_id is null or not public.is_sg_game_admin() then
    raise exception using errcode = '42501', message = 'admin_required';
  end if;

  v_parts := regexp_match(v_command, '^/money\s+(everyone|[0-9]{4})\s+([0-9]{1,9})$');
  if v_parts is not null then
    v_target := v_parts[1];
    v_amount := v_parts[2]::integer;
    if v_target = 'everyone' then
      update public.sg_game_profiles set coins = v_amount;
    else
      update public.sg_game_profiles set coins = v_amount where player_id = v_target;
      if not found then
        raise exception using errcode = 'P0001', message = 'player_not_found';
      end if;
    end if;
    get diagnostics v_affected = row_count;
    return jsonb_build_object('command', 'money', 'affected', v_affected, 'amount', v_amount);
  end if;

  v_parts := regexp_match(v_command, '^/(ban|unban)\s+(everyone|[0-9]{4})$');
  if v_parts is not null then
    v_target := v_parts[2];
    if v_target = 'everyone' then
      update auth.users u
      set banned_until = case when v_parts[1] = 'ban' then now() + interval '100 years' else null end
      where u.id <> v_user_id;
    else
      select id into v_player_id
      from public.sg_game_profiles
      where player_id = v_target;
      if v_player_id is null then
        raise exception using errcode = 'P0001', message = 'player_not_found';
      end if;
      if v_player_id = v_user_id then
        raise exception using errcode = 'P0001', message = 'cannot_ban_admin';
      end if;
      update auth.users
      set banned_until = case when v_parts[1] = 'ban' then now() + interval '100 years' else null end
      where id = v_player_id;
    end if;
    get diagnostics v_affected = row_count;
    return jsonb_build_object('command', v_parts[1], 'affected', v_affected);
  end if;

  raise exception using errcode = 'P0001', message = 'invalid_console_command';
end;
$$;

revoke all on function public.run_sg_game_console_command(text) from public, anon, authenticated;
grant execute on function public.run_sg_game_console_command(text) to authenticated;
