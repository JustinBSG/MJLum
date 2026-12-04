alter table public.rooms add column share_token text;

create unique index rooms_share_token_idx on public.rooms (share_token) where share_token is not null;

comment on column public.rooms.share_token is
  'Long share-link token. It is not the 6-character room code. Null means the link is closed.';
