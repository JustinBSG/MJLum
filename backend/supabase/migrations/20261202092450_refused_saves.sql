-- A stale save is kept whole, against the room, and is not merged into the current game.
-- anon and authenticated cannot read or write this table.

create table public.refused_saves (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms (id) on delete cascade,
  updated_at_sent timestamptz not null,
  document jsonb not null,
  recorded_at timestamptz not null default now()
);

create index refused_saves_room_id_idx on public.refused_saves (room_id);

alter table public.refused_saves enable row level security;
alter table public.refused_saves force row level security;

revoke all on table public.refused_saves from public, anon, authenticated;
