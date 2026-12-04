-- Membership checks run without granting browsers access to room tables.
create function public.can_receive_room(topic text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.room_members m
    where 'room:' || m.room_id::text = topic
      and m.user_id = auth.uid()::text and m.left_at is null
  );
$$;
revoke all on function public.can_receive_room(text) from public, anon;
grant execute on function public.can_receive_room(text) to authenticated;
create policy room_member_broadcast_read on realtime.messages
  for select to authenticated
  using (extension = 'broadcast' and public.can_receive_room(realtime.topic()));
-- No INSERT policy: clients cannot publish authoritative room changes.
