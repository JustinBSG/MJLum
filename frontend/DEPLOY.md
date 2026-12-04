# Deploy the website to Cloudflare Workers

The Version 2 web client in `frontend/` is an Expo web export (`frontend/dist`), served by **Cloudflare Workers static assets**. This is the same shape as the travel bill-splitting site: a static export, no Worker script, and a single-page fallback so a refresh on a client route still loads the app.

The Supabase project is separate. This guide does not create it, and it does not reuse the Travel Bill Splitting database. The browser receives the project URL and the public anon key only. Never put the service-role key in a build variable.

Justin still has to create the Cloudflare Worker and set the build variables. Nothing in this repo is a live Cloudflare account.

## What is in the repo

| File | Purpose |
|---|---|
| `frontend/app.json` | `web.output` is `single`, so `expo export --platform web` writes one `index.html` |
| `frontend/wrangler.jsonc` | Worker name `mjlum`; serves `./dist`; unknown paths return that `index.html` |
| `frontend/scripts/build-cloudflare.mjs` | Copies `PROD_EXPO_PUBLIC_*` or `STAGING_EXPO_PUBLIC_*` into `EXPO_PUBLIC_*`, then exports |

`npm run build:cloudflare` refuses a public variable whose name or value is the service-role key.

## Build locally

From `frontend/`:

```bash
npm ci
npm test
npx tsc --noEmit
npm run build:cloudflare
```

Set the selected public build-variable pair before running the build; an unconfigured export now fails explicitly. The cross-platform script launches the installed Expo CLI using Node. The export writes `frontend/dist`. That directory is not committed. To serve it the way Cloudflare will, from `frontend/`:

```bash
npx wrangler dev
```

That needs a Cloudflare login. It is optional for the unit tests.

## Create the Worker

1. In the Cloudflare dashboard, import `JustinBSG/MJLum`.
2. Set the root directory to `frontend`.
3. Build command: `npm run build:cloudflare`.
4. Deploy command: `npx wrangler deploy`.
5. Set the production branch to `v2/uat`. `main` is not this site.
6. Turn on preview builds. Other branches, including `v2/features/*`, should build as previews.

The Worker name in the dashboard must match `"name"` in `frontend/wrangler.jsonc` (`mjlum`).

## Build variables

Add these under the Worker's build variables. They are public. They are baked into the export.

| Name | Value |
|---|---|
| `PROD_EXPO_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `PROD_EXPO_PUBLIC_SUPABASE_ANON_KEY` | the public anon key |
| `STAGING_EXPO_PUBLIC_SUPABASE_URL` | the staging project URL, when there is one |
| `STAGING_EXPO_PUBLIC_SUPABASE_ANON_KEY` | the staging anon key, when there is one |
| `NODE_VERSION` | `22` |
| `PRODUCTION_BRANCH` | `v2/uat` |

`v2/uat` uses the `PROD_` pair. Every other branch uses the `STAGING_` pair. Do not add `SUPABASE_SERVICE_ROLE_KEY`, and do not add an `EXPO_PUBLIC_` variable that holds it. The build stops if that key would be copied into the site.

The Supabase URL and anon key are recorded when the project exists. This branch does not invent them.

## What is still unprovisioned

- The Cloudflare account, the Worker, and the workers.dev hostname.
- The Supabase project URL and anon key (see `v2/features/room-database`).
- A custom domain, if one is wanted later. DNS on Cloudflare can be added on the Worker after the first deploy.

Pushing `v2/uat` deploys only after the Worker is connected to this repository. Until then, `npm run build:cloudflare` is the local check.

## Remaining hosted work

No staging project/site is configured yet. The owner will handle it later. Follow [the deployment TODO](../docs/TODO.txt) to apply every migration, configure Auth callbacks/SMTP, deploy functions, schedule expiry/notice retries, and record live acceptance. Local placeholder exports are build checks only.
