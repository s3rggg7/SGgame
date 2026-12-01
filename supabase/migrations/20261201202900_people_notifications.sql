alter table public.sg_game_direct_messages
  add column if not exists read_at timestamptz;

update public.sg_game_profiles
set privacy_mode = 'private';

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
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;

  with conversations as (
    select
      case when m.sender_id = v_user_id then m.recipient_id else m.sender_id end as peer_id,
      m.body,
      m.created_at,
      m.id
    from public.sg_game_direct_messages m
    where m.sender_id = v_user_id or m.recipient_id = v_user_id
  ),
  latest as (
    select distinct on (peer_id) peer_id, body, created_at
    from conversations
    order by peer_id, created_at desc, id desc
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'player_id', p.player_id,
      'nickname', p.nickname,
      'avatar_path', case
        when p.avatar_moderation_status = 'approved' then p.avatar_path
        else null
      end,
      'privacy_mode', p.privacy_mode,
      'friendship_status', case
        when exists (
          select 1
          from public.sg_game_friendships f
          where f.status = 'accepted'
            and (
              (f.requester_id = v_user_id and f.addressee_id = p.id)
              or (f.requester_id = p.id and f.addressee_id = v_user_id)
            )
        ) then 'accepted'
        else 'none'
      end,
      'last_message', latest.body,
      'last_message_at', latest.created_at,
      'unread_count', (
        select count(*)
        from public.sg_game_direct_messages unread
        where unread.sender_id = p.id
          and unread.recipient_id = v_user_id
          and unread.read_at is null
      )
    )
    order by latest.created_at desc
  ), '[]'::jsonb)
  into v_chats
  from latest
  join public.sg_game_profiles p on p.id = latest.peer_id;

  return v_chats;
end;
$$;

revoke all on function public.get_sg_game_chats() from public, anon;
grant execute on function public.get_sg_game_chats() to authenticated;

create or replace function public.search_sg_game_players(p_query text)
returns table (
  player_id text,
  nickname text,
  avatar_path text,
  creator_verified boolean,
  privacy_mode text,
  friendship_status text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    p.player_id,
    p.nickname,
    case
      when p.avatar_moderation_status = 'approved' then p.avatar_path
      else null
    end,
    p.creator_verified,
    p.privacy_mode,
    case
      when auth.uid() is null then null
      when exists (
        select 1
        from public.sg_game_friendships f
        where f.status = 'accepted'
          and (
            (f.requester_id = auth.uid() and f.addressee_id = p.id)
            or (f.requester_id = p.id and f.addressee_id = auth.uid())
          )
      ) then 'accepted'
      when exists (
        select 1
        from public.sg_game_friendships f
        where f.requester_id = auth.uid()
          and f.addressee_id = p.id
          and f.status = 'pending'
      ) then 'sent'
      when exists (
        select 1
        from public.sg_game_friendships f
        where f.requester_id = p.id
          and f.addressee_id = auth.uid()
          and f.status = 'pending'
      ) then 'received'
      else 'none'
    end
  from public.sg_game_profiles p
  where p.id is distinct from auth.uid()
    and (
      btrim(coalesce(p_query, '')) = ''
      or p.player_id = btrim(p_query)
      or strpos(lower(p.nickname), lower(btrim(p_query))) > 0
    )
  order by
    case
      when btrim(coalesce(p_query, '')) <> ''
       and p.player_id = btrim(p_query) then 0
      else 1
    end,
    p.nickname
  limit 100;
$$;

revoke all on function public.search_sg_game_players(text) from public;
grant execute on function public.search_sg_game_players(text) to anon, authenticated;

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
      select count(*)
      from public.sg_game_friendships f
      where f.addressee_id = v_user_id
        and f.status = 'pending'
    ),
    'unread_messages', (
      select count(*)
      from public.sg_game_direct_messages m
      where m.recipient_id = v_user_id
        and m.read_at is null
    )
  );
end;
$$;

revoke all on function public.get_sg_game_people_summary() from public, anon;
grant execute on function public.get_sg_game_people_summary() to authenticated;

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
