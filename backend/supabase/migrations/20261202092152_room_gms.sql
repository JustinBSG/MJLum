-- GMs of a room. A player is not a row here. The browser cannot read or write this table.
-- Where a GM or a player types their name is still unwritten. name is stored when the client sends it.

create table public.room_gms (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null,
  email text not null,
  name text not null default '',
  primary key (room_id, user_id)
);

comment on table public.room_gms is
  'Logged-in GMs who can write this room. Players are not stored here.';

alter table public.room_gms enable row level security;
alter table public.room_gms force row level security;

revoke all on table public.room_gms from public, anon, authenticated;
