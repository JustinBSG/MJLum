import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { googleSignInUrl, requestEmailCode, verifyEmailCode, oauthSession, validateSession, saveProfile } from './auth.ts';
import { publicConfig } from './config.ts';

const config = publicConfig({ url: 'https://example.supabase.co', anonKey: 'anon' });

describe('GM login client', () => {
  it('persists the first profile in Auth metadata and restores it on later login', async () => {
    const session = { userId: 'user', email: 'name@example.invalid', accessToken: 'token' };
    const saved = await saveProfile(config, session, '👨‍👩‍👧‍👦 Name', undefined, async (_url, init) => {
      assert.equal(init.method, 'PUT');
      const metadata = JSON.parse(init.body!).data;
      assert.equal(metadata.mjlum_logo, '👨‍👩‍👧‍👦');
      return { status: 200, json: async () => ({ id: session.userId, email: session.email, user_metadata: metadata }) };
    });
    assert.equal(saved.name, '👨‍👩‍👧‍👦 Name');
  });
  it('validates OAuth callbacks and renews expired sessions', async () => {
    const user = { id: 'verified', email: 'verified@example.invalid', user_metadata: { mjlum_name: 'Name' } };
    const session = await oauthSession(config, '#access_token=token&refresh_token=refresh&expires_in=3600', async (url) => {
      assert.ok(url.endsWith('/auth/v1/user'));
      return { status: 200, json: async () => user };
    });
    assert.equal(session?.userId, 'verified');
    assert.equal(session?.name, 'Name');
    const refreshed = await validateSession(config, { ...session!, expiresAt: 1 }, async (url, init) => {
      assert.ok(url.endsWith('grant_type=refresh_token'));
      assert.equal(JSON.parse(init.body!).refresh_token, 'refresh');
      return { status: 200, json: async () => ({ access_token: 'new', refresh_token: 'rotated', expires_in: 3600, user }) };
    });
    assert.equal(refreshed?.refreshToken, 'rotated');
  });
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
