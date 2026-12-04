import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createRoomClient, liveChannel, publicConfig } from './api.ts';
import { canWrite, isRoomCode } from './contract.ts';
import { nextScreen, openingScreen } from './flow.ts';

describe('frontend framework', () => {
  it('accepts a room code from the travel-app alphabet', () => {
    assert.equal(isRoomCode('234567'), true);
    assert.equal(isRoomCode('23456O'), false);
    assert.equal(isRoomCode('23456'), false);
  });

  it('keeps the service-role key off the public site', () => {
    const config = publicConfig({ url: 'https://example.supabase.co/', anonKey: 'anon' });
    assert.equal(config.url, 'https://example.supabase.co');
    assert.throws(() => publicConfig({ url: 'https://example.supabase.co', anonKey: 'anon', serviceRoleKey: 'secret' }));
  });

  it('asks for a name only when the signed-in account does not have one', () => {
    assert.equal(openingScreen(null), 'login');
    assert.equal(openingScreen({ name: '' }), 'profile');
    assert.equal(openingScreen({ name: '阿明' }), 'rooms');
    assert.equal(nextScreen('login', 'signed-in'), 'profile');
    assert.equal(nextScreen('profile', 'named'), 'rooms');
    assert.equal(nextScreen('rooms', 'open-room'), 'app');
    assert.equal(nextScreen('app', 'back'), 'rooms');
    assert.throws(() => nextScreen('app', 'signed-in'));
    assert.equal(canWrite('gm'), true);
    assert.equal(canWrite('player'), false);
  });

  it('calls the server with the public anon key', async () => {
    const seen: { url: string; authorization: string; body: string }[] = [];
    const client = createRoomClient(publicConfig({ url: 'https://example.supabase.co', anonKey: 'anon' }), async (url, init) => {
      const authorization = init.headers.authorization;
      if (authorization === undefined) throw new Error('missing authorization');
      seen.push({ url, authorization, body: init.body });
      return { status: 501, json: async () => ({ error: { code: 'not_implemented' } }) };
    });
    await client.createRoom('星期五');
    await client.saveGame({ roomCode: '234567', updatedAt: '2026-12-02T00:00:00.000Z', document: '{}' });
    assert.equal(seen[0]?.url, 'https://example.supabase.co/functions/v1/generate-room-code');
    assert.equal(seen[0]?.body, '{"create":true,"name":"星期五"}');
    assert.equal(seen[1]?.url, 'https://example.supabase.co/functions/v1/save-game');
    assert.equal(seen[1]?.authorization, 'Bearer anon');
    assert.match(seen[1]?.body ?? '', /"role":"gm"/);
    assert.equal(liveChannel('234567'), 'room:234567');
  });
});
