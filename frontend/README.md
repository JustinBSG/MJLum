# Frontend

The Version 2 web client. Cloudflare Workers serves this site as a static Expo web export. The scorekeeper screens, the hand engine, settlement, and statistics live here. The server lives in `backend/`.

`npm run build:cloudflare` writes `dist/`. `wrangler.jsonc` serves that directory and returns `index.html` for a client route, so a refresh still loads the app. Deploy steps are in [DEPLOY.md](DEPLOY.md). The browser receives the Supabase URL and the public anon key. It does not receive the service-role key.

Until a room is bound, a refresh still clears the in-memory game. `createCloudRepositories` is the cloud `SessionRepository` and `RuleRepository`. `v2/ui` binds that room.

The 3 December entry decision is in the [release record](../docs/releases/v2.0.0.md). The first screen is login, by a Google account or an email verification code. The user enters their name on the first login. After login, the account sees the rooms it has joined and its role in each one, or only the create-room and enter-by-code controls when it has joined none. Creating a room opens that room. A go back button returns to the list. A closed or unknown code says the code is not available anymore. A share link requires login, then enters that room. The game room's setting page is where a user leaves the room and where a GM sets another player's role to GM. The entry screens on `v2/ui` are the earlier flow until they are changed.

```bash
npm test
npx tsc --noEmit
npm run build:cloudflare
```
