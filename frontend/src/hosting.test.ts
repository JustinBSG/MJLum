import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { cloudflarePublicEnv, requirePublicBuildConfig } from './hosting.ts';

describe('cloudflare static host', () => {
  it('rejects disconnected release exports and server-role tokens even without a matching secret env', () => {
    assert.throws(() => requirePublicBuildConfig({}), /public URL/);
    const token = `header.${btoa(JSON.stringify({ role: 'service_role' }))}.signature`;
    assert.throws(() => cloudflarePublicEnv({ PROD_EXPO_PUBLIC_SUPABASE_ANON_KEY: token }, { branch: 'v2/uat', productionBranch: 'v2/uat' }), /service-role/);
  });
  it('serves the Expo web export as a single-page app', () => {
    const app = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as {
      expo: { web: { output: string } };
    };
    const wrangler = parseJsonc(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')) as {
      name: string;
      main?: string;
      assets: { directory: string; not_found_handling: string };
    };
    assert.equal(app.expo.web.output, 'single');
    assert.equal(wrangler.name, 'mjlum');
    assert.equal(wrangler.main, undefined);
    assert.equal(wrangler.assets.directory, './dist');
    assert.equal(wrangler.assets.not_found_handling, 'single-page-application');
  });

  it('bakes the public url and anon key, and refuses the service-role key', () => {
    const production = cloudflarePublicEnv(
      {
        PROD_EXPO_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
        PROD_EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon',
        STAGING_EXPO_PUBLIC_SUPABASE_URL: 'https://staging.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'secret',
      },
      { branch: 'v2/uat', productionBranch: 'v2/uat' },
    );
    assert.deepEqual(production, {
      EXPO_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon',
    });

    const staging = cloudflarePublicEnv(
      { STAGING_EXPO_PUBLIC_SUPABASE_ANON_KEY: 'staging-anon' },
      { branch: 'v2/features/website', productionBranch: 'v2/uat' },
    );
    assert.deepEqual(staging, { EXPO_PUBLIC_SUPABASE_ANON_KEY: 'staging-anon' });

    assert.throws(
      () =>
        cloudflarePublicEnv(
          { PROD_EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: 'secret' },
          { branch: 'v2/uat', productionBranch: 'v2/uat' },
        ),
      /service-role key/,
    );
    assert.throws(
      () =>
        cloudflarePublicEnv(
          {
            PROD_EXPO_PUBLIC_SUPABASE_ANON_KEY: 'secret',
            SUPABASE_SERVICE_ROLE_KEY: 'secret',
          },
          { branch: 'v2/uat', productionBranch: 'v2/uat' },
        ),
      /service-role key/,
    );
  });
});

function parseJsonc(source: string): unknown {
  const withoutBlock = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const withoutLine = withoutBlock
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');
  return JSON.parse(withoutLine);
}
