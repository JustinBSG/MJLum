# Backend

The Version 2 server. Supabase holds this code and the Postgres database. Edge Functions are the trusted checks. Google sign-in, the email code, and the live update stay on that same Supabase project.

The service-role key stays here. The public site in `frontend/` receives only the public URL and the public anon key.

The room row is `public.rooms`: one JSON document for the open game, past games, rules, and the latest dice roll. `anon` and `authenticated` cannot read or write it. Create the project and apply the migration as described in [supabase/README.md](supabase/README.md). The project is not created yet, and it is not the Travel Bill Splitting database.

`check-room-code`, `generate-room-code`, and `close-room-code` issue, replace, close, and check a code. A GM must be logged in to create, replace, or close a code. A player check is read-only. `save-game` writes the room document for a GM of the room. `delete-room` deletes the room and, in this server, emails every GM. `expire-rooms` does that when the year has ended, and only when `CRON_SECRET` matches. The 3 December decision also tells joined players. The four messages are in [docs/releases/v2.0.0.md](../docs/releases/v2.0.0.md) and are not sent by this server yet. Until `GM_MAIL_FROM` is recorded at deploy, the delete still happens and the mail result is `sender_unprovisioned`.

| Function | Feature branch |
|---|---|
| `check-room-code`, `generate-room-code`, `close-room-code` | `v2/features/room-code` |
| `save-game` | `v2/features/cloud-save` and `v2/features/two-gm-save` |
| `delete-room`, `expire-rooms` | `v2/features/retention` |

A player read uses the room code and cannot write. That check belongs in `v2/features/gm-player-access`. GM login is Google or an email code through Supabase Auth. The email code is delivered by Google SMTP once `GM_MAIL_FROM` is set at deploy. The address is not in this repo. The 3 December decision uses the same email-code rules as Travel Bill Splitting: 6 digits, a 600-second lifetime, a 60-second resend cooldown, and 30 emails per hour. The checked-in Auth scaffold still has a 3600-second lifetime, a 1-second resend gap, and 2 emails per hour. That scaffold is implementation lag. `config.toml` is not changed by this record. The deployed functions need `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Until those are set, a function answers `project_unprovisioned`.

```bash
npm test
```
