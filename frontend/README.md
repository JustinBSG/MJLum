# Frontend

The Version 2 web client. Cloudflare Workers serves this site as static files. The scorekeeper screens stay in `app/`. This directory is the room client: where a person enters, and how that client calls the server.

The browser receives the Supabase URL and the public anon key. It does not receive the service-role key.

Entry screens are built on `v2/ui` and follow the existing MJLum interface. A first-time user chooses create or join. Create opens login. Join opens the room code, then the role. A room link opens the role screen. Login is a Google account or an email verification code.

```bash
npm test
```
