create function public.rename_room_account(p_user text,p_name text) returns void
language plpgsql set search_path = public as $$
declare room public.rooms; game jsonb;
begin
  for room in select * from public.rooms where id in (select room_id from public.room_members where user_id=p_user) order by id for update loop
    update public.room_members set name=p_name where room_id=room.id and user_id=p_user;
    update public.room_gms set name=p_name where room_id=room.id and user_id=p_user::uuid;
    game:=room.document->'open';
    if jsonb_typeof(game->'players')='array' then
      game:=jsonb_set(game,'{players}',coalesce((select jsonb_agg(case when p->>'accountId'=p_user then jsonb_set(p,'{name}',to_jsonb(p_name)) else p end) from jsonb_array_elements(game->'players') p),'[]'::jsonb));
      update public.rooms set document=jsonb_set(document,'{open}',game) where id=room.id;
    end if;
  end loop;
end;
$$;
revoke all on function public.rename_room_account(text,text) from public,anon,authenticated;
grant execute on function public.rename_room_account(text,text) to service_role;

