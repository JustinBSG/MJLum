-- Keep the membership representation in sync in the same transaction as GM writes.
create function public.sync_gm_membership() returns trigger
language plpgsql set search_path = public as $$
begin
  if TG_OP = 'DELETE' then
    update public.room_members set role = 'player'
      where room_id = old.room_id and user_id = old.user_id::text and role = 'gm';
    return old;
  end if;
  insert into public.room_members (room_id, user_id, email, name, role, joined_at, left_at)
    values (new.room_id, new.user_id::text, new.email, new.name, 'gm', now(), null)
  on conflict (room_id, user_id) do update
    set email = excluded.email, name = excluded.name, role = 'gm', left_at = null;
  return new;
end;
$$;
revoke all on function public.sync_gm_membership() from public, anon, authenticated;
create trigger gm_membership after insert or update or delete on public.room_gms
  for each row execute function public.sync_gm_membership();

insert into public.room_members (room_id, user_id, email, name, role, joined_at)
select g.room_id, g.user_id::text, g.email, g.name, 'gm', r.created_at
from public.room_gms g join public.rooms r on r.id = g.room_id
on conflict (room_id, user_id) do update set role = 'gm', left_at = null;
