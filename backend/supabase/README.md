# Supabase project

This is a new MJLum project. It is not the Travel Bill Splitting database. Version 1 on iOS and Android stays on the phone's SQLite and is not pointed here.

`config.toml` is the local project file from `supabase init`. `project_id` is `mjlum`. There is no project ref in this repo. Justin creates the hosted project and records its URL and keys.

## Apply the room row

From `backend/`, after the hosted project exists:

```bash
npx supabase link --project-ref <ref>
npx supabase db push
```

The migration `migrations/20261202091632_room_row.sql` creates `public.rooms`. One `jsonb` document holds the open game, past games, that room's rules, and the latest dice roll. `expires_at` is one year after the room is created. `room_codes` keeps every issued code. Replacing or closing a code sets `disabled_at` and leaves the room. A disabled code does not open the room.

`anon` and `authenticated` have no privileges on the table, and row level security is forced on with no policies. Edge Functions use the service role. The browser does not receive that key.

## Server environment

Copy `.env.example` to a file that is not committed and fill it in when the project exists:

| Name | Where it goes |
|---|---|
| `SUPABASE_URL` | Server, and the public site build (`EXPO_PUBLIC_SUPABASE_URL`) |
| `SUPABASE_ANON_KEY` | Public site build only |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only |

The public site build is in [frontend/DEPLOY.md](../../frontend/DEPLOY.md). Do not put the service-role key in an `EXPO_PUBLIC_` variable.

The six functions are implemented. A GM must be logged in to write. `expire-rooms` also needs `CRON_SECRET` in the `x-cron-secret` header. Deploy them with `npx supabase functions deploy` after the project exists. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, and, when the site origin is known, `ALLOWED_ORIGINS`. Set `GM_MAIL_FROM` and `GM_MAIL_APP_PASSWORD` at deploy so delete mail can leave Google. Set `CRON_SECRET` and call `expire-rooms` on a schedule. The mail address is not in this repo.
