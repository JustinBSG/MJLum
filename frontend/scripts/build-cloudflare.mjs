import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { cloudflarePublicEnv, requirePublicBuildConfig } from '../src/hosting.ts';

const branch = process.env.WORKERS_CI_BRANCH ?? process.env.CF_PAGES_BRANCH ?? process.env.GITHUB_REF_NAME ?? 'v2/uat';
const productionBranch = process.env.PRODUCTION_BRANCH ?? 'v2/uat';
const selected = cloudflarePublicEnv(process.env, { branch, productionBranch });
requirePublicBuildConfig(selected);
const mode = branch === productionBranch ? 'production' : 'staging';
console.log(`[build-cloudflare] branch ${JSON.stringify(branch)} -> ${mode}`);

const require = createRequire(import.meta.url);
const result = spawnSync(process.execPath, [require.resolve('expo/bin/cli'), 'export', '--platform', 'web'], {
  stdio: 'inherit',
  env: { ...process.env, ...selected },
});
if (result.error) console.error(`[build-cloudflare] ${result.error.message}`);
process.exit(result.status ?? 1);
