import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { googleSignInUrl, requestEmailCode, verifyEmailCode } from './auth.ts';
import { publicConfig } from './config.ts';

const config = publicConfig({ url: 'https://example.supabase.co', anonKey: 'anon' });

describe('GM login client', () => {
  it('keeps Google sign-in separate from the email code', async () => {
    const google = new URL(googleSignInUrl(config, 'http://localhost:8081'));
    assert.equal(google.pathname, '/auth/v1/authorize');
    assert.equal(google.searchParams.get('provider'), 'google');
    assert.equal(google.searchParams.get('redirect_to'), 'http://localhost:8081');

    const seen: { url: string; authorization: string; body: string }[] = [];
    await requestEmailCode(config, 'gm@example.com', async (url, init) => {
      const authorization = init.headers.authorization;
      if (authorization === undefined) throw new Error('missing authorization');
      seen.push({ url, authorization, body: init.body ?? '' });
      return { status: 200, json: async () => ({}) };
    });
    assert.equal(seen[0]?.url, 'https://example.supabase.co/auth/v1/otp');
    assert.equal(seen[0]?.authorization, 'Bearer anon');
    assert.equal(seen[0]?.body, '{"email":"gm@example.com","create_user":true}');

    const session = await verifyEmailCode(config, 'gm@example.com', '123456', async (url) => {
      assert.equal(url, 'https://example.supabase.co/auth/v1/verify');
      return {
        status: 200,
        json: async () => ({ access_token: 'user-token', user: { id: 'user-1', email: 'gm@example.com' } }),
      };
    });
    assert.equal(session.accessToken, 'user-token');
    assert.equal(session.userId, 'user-1');
  });

  it('does not put the service-role key on the login call', () => {
    assert.throws(() => publicConfig({ url: 'https://example.supabase.co', anonKey: 'anon', serviceRoleKey: 'secret' }));
  });
});
