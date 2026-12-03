# Frontend

The Version 2 web client. Cloudflare Workers serves this site as a static Expo web export. The scorekeeper screens, the hand engine, settlement, and statistics live here. The server lives in `backend/`.

`npm run build:cloudflare` writes `dist/`. `wrangler.jsonc` serves that directory and returns `index.html` for a client route, so a refresh still loads the app. Deploy steps are in [DEPLOY.md](DEPLOY.md). The browser receives the Supabase URL and the public anon key. It does not receive the service-role key.

Until a room is bound, a refresh still clears the in-memory game. `createCloudRepositories` is the cloud `SessionRepository` and `RuleRepository`. `v2/ui` binds that room.

The 3 December entry decision is in the [release record](../docs/releases/v2.0.0.md). The first screen is login, by a Google account or an email verification code. The email code is 6 digits, lasts 10 minutes (600 seconds), waits 60 seconds before resend, and is capped at 30 emails per hour. The same email is one account. The user enters their name on the first login only, and the logo is set at the same time. The default logo is the first user-perceived character of that name, including a multi-code-point emoji. A later login does not ask again. A room does not ask for a separate account name, and seats use only the account name. The account name may use any characters or emoji, and its length is under 20. Account settings are a button on the room-list page. There the user adjusts only their own account: the name, the logo, rename, and delete account. The creator sets the room name when creating the room. After login, the account sees the rooms it has joined and its role in each one, or only the create-room and enter-by-code controls when it has joined none. Creating a room opens that room. A go back button returns to the list. A still-signed-in session skips login and reopens the previously open room on the 24-hour last-entered rule in the release record: more than 24 hours lands on the room list, and exactly 24 hours still reopens. A closed or replaced link or code does not let a new account join. A share link is `https://<site-origin>/join/<token>`, with a long random token, not the 6-character room code. Opening it requires login, then the name entry when this is the first login, then that room. A code or a link joins a logged-in account as a player. Game-room settings are GM-only. **Still open:** the stay-in-room label, whether leave is an exception to that GM-only rule, and where promote, demote, kick, the room code, and deleting the room sit after account settings are split off. A room may have more than one GM and is not capped at two. The entry screens on `v2/ui` are the earlier flow until they are changed.

```bash
npm test
npx tsc --noEmit
npm run build:cloudflare
```
