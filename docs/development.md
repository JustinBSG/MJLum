# Development

This tree is Version 2 · Release 1. The web client is in [frontend/](../frontend/). The server is in [backend/](../backend/). The release record is [v2.0.0](releases/v2.0.0.md). Cloudflare Workers serves the static export; the steps are in [frontend/DEPLOY.md](../frontend/DEPLOY.md). The room row and the Edge Functions are in [backend/supabase/README.md](../backend/supabase/README.md).

Documentation is in English. The app interface remains Traditional Chinese (Hong Kong). The original screen label 現時賽果 means Current Scores; 半銃 means half-discard payment. Other labels are in the [guide glossary](guide.md#interface-and-rule-terminology).

Product rules are in [guide.md](guide.md). Implemented screens are in [features.md](features.md). Visual design is in [the design system](../design-system/mjlum/MASTER.md).

You need Node.js 22.13+ within the 22.x series, or 24.3+ within the 24.x series, and npm.

From `frontend/`:

```powershell
npm ci
npm run web
npm run lint
npm run typecheck
npm test
```

From `backend/`:

```powershell
npm ci
npm run lint
npm run typecheck
npm test
```

Room screens require a successfully authorized cloud binding. Memory adapters are
for tests only. Configure the public development environment and deploy the backend
before exercising hosted rooms. The owner will provision staging later. The
[deployment and acceptance TODO](TODO.md) tracks local verification and pending
hosted checks.
