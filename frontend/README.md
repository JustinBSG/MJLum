# Frontend

The Version 2 web client. Cloudflare Workers serves this site as a static Expo web export. The scorekeeper screens, the hand engine, settlement, and statistics live here. The server lives in `backend/`.

`npm run build:cloudflare` writes `dist/`. `wrangler.jsonc` serves that directory and returns `index.html` for a client route, so a refresh still loads the app. Deploy steps are in [DEPLOY.md](DEPLOY.md). The browser receives the Supabase URL and the public anon key. It does not receive the service-role key.

A refresh still clears the in-memory game. The cloud room save is not connected yet.

Entry screens for login, create-room, and join are built on `v2/ui` and follow the existing MJLum interface. A first-time user chooses create or join. Create opens login. Join opens the room code, then the role. A room link opens the role screen. Login is a Google account or an email verification code.

```bash
npm test
npx tsc --noEmit
npm run build:cloudflare
```
