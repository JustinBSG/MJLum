import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { loginMethods } from '../contract.ts';
import { readPublicConfig } from './public-config.ts';

describe('login screen', () => {
  it('offers Google or an email code and nothing else', () => {
    assert.deepEqual(loginMethods, ['google', 'email-code']);
  });

  it('reads only the public Supabase URL and anon key', () => {
    assert.equal(readPublicConfig({}), null);
    const config = readPublicConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'https://example.supabase.co/',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon',
    });
    assert.equal(config?.url, 'https://example.supabase.co');
    assert.equal(config?.anonKey, 'anon');
  });
});
