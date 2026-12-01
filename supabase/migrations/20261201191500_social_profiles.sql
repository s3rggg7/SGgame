alter table public.sg_game_profiles
  add column if not exists creator_verified boolean not null default false,
  add column if not exists avatar_moderation_status text not null default 'approved',
  add column if not exists player_id text,
  add column if not exists privacy_mode text not null default 'private';

alter table public.sg_game_profiles
  alter column privacy_mode set default 'private';

update public.sg_game_profiles
set privacy_mode = 'private';

update public.sg_game_profiles
set privacy_mode = 'private';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sg_game_profiles'::regclass
      and conname = 'sg_game_profiles_privacy_mode_valid'
  ) then
    alter table public.sg_game_profiles
      add constraint sg_game_profiles_privacy_mode_valid
      check (privacy_mode in ('private', 'public'));
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sg_game_profiles'::regclass
      and conname = 'sg_game_profiles_avatar_moderation_status_valid'
  ) then
    alter table public.sg_game_profiles
      add constraint sg_game_profiles_avatar_moderation_status_valid
      check (avatar_moderation_status in ('pending', 'approved', 'rejected'));
  end if;
end
$$;

update public.sg_game_profiles p
set creator_verified = exists (
  select 1
  from auth.users u
  where u.id = p.id
    and lower(u.email) = 'sergeizagorodkin082@gmail.com'
);

create or replace function public.sync_sg_game_creator_verified()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.creator_verified := exists (
    select 1
    from auth.users u
    where u.id = new.id
      and lower(u.email) = 'sergeizagorodkin082@gmail.com'
  );
  return new;
end;
$$;

revoke all on function public.sync_sg_game_creator_verified() from public, anon, authenticated;

drop trigger if exists sync_sg_game_creator_verified on public.sg_game_profiles;
create trigger sync_sg_game_creator_verified
  before insert or update of nickname
  on public.sg_game_profiles
  for each row
  execute function public.sync_sg_game_creator_verified();

do $$
declare
  v_profile record;
  v_player_id text;
  v_attempt integer;
begin
  update public.sg_game_profiles p
  set player_id = '7777'
  from auth.users u
  where u.id = p.id
    and lower(u.email) = 'sergeizagorodkin082@gmail.com'
    and p.player_id is distinct from '7777';

  for v_profile in
    select id
    from public.sg_game_profiles
    where player_id is null
    order by created_at, id
  loop
    if (select count(*) from public.sg_game_profiles where player_id is not null) >= 8999 then
      raise exception using errcode = 'P0001', message = 'sg_game_player_id_space_exhausted';
    end if;

    for v_attempt in 1..50 loop
      v_player_id := (floor(random() * 9000)::integer + 1000)::text;
      exit when v_player_id <> '7777' and not exists (
        select 1
        from public.sg_game_profiles
        where player_id = v_player_id
      );
    end loop;

    if v_player_id = '7777' or exists (
      select 1 from public.sg_game_profiles where player_id = v_player_id
    ) then
      select candidates.player_number::text
      into v_player_id
      from generate_series(1000, 9999) as candidates(player_number)
      where candidates.player_number <> 7777
        and not exists (
          select 1
          from public.sg_game_profiles
          where player_id = candidates.player_number::text
        )
      order by random()
      limit 1;
    end if;

    if v_player_id is null then
      raise exception using errcode = 'P0001', message = 'sg_game_player_id_space_exhausted';
    end if;

    update public.sg_game_profiles
    set player_id = v_player_id
    where id = v_profile.id;
  end loop;
end
$$;

alter table public.sg_game_profiles
  alter column player_id set not null;

alter table public.sg_game_profiles
  add constraint sg_game_profiles_player_id_valid
  check (player_id ~ '^[0-9]{4}$');

create unique index if not exists sg_game_profiles_player_id_unique
  on public.sg_game_profiles (player_id);

create or replace function public.assign_sg_game_player_id()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text;
  v_player_id text;
  v_attempt integer;
begin
  if new.player_id is not null then
    return new;
  end if;

  perform pg_advisory_xact_lock(1827364512);

  select lower(email)
  into v_email
  from auth.users
  where id = new.id;

  if v_email = 'sergeizagorodkin082@gmail.com' then
    new.player_id := '7777';
    return new;
  end if;

  if (select count(*) from public.sg_game_profiles where player_id is not null) >= 8999 then
    raise exception using errcode = 'P0001', message = 'sg_game_player_id_space_exhausted';
  end if;

  for v_attempt in 1..50 loop
    v_player_id := (floor(random() * 9000)::integer + 1000)::text;
    exit when v_player_id <> '7777' and not exists (
      select 1
      from public.sg_game_profiles
      where player_id = v_player_id
    );
  end loop;

  if v_player_id = '7777' or exists (
    select 1 from public.sg_game_profiles where player_id = v_player_id
  ) then
    select candidates.player_number::text
    into v_player_id
    from generate_series(1000, 9999) as candidates(player_number)
    where candidates.player_number <> 7777
      and not exists (
        select 1
        from public.sg_game_profiles
        where player_id = candidates.player_number::text
      )
    order by random()
    limit 1;
  end if;

  if v_player_id is null then
    raise exception using errcode = 'P0001', message = 'sg_game_player_id_space_exhausted';
  end if;

  new.player_id := v_player_id;
  return new;
end;
$$;

revoke all on function public.assign_sg_game_player_id() from public, anon, authenticated;

drop trigger if exists assign_sg_game_player_id on public.sg_game_profiles;
create trigger assign_sg_game_player_id
  before insert on public.sg_game_profiles
  for each row
  execute function public.assign_sg_game_player_id();

create table if not exists public.sg_game_friendships (
  requester_id uuid not null references public.sg_game_profiles(id) on delete cascade,
  addressee_id uuid not null references public.sg_game_profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

create index if not exists sg_game_friendships_addressee_status_idx
  on public.sg_game_friendships (addressee_id, status);

alter table public.sg_game_friendships enable row level security;
revoke all on public.sg_game_friendships from anon, authenticated;
grant select on public.sg_game_friendships to authenticated;

drop policy if exists "Players can read their friendships" on public.sg_game_friendships;
create policy "Players can read their friendships"
  on public.sg_game_friendships for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

create table if not exists public.sg_game_direct_messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null references public.sg_game_profiles(id) on delete cascade,
  recipient_id uuid not null references public.sg_game_profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists sg_game_direct_messages_sender_created_idx
  on public.sg_game_direct_messages (sender_id, created_at desc, id desc);
create index if not exists sg_game_direct_messages_recipient_created_idx
  on public.sg_game_direct_messages (recipient_id, created_at desc, id desc);

alter table public.sg_game_direct_messages enable row level security;
revoke all on public.sg_game_direct_messages from anon, authenticated;
grant select on public.sg_game_direct_messages to authenticated;

drop policy if exists "Players can read their direct messages" on public.sg_game_direct_messages;
create policy "Players can read their direct messages"
  on public.sg_game_direct_messages for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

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

create or replace function public.get_sg_game_leaderboard()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_result jsonb;
begin
  with ranked as (
    select
      p.id,
      p.player_id,
      p.nickname,
      p.avatar_path,
      p.avatar_moderation_status,
      p.creator_verified,
      coalesce((
        select sum((value)::integer)
        from jsonb_each_text(p.cards)
      ), 0)::integer as card_count,
      dense_rank() over (
        order by coalesce((
          select sum((value)::integer)
          from jsonb_each_text(p.cards)
        ), 0) desc
      )::integer as position
    from public.sg_game_profiles p
  )
  select jsonb_build_object(
    'top', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', id,
          'player_id', player_id,
          'nickname', nickname,
          'avatar_path', case
            when avatar_moderation_status = 'approved' then avatar_path
            else null
          end,
          'creator_verified', creator_verified,
          'card_count', card_count,
          'position', position
        )
        order by position, nickname
      )
      from ranked
      where position <= 100
    ), '[]'::jsonb),
    'mine', (
      select jsonb_build_object(
        'id', id,
        'player_id', player_id,
        'nickname', nickname,
        'avatar_path', case
          when avatar_moderation_status = 'approved' then avatar_path
          else null
        end,
        'creator_verified', creator_verified,
        'card_count', card_count,
        'position', position
      )
      from ranked
      where id = v_user_id
      limit 1
    )
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_sg_game_leaderboard() from public, anon;
grant execute on function public.get_sg_game_leaderboard() to anon, authenticated;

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
  where length(btrim(coalesce(p_query, ''))) >= 2
    and p.id is distinct from auth.uid()
    and (
      p.player_id = btrim(p_query)
      or strpos(lower(p.nickname), lower(btrim(p_query))) > 0
    )
  order by
    case when p.player_id = btrim(p_query) then 0 else 1 end,
    p.nickname
  limit 20;
$$;

revoke all on function public.search_sg_game_players(text) from public;
grant execute on function public.search_sg_game_players(text) to anon, authenticated;

create or replace function public.set_sg_game_privacy_mode(p_privacy_mode text)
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
  if p_privacy_mode is null or p_privacy_mode not in ('private', 'public') then
    raise exception using errcode = 'P0001', message = 'invalid_privacy_mode';
  end if;

  update public.sg_game_profiles
  set privacy_mode = p_privacy_mode
  where id = v_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'profile_not_found';
  end if;

  return jsonb_build_object('privacy_mode', p_privacy_mode);
end;
$$;

revoke all on function public.set_sg_game_privacy_mode(text) from public, anon;
grant execute on function public.set_sg_game_privacy_mode(text) to authenticated;

create or replace function public.request_sg_game_friend(p_player_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_friend_id uuid;
  v_status text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;

  select id into v_friend_id
  from public.sg_game_profiles
  where player_id = btrim(p_player_id);

  if v_friend_id is null or v_friend_id = v_user_id then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;

  if exists (
    select 1 from public.sg_game_friendships
    where status = 'accepted'
      and (
        (requester_id = v_user_id and addressee_id = v_friend_id)
        or (requester_id = v_friend_id and addressee_id = v_user_id)
      )
  ) then
    return jsonb_build_object('status', 'accepted');
  end if;

  update public.sg_game_friendships
  set status = 'accepted'
  where requester_id = v_friend_id
    and addressee_id = v_user_id
    and status = 'pending';

  if found then
    return jsonb_build_object('status', 'accepted');
  end if;

  insert into public.sg_game_friendships as existing_friendship (requester_id, addressee_id)
  values (v_user_id, v_friend_id)
  on conflict (requester_id, addressee_id) do update
    set status = case
      when existing_friendship.status = 'declined' then 'pending'
      else existing_friendship.status
    end
  returning status into v_status;

  return jsonb_build_object('status', v_status);
end;
$$;

revoke all on function public.request_sg_game_friend(text) from public, anon;
grant execute on function public.request_sg_game_friend(text) to authenticated;

create or replace function public.respond_sg_game_friend(p_player_id text, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_friend_id uuid;
  v_status text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;

  select id into v_friend_id
  from public.sg_game_profiles
  where player_id = btrim(p_player_id);

  if v_friend_id is null or v_friend_id = v_user_id then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;

  update public.sg_game_friendships
  set status = case when p_accept then 'accepted' else 'declined' end
  where requester_id = v_friend_id
    and addressee_id = v_user_id
    and status = 'pending'
  returning status into v_status;

  if v_status is null then
    select status into v_status
    from public.sg_game_friendships
    where requester_id = v_user_id
      and addressee_id = v_friend_id;
  end if;

  if v_status is null then
    raise exception using errcode = 'P0001', message = 'friend_request_not_found';
  end if;

  return jsonb_build_object('status', v_status);
end;
$$;

revoke all on function public.respond_sg_game_friend(text, boolean) from public, anon;
grant execute on function public.respond_sg_game_friend(text, boolean) to authenticated;

create or replace function public.remove_sg_game_friend(p_player_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_friend_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;

  select id into v_friend_id
  from public.sg_game_profiles
  where player_id = btrim(p_player_id);

  if v_friend_id is null or v_friend_id = v_user_id then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;

  delete from public.sg_game_friendships
  where status = 'accepted'
    and (
      (requester_id = v_user_id and addressee_id = v_friend_id)
      or (requester_id = v_friend_id and addressee_id = v_user_id)
    );

  return jsonb_build_object('removed', found);
end;
$$;

revoke all on function public.remove_sg_game_friend(text) from public, anon;
grant execute on function public.remove_sg_game_friend(text) to authenticated;

create or replace function public.send_sg_game_message(p_player_id text, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_recipient_id uuid;
  v_privacy_mode text;
  v_body text := btrim(p_body);
  v_message_id bigint;
  v_created_at timestamptz;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'authentication_required';
  end if;
  if v_body is null or char_length(v_body) not between 1 and 3000 then
    raise exception using errcode = 'P0001', message = 'invalid_message';
  end if;

  select id, privacy_mode
  into v_recipient_id, v_privacy_mode
  from public.sg_game_profiles
  where player_id = btrim(p_player_id);

  if v_recipient_id is null or v_recipient_id = v_user_id then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;

  if v_privacy_mode = 'private' and not exists (
    select 1
    from public.sg_game_friendships f
    where f.status = 'accepted'
      and (
        (f.requester_id = v_user_id and f.addressee_id = v_recipient_id)
        or (f.requester_id = v_recipient_id and f.addressee_id = v_user_id)
      )
  ) then
    raise exception using errcode = 'P0001', message = 'recipient_private';
  end if;

  insert into public.sg_game_direct_messages (sender_id, recipient_id, body)
  values (v_user_id, v_recipient_id, v_body)
  returning id, created_at into v_message_id, v_created_at;

  return jsonb_build_object(
    'id', v_message_id,
    'body', v_body,
    'created_at', v_created_at
  );
end;
$$;

revoke all on function public.send_sg_game_message(text, text) from public, anon;
grant execute on function public.send_sg_game_message(text, text) to authenticated;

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

  select id into v_peer_id
  from public.sg_game_profiles
  where player_id = btrim(p_player_id);

  if v_peer_id is null or v_peer_id = v_user_id then
    raise exception using errcode = 'P0001', message = 'player_not_found';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', messages.id,
      'body', messages.body,
      'created_at', messages.created_at,
      'mine', messages.sender_id = v_user_id
    )
    order by messages.created_at, messages.id
  ), '[]'::jsonb)
  into v_messages
  from public.sg_game_direct_messages messages
  where (messages.sender_id = v_user_id and messages.recipient_id = v_peer_id)
     or (messages.sender_id = v_peer_id and messages.recipient_id = v_user_id);

  return v_messages;
end;
$$;

revoke all on function public.get_sg_game_messages(text) from public, anon;
grant execute on function public.get_sg_game_messages(text) to authenticated;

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
      'last_message_at', latest.created_at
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
