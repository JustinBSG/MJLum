-- Current and disabled room codes. Closing or replacing a code does not delete the room.
-- anon and authenticated have no privileges. Edge Functions use the service role.

create table public.room_codes (
  code text primary key,
  room_id uuid not null references public.rooms (id) on delete cascade,
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint room_codes_shape check (code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$')
);

comment on table public.room_codes is
  'Every code a room has issued. disabled_at is set when the code is replaced or closed.';

create index room_codes_room_id_idx on public.room_codes (room_id);

alter table public.room_codes enable row level security;
alter table public.room_codes force row level security;

revoke all on table public.room_codes from public, anon, authenticated;
