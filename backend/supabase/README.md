# Supabase setup

The owner will provision the separate MJLum project later. No hosted migration,
deployment or live delivery is claimed by the local fixes. Follow [TODO](../../docs/TODO.txt).

After creating the staging project, from backend:

```bash
npx supabase link --project-ref <ref>
npx supabase db push
npx supabase functions deploy
```

Apply every migration, including GM membership synchronization/backfill, room
version trigger, private Realtime authorization, atomic membership/save/invitation
RPCs, current-account name propagation, notification outbox and service-role grants.
Only trusted server RPCs may change protected data. The schema intentionally gives
anon/authenticated no direct room-table privileges. Realtime SELECT uses active
membership; clients receive no game document through notification payloads.

Configure SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
ALLOWED_ORIGINS, CRON_SECRET, GM_MAIL_FROM and GM_MAIL_APP_PASSWORD in the appropriate
server settings. Configure Google OAuth and SMTP in Auth, the actual site/callback
allowlist, and the accepted 6-digit/600-second/60-second/30-per-hour email rules.
Never place the service-role or SMTP secrets in EXPO_PUBLIC variables or Git.

Schedule expire-rooms with the correct gateway authorization and x-cron-secret.
It deletes calendar-year-expired rooms and flushes pending notification jobs.
room_notice_outbox retains notices after room deletion and records successful
delivery. SMTP is at-least-once; a crash between SMTP acceptance and sent_at update
can result in another delivery. Test the real provider and job retry behavior.

Auth profiles use mjlum_name/mjlum_logo user metadata. The server resolves account
names from verified Auth users. New seats use account IDs; do not automatically
match older unbound players by display name. Preserve archives during upgrades.
