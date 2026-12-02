import { spawnSync } from 'node:child_process';

import { cloudflarePublicEnv } from '../src/hosting.ts';

const branch = process.env.WORKERS_CI_BRANCH ?? process.env.CF_PAGES_BRANCH ?? process.env.GITHUB_REF_NAME ?? 'v2/uat';
const productionBranch = process.env.PRODUCTION_BRANCH ?? 'v2/uat';
const selected = cloudflarePublicEnv(process.env, { branch, productionBranch });
const mode = branch === productionBranch ? 'production' : 'staging';
console.log(`[build-cloudflare] branch ${JSON.stringify(branch)} -> ${mode}`);

const result = spawnSync('npx', ['expo', 'export', '--platform', 'web'], {
  stdio: 'inherit',
  env: { ...process.env, ...selected },
});
process.exit(result.status ?? 1);
