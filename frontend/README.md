# Frontend

The Version 2 web client. Cloudflare Workers serves this site as a static Expo web export. The scorekeeper screens, the hand engine, settlement, and statistics live here. The server lives in `backend/`.

`npm run build:cloudflare` writes `dist/`. `wrangler.jsonc` serves that directory and returns `index.html` for a client route, so a refresh still loads the app. Deploy steps are in [DEPLOY.md](DEPLOY.md). The browser receives the Supabase URL and the public anon key. It does not receive the service-role key.

Until a room is bound, a refresh still clears the in-memory game. `createCloudRepositories` is the cloud `SessionRepository` and `RuleRepository`. `v2/ui` binds that room.

The 3 December entry decision is in the [release record](../docs/releases/v2.0.0.md). The first screen is login, by a Google account or an email verification code. The same email is one account. The user enters their name on the first login only. A later login does not ask again. A room does not ask for a separate name, and seats use only the account name. The name can later be changed on the room-list setting page. It may use any characters or emoji, and its length is under 20. That page also covers delete account, rename, change logo, the room code, delete room, kick, and promoting or demoting a GM. After login, the account sees the rooms it has joined and its role in each one, or only the create-room and enter-by-code controls when it has joined none. Creating a room opens that room. A go back button returns to the list. A session that is still signed in skips login and reopens the previously open room, and lands on the room list when that reopen is over 24 hours. A closed or replaced link or code does not let a new account join. A share link requires login, then the name entry when this is the first login, then that room. A code or a link joins a logged-in account as a player. The game room's setting page is where a user leaves the room. A room may have more than one GM and is not capped at two. The entry screens on `v2/ui` are the earlier flow until they are changed.

```bash
npm test
npx tsc --noEmit
npm run build:cloudflare
```
