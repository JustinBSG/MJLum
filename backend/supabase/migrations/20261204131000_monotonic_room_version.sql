create function public.advance_room_version() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := greatest(date_trunc('milliseconds', clock_timestamp()), old.updated_at + interval '1 millisecond');
  return new;
end;
$$;
revoke all on function public.advance_room_version() from public, anon, authenticated;
create trigger advance_room_version before update on public.rooms
  for each row execute function public.advance_room_version();
