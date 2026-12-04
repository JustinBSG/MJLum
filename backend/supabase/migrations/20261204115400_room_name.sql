-- The creator sets the room name. Empty after trim is rejected by the server. There is no generated default.

alter table public.rooms add column name text not null default '';

comment on column public.rooms.name is
  'Room name set by the creator. Length is under 20 graphemes.';
