create table public.room_notice_outbox (
  event_key text primary key,
  notice jsonb not null,
  sent_at timestamptz,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.room_notice_outbox enable row level security;
alter table public.room_notice_outbox force row level security;
revoke all on public.room_notice_outbox from public,anon,authenticated;

create function public.queue_room_notice() returns trigger
language plpgsql set search_path=public as $$
declare r public.rooms; why text; recipients jsonb; event text;
begin
  if TG_OP='DELETE' then
    r:=old; why:=case when current_setting('mjlum.notice_reason',true)='expired' then 'expired' else 'manual' end;
  else
    r:=new;
    if not exists(select 1 from jsonb_array_elements(old.document->'archived') g where g->>'id' is not null
      and g->>'id' is distinct from new.document->'open'->>'id'
      and not exists(select 1 from jsonb_array_elements(new.document->'archived') n where n->>'id'=g->>'id')) then return new; end if;
    why:=case when current_setting('mjlum.notice_reason',true)='history' then 'history' else 'past-game' end;
  end if;
  select coalesce(jsonb_agg(email order by email),'[]') into recipients from (
    select distinct email from public.room_members where room_id=r.id and left_at is null and email<>''
  ) members;
  event:=r.id::text||':'||why||':'||(floor(extract(epoch from r.updated_at)*1000))::bigint::text;
  insert into public.room_notice_outbox(event_key,notice)
    values(event,jsonb_build_object('eventKey',event,'to',recipients,'reason',why,'roomId',r.id,'roomName',r.name))
    on conflict(event_key) do nothing;
  if TG_OP='DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function public.queue_room_notice() from public,anon,authenticated;
create trigger deleted_room_notice before delete on public.rooms for each row execute function public.queue_room_notice();
create trigger changed_history_notice after update on public.rooms for each row execute function public.queue_room_notice();

-- Preserve the existing RPC contract, adding an optional operation reason.
alter function public.save_room_document(uuid,text,timestamptz,jsonb) rename to save_room_document_internal;
create function public.save_room_document(p_room uuid,p_user text,p_expected timestamptz,p_document jsonb,p_notice text default '')
returns setof public.rooms language plpgsql set search_path=public as $$
begin
  perform set_config('mjlum.notice_reason',p_notice,true);
  return query select * from public.save_room_document_internal(p_room,p_user,p_expected,p_document);
end;
$$;
revoke all on function public.save_room_document(uuid,text,timestamptz,jsonb,text) from public,anon,authenticated;
grant execute on function public.save_room_document(uuid,text,timestamptz,jsonb,text) to service_role;

drop function public.delete_room_authorized(uuid,text);
create function public.delete_room_authorized(p_room uuid,p_actor text,p_reason text default 'manual') returns void
language plpgsql set search_path=public as $$
begin
  perform 1 from public.rooms where id=p_room for update;
  if not found then return; end if;
  if p_actor is not null and not exists(select 1 from public.room_members where room_id=p_room and user_id=p_actor and role='gm' and left_at is null) then raise insufficient_privilege; end if;
  perform set_config('mjlum.notice_reason',p_reason,true);
  delete from public.rooms where id=p_room;
end;
$$;
revoke all on function public.delete_room_authorized(uuid,text,text) from public,anon,authenticated;
grant execute on function public.delete_room_authorized(uuid,text,text) to service_role;
