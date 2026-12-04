create function public.join_room_member(p_room uuid, p_user text, p_email text, p_name text, p_now timestamptz)
returns text language plpgsql set search_path = public as $$
declare existing public.room_members;
begin
  perform 1 from public.rooms where id = p_room for update;
  if not found then raise exception 'Unknown room'; end if;
  select * into existing from public.room_members where room_id = p_room and user_id = p_user;
  if found and existing.left_at is null then
    update public.room_members set email = p_email, name = coalesce(nullif(p_name, ''), name)
      where room_id = p_room and user_id = p_user;
    return existing.role;
  end if;
  insert into public.room_members(room_id, user_id, email, name, role, joined_at, left_at)
    values(p_room, p_user, p_email, p_name, 'player', p_now, null)
    on conflict(room_id, user_id) do update set email=excluded.email, name=excluded.name,
      role='player', joined_at=p_now, left_at=null;
  return 'player';
end;
$$;

create function public.change_room_member(p_room uuid, p_actor text, p_action text, p_user text, p_role text, p_confirm boolean, p_now timestamptz)
returns text language plpgsql set search_path = public as $$
declare target public.room_members; successor public.room_members; doc jsonb; open_game jsonb;
begin
  select document into doc from public.rooms where id = p_room for update;
  if not found then return 'absent'; end if;
  if p_action <> 'leave' and not exists(select 1 from public.room_members where room_id=p_room and user_id=p_actor and role='gm' and left_at is null) then
    raise insufficient_privilege using message='A current GM is required';
  end if;
  if p_action = 'leave' and p_user <> p_actor then raise insufficient_privilege; end if;
  select * into target from public.room_members where room_id=p_room and user_id=p_user and left_at is null;
  if not found then return 'absent'; end if;
  if p_action = 'role' then
    if p_role not in ('gm','player') then raise exception 'Invalid role'; end if;
    if target.role='gm' and p_role='player' and not exists(select 1 from public.room_members where room_id=p_room and user_id<>p_user and role='gm' and left_at is null) then return 'last-gm'; end if;
    update public.room_members set role=p_role where room_id=p_room and user_id=p_user;
    if p_role='gm' then
      insert into public.room_gms(room_id,user_id,email,name) values(p_room,p_user::uuid,target.email,target.name)
        on conflict(room_id,user_id) do update set email=excluded.email,name=excluded.name;
    else delete from public.room_gms where room_id=p_room and user_id=p_user::uuid; end if;
    update public.rooms set updated_at=p_now where id=p_room;
    return 'ok';
  end if;
  if p_action not in ('leave','kick') then raise exception 'Invalid member action'; end if;
  if p_action='kick' and not p_confirm and not exists(select 1 from public.room_members where room_id=p_room and user_id<>p_user and left_at is null) then return 'confirm'; end if;
  update public.room_members set left_at=p_now where room_id=p_room and user_id=p_user;
  delete from public.room_gms where room_id=p_room and user_id=p_user::uuid;
  if not exists(select 1 from public.room_members where room_id=p_room and left_at is null) then
    delete from public.rooms where id=p_room; return 'deleted';
  end if;
  if not exists(select 1 from public.room_members where room_id=p_room and role='gm' and left_at is null) then
    select * into successor from public.room_members where room_id=p_room and left_at is null order by joined_at,user_id limit 1;
    insert into public.room_gms(room_id,user_id,email,name) values(p_room,successor.user_id::uuid,successor.email,successor.name);
  end if;
  open_game := doc->'open';
  if jsonb_typeof(open_game->'players')='array' and jsonb_typeof(open_game->'seats')='array' then
    open_game := jsonb_set(open_game,'{seats}', coalesce((select jsonb_agg(case when exists(
      select 1 from jsonb_array_elements(open_game->'players') p where p->>'accountId'=p_user and p->>'id'=s->>'playerId'
    ) then jsonb_set(s,'{playerId}','null') else s end) from jsonb_array_elements(open_game->'seats') s),'[]'));
    if exists(select 1 from jsonb_array_elements(open_game->'players') p where p->>'accountId'=p_user and p->>'id'=open_game->>'dealerId') then
      open_game:=jsonb_set(open_game,'{dealerId}','null');
    end if;
    doc:=jsonb_set(doc,'{open}',open_game);
  end if;
  update public.rooms set document=doc,updated_at=p_now where id=p_room;
  return case when p_action='kick' then 'kicked' else 'left' end;
end;
$$;
revoke all on function public.join_room_member(uuid,text,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.change_room_member(uuid,text,text,text,text,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.join_room_member(uuid,text,text,text,timestamptz) to service_role;
grant execute on function public.change_room_member(uuid,text,text,text,text,boolean,timestamptz) to service_role;
