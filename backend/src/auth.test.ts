import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { verifyAccessToken } from './auth.ts';

describe('GM login', () => {
  it('reads the GM from GoTrue with the anon key', async () => {
    const seen: { url: string; authorization: string; apikey: string }[] = [];
    const identity = await verifyAccessToken({
      url: 'https://example.supabase.co/',
      anonKey: 'anon',
      accessToken: 'user-token',
      fetchImpl: async (url, init) => {
        const authorization = init.headers.authorization;
        const apikey = init.headers.apikey;
        if (authorization === undefined || apikey === undefined) throw new Error('missing header');
        seen.push({ url, authorization, apikey });
        return { ok: true, status: 200, json: async () => ({ id: 'user-1', email: 'gm@example.com' }) };
      },
    });
    assert.deepEqual(identity, { userId: 'user-1', email: 'gm@example.com' });
    assert.equal(seen[0]?.url, 'https://example.supabase.co/auth/v1/user');
    assert.equal(seen[0]?.authorization, 'Bearer user-token');
    assert.equal(seen[0]?.apikey, 'anon');
  });

  it('refuses a token GoTrue does not accept', async () => {
    const identity = await verifyAccessToken({
      url: 'https://example.supabase.co',
      anonKey: 'anon',
      accessToken: 'nope',
      fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({}) }),
    });
    assert.equal(identity, null);
  });

  it('does not record a mail address in the project config', () => {
    const config = readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8');
    const smtp = config.slice(config.indexOf('[auth.email.smtp]'));
    assert.match(config, /\[auth\.external\.google\]/);
    assert.match(smtp, /host = "smtp\.gmail\.com"/);
    assert.match(smtp, /enabled = false/);
    assert.match(smtp, /env\(GM_MAIL_FROM\)/);
    assert.doesNotMatch(config, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  });
});
