alter table public.sg_game_profiles
  add column if not exists bio text not null default '';

alter table public.sg_game_profiles
  alter column bio set default '',
  alter column privacy_mode set default 'private';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sg_game_profiles'::regclass
      and conname = 'sg_game_profiles_bio_valid'
  ) then
    alter table public.sg_game_profiles
      add constraint sg_game_profiles_bio_valid
      check (
        char_length(bio) <= 280
        and (
          btrim(bio) = ''
          or cardinality(regexp_split_to_array(btrim(bio), '\s+')) <= 20
        )
      );
  end if;
end;
$$;

update public.sg_game_profiles
set privacy_mode = 'private',
    avatar_moderation_status = case
      when avatar_path is not null and avatar_moderation_status = 'pending'
        then 'approved'
      else avatar_moderation_status
    end;

update storage.buckets
set public = true
where id = 'sg-game-avatars';

create or replace function public.set_sg_game_avatar(p_avatar_path text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;
  if p_avatar_path is not null and p_avatar_path <> (v_user_id::text || '/avatar') then
    raise exception using errcode = 'P0001', message = 'invalid_avatar_path';
  end if;

  update public.sg_game_profiles
  set avatar_path = p_avatar_path,
      avatar_moderation_status = 'approved'
  where id = v_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'profile_not_found';
  end if;

  return jsonb_build_object(
    'avatar_path', p_avatar_path,
    'avatar_moderation_status', 'approved'
  );
end;
$$;

revoke all on function public.set_sg_game_avatar(text) from public, anon;
grant execute on function public.set_sg_game_avatar(text) to authenticated;

create or replace function public.get_sg_game_public_profile(p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile jsonb;
begin
  select jsonb_build_object(
    'nickname', p.nickname,
    'player_id', p.player_id,
    'avatar_path', case
      when p.avatar_moderation_status = 'approved' then p.avatar_path
      else null
    end,
    'creator_verified', p.creator_verified,
    'privacy_mode', p.privacy_mode,
    'bio', p.bio,
    'cards', p.cards,
    'is_self', p.id = auth.uid()
  )
  into v_profile
  from public.sg_game_profiles p
  where lower(p.nickname) = lower(btrim(p_nickname))
     or p.player_id = btrim(p_nickname)
  order by case when p.player_id = btrim(p_nickname) then 0 else 1 end
  limit 1;
  return v_profile;
end;
$$;

revoke all on function public.get_sg_game_public_profile(text) from public, anon, authenticated;
grant execute on function public.get_sg_game_public_profile(text) to anon, authenticated;

create or replace function public.set_sg_game_profile_bio(p_bio text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_bio text := btrim(coalesce(p_bio, ''));
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;
  if char_length(v_bio) > 280
     or (v_bio <> '' and cardinality(regexp_split_to_array(v_bio, '\s+')) > 20) then
    raise exception using errcode = 'P0001', message = 'bio_too_long';
  end if;

  update public.sg_game_profiles
  set bio = v_bio
  where id = v_user_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_not_found';
  end if;
  return jsonb_build_object('bio', v_bio);
end;
$$;

revoke all on function public.set_sg_game_profile_bio(text) from public, anon;
grant execute on function public.set_sg_game_profile_bio(text) to authenticated;

create table if not exists public.sg_game_system_messages (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists sg_game_system_messages_recipient_created_idx
  on public.sg_game_system_messages (recipient_id, created_at desc, id desc);

alter table public.sg_game_system_messages enable row level security;
revoke all on public.sg_game_system_messages from anon, authenticated;
grant select on public.sg_game_system_messages to authenticated;
drop policy if exists "Players can read their system messages" on public.sg_game_system_messages;
create policy "Players can read their system messages"
  on public.sg_game_system_messages for select to authenticated
  using (auth.uid() = recipient_id);

create or replace function public.get_sg_game_people_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;
  return jsonb_build_object(
    'incoming_friend_requests', (
      select count(*) from public.sg_game_friendships
      where addressee_id = v_user_id and status = 'pending'
    ),
    'unread_messages', (
      select count(*) from public.sg_game_direct_messages
      where recipient_id = v_user_id and read_at is null
    ),
    'unread_system_messages', (
      select count(*) from public.sg_game_system_messages
      where recipient_id = v_user_id and read_at is null
    )
  );
end;
$$;

revoke all on function public.get_sg_game_people_summary() from public, anon;
grant execute on function public.get_sg_game_people_summary() to authenticated;

create or replace function public.get_sg_game_system_messages()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_messages jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'body', body,
    'created_at', created_at,
    'mine', false,
    'is_system', true
  ) order by created_at, id), '[]'::jsonb)
  into v_messages
  from public.sg_game_system_messages
  where recipient_id = v_user_id;
  return v_messages;
end;
$$;

revoke all on function public.get_sg_game_system_messages() from public, anon;
grant execute on function public.get_sg_game_system_messages() to authenticated;

create or replace function public.mark_sg_game_system_messages_read()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;
  update public.sg_game_system_messages
  set read_at = now()
  where recipient_id = v_user_id and read_at is null;
  return jsonb_build_object('marked', found);
end;
$$;

revoke all on function public.mark_sg_game_system_messages_read() from public, anon;
grant execute on function public.mark_sg_game_system_messages_read() to authenticated;

create or replace function public.get_sg_game_messages(p_player_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_peer_id uuid;
  v_messages jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;

  if p_player_id = 'SYSTEM' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id,
      'body', body,
      'created_at', created_at,
      'mine', false,
      'is_system', true
    ) order by created_at, id), '[]'::jsonb)
    into v_messages
    from public.sg_game_system_messages
    where recipient_id = v_user_id;
    return v_messages;
  end if;

  select id into v_peer_id
  from public.sg_game_profiles
  where player_id = btrim(p_player_id);
  if v_peer_id is null or v_peer_id = v_user_id then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', messages.id,
    'body', messages.body,
    'created_at', messages.created_at,
    'mine', messages.sender_id = v_user_id,
    'is_system', false
  ) order by messages.created_at, messages.id), '[]'::jsonb)
  into v_messages
  from public.sg_game_direct_messages messages
  where (messages.sender_id = v_user_id and messages.recipient_id = v_peer_id)
     or (messages.sender_id = v_peer_id and messages.recipient_id = v_user_id);
  return v_messages;
end;
$$;

revoke all on function public.get_sg_game_messages(text) from public, anon;
grant execute on function public.get_sg_game_messages(text) to authenticated;

create or replace function public.mark_sg_game_messages_read(p_player_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_peer_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;
  if p_player_id = 'SYSTEM' then
    return public.mark_sg_game_system_messages_read();
  end if;

  select id into v_peer_id
  from public.sg_game_profiles
  where player_id = btrim(p_player_id);
  if v_peer_id is null then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;
  update public.sg_game_direct_messages
  set read_at = now()
  where sender_id = v_peer_id
    and recipient_id = v_user_id
    and read_at is null;
  return jsonb_build_object('marked', found);
end;
$$;

revoke all on function public.mark_sg_game_messages_read(text) from public, anon;
grant execute on function public.mark_sg_game_messages_read(text) to authenticated;

create or replace function public.get_sg_game_chats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_chats jsonb;
  v_system_chat jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;

  with conversations as (
    select
      case when m.sender_id = v_user_id then m.recipient_id else m.sender_id end as peer_id,
      m.body, m.created_at, m.id
    from public.sg_game_direct_messages m
    where m.sender_id = v_user_id or m.recipient_id = v_user_id
  ),
  latest as (
    select distinct on (peer_id) peer_id, body, created_at
    from conversations
    order by peer_id, created_at desc, id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'player_id', p.player_id,
    'nickname', p.nickname,
    'avatar_path', case when p.avatar_moderation_status = 'approved' then p.avatar_path else null end,
    'privacy_mode', p.privacy_mode,
    'friendship_status', case when exists (
      select 1 from public.sg_game_friendships f
      where f.status = 'accepted'
        and ((f.requester_id = v_user_id and f.addressee_id = p.id)
          or (f.requester_id = p.id and f.addressee_id = v_user_id))
    ) then 'accepted' else 'none' end,
    'last_message', latest.body,
    'last_message_at', latest.created_at,
    'unread_count', (
      select count(*) from public.sg_game_direct_messages unread
      where unread.sender_id = p.id
        and unread.recipient_id = v_user_id
        and unread.read_at is null
    ),
    'is_system', false
  ) order by latest.created_at desc), '[]'::jsonb)
  into v_chats
  from latest
  join public.sg_game_profiles p on p.id = latest.peer_id;

  select jsonb_build_object(
    'player_id', 'SYSTEM',
    'nickname', 'SG Games',
    'avatar_path', null,
    'privacy_mode', 'private',
    'friendship_status', 'none',
    'last_message', latest.body,
    'last_message_at', latest.created_at,
    'unread_count', (select count(*) from public.sg_game_system_messages where recipient_id = v_user_id and read_at is null),
    'is_system', true
  )
  into v_system_chat
  from public.sg_game_system_messages latest
  where latest.recipient_id = v_user_id
  order by latest.created_at desc, latest.id desc
  limit 1;

  if v_system_chat is not null then
    v_chats := v_chats || jsonb_build_array(v_system_chat);
  end if;
  return v_chats;
end;
$$;

revoke all on function public.get_sg_game_chats() from public, anon;
grant execute on function public.get_sg_game_chats() to authenticated;

create or replace function public.is_sg_game_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = 'sergeizagorodkin082@gmail.com'
  );
$$;

revoke all on function public.is_sg_game_admin() from public, anon;
grant execute on function public.is_sg_game_admin() to authenticated;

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
  v_message text;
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

  v_parts := regexp_match(v_command, '^/say\s+(everyone|[0-9]{4})\s+(.+)$');
  if v_parts is not null then
    v_target := v_parts[1];
    v_message := btrim(v_parts[2]);
    if char_length(v_message) >= 2
       and left(v_message, 1) = '"'
       and right(v_message, 1) = '"' then
      v_message := substr(v_message, 2, char_length(v_message) - 2);
    end if;
    if char_length(v_message) not between 1 and 3000 then
      raise exception using errcode = 'P0001', message = 'invalid_message';
    end if;
    if v_target = 'everyone' then
      insert into public.sg_game_system_messages (recipient_id, body)
      select u.id, v_message from auth.users u;
    else
      select id into v_player_id
      from public.sg_game_profiles
      where player_id = v_target;
      if v_player_id is null then
        raise exception using errcode = 'P0001', message = 'player_not_found';
      end if;
      insert into public.sg_game_system_messages (recipient_id, body)
      values (v_player_id, v_message);
    end if;
    get diagnostics v_affected = row_count;
    return jsonb_build_object('command', 'say', 'affected', v_affected);
  end if;

  raise exception using errcode = 'P0001', message = 'invalid_console_command';
end;
$$;

revoke all on function public.run_sg_game_console_command(text) from public, anon;
grant execute on function public.run_sg_game_console_command(text) to authenticated;
