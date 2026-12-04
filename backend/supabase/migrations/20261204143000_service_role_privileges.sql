-- Do not depend on project-specific default table privileges for trusted Edge RPCs.
grant usage on schema public to service_role;
grant all on public.rooms, public.room_codes, public.room_gms, public.room_members,
  public.refused_saves, public.room_notice_outbox to service_role;
