# Backend

Supabase Edge Functions enforce login, active room membership and GM-only writes.
The room document holds the open game, archives, rules and dice. Browser database
roles have no direct access to protected tables. Apply all migrations before
deploying the new functions; see [setup](supabase/README.md).

Room members use stable account IDs. A code/link only admits a player; it never
grants GM access. Current members keep their role. Invitation changes do not
disable member reads/saves. Atomic RPCs enforce expected versions, active seats,
leave/kick/succession and GM permission under a room lock.

Realtime carries private invalidation hints; authorized read-room fetches state.
Deletion/history notices are queued transactionally. The expiry job also retries
up to 25 pending notices. Missing SMTP configuration leaves notices pending.

Run independently from this directory:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm exec --yes --package=deno@2 -- deno check supabase/functions/_shared/serve.ts
```

Tests include PostgreSQL-compatible migration/RPC execution with PGlite and a
service-role fixture. They do not replace hosted GoTrue, SMTP or Realtime tests.
The admin key remains server-side. See [remaining deployment work](../docs/TODO.txt).
