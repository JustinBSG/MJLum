import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isRoomCode, endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { isShareToken, shareLink, shareToken } from './share.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const player = { userId: 'user-2', email: 'player@example.com' };

describe('share link', () => {
  it('issues a long token that is not the room code', () => {
    const token = shareToken();
    assert.equal(token.length, 32);
    assert.notEqual(token, shareToken());
    assert.equal(isShareToken(token), true);
    assert.equal(isRoomCode(token), false);
    assert.equal(shareLink('https://mjlum.example/', token), `https://mjlum.example/join/${token}`);
  });

  it('joins a logged-in account as a player and disables the link when the code closes', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-04T03:00:00.000Z') });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const token = String(record(created.body).shareToken);
    assert.equal(isRoomCode(token), false);
    const joined = await handle(endpoints.checkRoomCode, { shareToken: token, role: 'player' }, { gm: player });
    assert.equal(joined.status, 200);
    assert.equal(record(joined.body).role, 'player');
    const signedOut = await handle(endpoints.checkRoomCode, { shareToken: token });
    assert.equal(signedOut.status, 401);
    await handle(endpoints.closeRoomCode, { roomCode: '222222' }, { gm });
    const closed = await handle(endpoints.checkRoomCode, { shareToken: token, role: 'player' }, { gm: player });
    assert.equal(closed.status, 404);
    assert.equal(errorCode(closed.body), 'share_unavailable');
  });
});

function record(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null) return {};
  return body as Record<string, unknown>;
}

function errorCode(body: unknown): string {
  const error = record(record(body).error);
  return String(error.code);
}
