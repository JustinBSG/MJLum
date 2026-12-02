# Backend

The Version 2 server. Supabase holds this code and the Postgres database. Edge Functions are the trusted checks. Google sign-in, the email code, and the live update stay on that same Supabase project.

The service-role key stays here. The public site in `frontend/` receives only the public URL and the public anon key.

These functions are the framework. Each one answers `not_implemented` until its feature branch fills it in:

| Function | Feature branch |
|---|---|
| `check-room-code`, `generate-room-code`, `close-room-code` | `v2/features/room-code` |
| `save-game` | `v2/features/cloud-save` and `v2/features/two-gm-save` |
| `delete-room`, `expire-rooms` | `v2/features/retention` |

A player read uses the room code and cannot write. That check belongs in `v2/features/gm-player-access`. The room row belongs in `v2/features/room-database`. GM login uses Supabase Auth on `v2/features/gm-login`.

```bash
npm test
```
