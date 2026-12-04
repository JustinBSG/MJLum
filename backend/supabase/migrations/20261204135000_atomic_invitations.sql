create function public.change_room_invitation(p_room uuid,p_code text,p_token text,p_now timestamptz)
returns setof public.rooms language plpgsql set search_path = public as $$
begin
  perform 1 from public.rooms where id=p_room for update;
  if not found then return; end if;
  update public.room_codes set disabled_at=p_now where room_id=p_room and disabled_at is null;
  if p_code is not null then
    insert into public.room_codes(code,room_id) values(p_code,p_room);
  end if;
  return query update public.rooms set code=p_code,share_token=p_token,updated_at=p_now where id=p_room returning *;
end;
$$;
revoke all on function public.change_room_invitation(uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.change_room_invitation(uuid,text,text,timestamptz) to service_role;
