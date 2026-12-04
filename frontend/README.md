# Frontend

Expo SDK 58 web client, served as a static SPA on Cloudflare Workers. Room routes
wait for an authorized cloud binding and never substitute an editable local game.
The profile is persisted through Supabase Auth. OAuth callbacks validate the user;
restored sessions renew tokens. Both GM and player log in.

For development, set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in
an ignored .env.local file. The corresponding backend project must be configured.
The initial account logo is the first grapheme; own-account settings allow later
one-grapheme text/emoji logo changes. Upload/crop is not included.

```bash
npm ci
npm run web
npm run lint
npm run typecheck
npm test
```

Production export requires the selected PROD_EXPO_PUBLIC_* or STAGING_EXPO_PUBLIC_*
pair. npm run build:cloudflare uses Node to launch the installed Expo CLI on both
Windows and Linux, rejects missing/privileged public configuration, and writes dist/.
See [deployment](DEPLOY.md). In-memory repositories are test adapters only.

Writes use stable room IDs and version preconditions. Private live hints trigger
authorized refetches; periodic reconciliation handles missed events and membership
changes. Save feedback is shared across mutating screens. History/rules/new-game
transitions use one document commit. A player can browse read-only screens and
leave, while GM-only controls remain disabled.

See [fixes](../docs/v2-uat-fix-log.txt) and [remaining hosted acceptance](../docs/TODO.txt).
