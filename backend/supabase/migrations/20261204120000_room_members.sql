-- Players who joined a room. A code joins as a player. GMs are also recorded here.
-- anon and authenticated cannot read or write this table.

create table public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id text not null,
  email text not null,
  name text not null default '',
  role text not null check (role in ('gm', 'player')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (room_id, user_id)
);

comment on table public.room_members is
  'Accounts in a room. role is gm or player. left_at keeps the record after the account leaves.';

alter table public.room_members enable row level security;
alter table public.room_members force row level security;

revoke all on table public.room_members from public, anon, authenticated;
