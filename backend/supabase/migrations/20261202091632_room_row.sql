-- One room row for a new MJLum Supabase project.
-- Do not reuse the Travel Bill Splitting database.
-- Do not point Version 1 SQLite at this project.
-- anon and authenticated have no privileges. Edge Functions use the service role.
-- The browser must not receive that key.

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  document jsonb not null,
  constraint rooms_code_shape check (
    code is null
    or code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
  ),
  constraint rooms_document_shape check (
    jsonb_typeof(document) = 'object'
    and document ? 'open'
    and jsonb_typeof(document -> 'archived') = 'array'
    and jsonb_typeof(document -> 'rules') = 'object'
    and jsonb_typeof(document -> 'rules' -> 'saved') = 'array'
    and document -> 'rules' ? 'active'
    and document ? 'dice'
  )
);

comment on table public.rooms is
  'One game room. document is the open game, past games, rules, and the latest dice roll.';

comment on column public.rooms.expires_at is
  'One year after created_at. The retention job reads this column.';

create unique index rooms_active_code_idx on public.rooms (code) where code is not null;

create index rooms_expires_at_idx on public.rooms (expires_at);

alter table public.rooms enable row level security;
alter table public.rooms force row level security;

revoke all on table public.rooms from public, anon, authenticated;
