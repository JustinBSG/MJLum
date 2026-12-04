create function public.save_room_document(p_room uuid,p_user text,p_expected timestamptz,p_document jsonb)
returns setof public.rooms language plpgsql set search_path = public as $$
declare current_room public.rooms; game jsonb;
begin
  select * into current_room from public.rooms where id=p_room for update;
  if not found then return; end if;
  if not exists(select 1 from public.room_members where room_id=p_room and user_id=p_user and role='gm' and left_at is null) then
    raise insufficient_privilege using message='A current GM is required';
  end if;
  if current_room.updated_at <> p_expected then return; end if;
  game:=p_document->'open';
  if jsonb_typeof(game->'players')='array' and jsonb_typeof(game->'seats')='array' then
    if exists(select 1 from jsonb_array_elements(game->'seats') s where s->>'playerId' is not null and not exists(
      select 1 from jsonb_array_elements(game->'players') p join public.room_members m on m.user_id=p->>'accountId'
      where p->>'id'=s->>'playerId' and m.room_id=p_room and m.left_at is null
    )) then raise exception 'Seats must belong to active room accounts'; end if;
    if exists(select p->>'accountId' from jsonb_array_elements(game->'players') p where p ? 'accountId' group by p->>'accountId' having count(*)>1) then
      raise exception 'Duplicate game account';
    end if;
    game:=jsonb_set(game,'{players}',coalesce((select jsonb_agg(case when m.user_id is null then p else jsonb_set(p,'{name}',to_jsonb(m.name)) end)
      from jsonb_array_elements(game->'players') p left join public.room_members m on m.room_id=p_room and m.user_id=p->>'accountId'),'[]'));
    p_document:=jsonb_set(p_document,'{open}',game);
  end if;
  return query update public.rooms set document=p_document where id=p_room returning *;
end;
$$;
revoke all on function public.save_room_document(uuid,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.save_room_document(uuid,text,timestamptz,jsonb) to service_role;
