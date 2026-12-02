import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { endpointNames, handle } from './functions.ts';

describe('backend framework', () => {
  it('registers every server function', () => {
    assert.deepEqual(endpointNames().sort(), Object.values(endpoints).sort());
  });

  it('rejects a room code outside the alphabet', async () => {
    const result = await handle(endpoints.checkRoomCode, { roomCode: '23456O' });
    assert.equal(result.status, 422);
    assert.equal(errorCode(result.body), 'validation_error');
  });

  it('leaves a valid call unimplemented', async () => {
    const result = await handle(endpoints.deleteRoom, { roomCode: '234567' });
    assert.equal(result.status, 501);
    assert.equal(errorCode(result.body), 'not_implemented');
  });

  it('requires updated_at on a save and refuses a player', async () => {
    const missing = await handle(endpoints.saveGame, { roomCode: '234567', document: '{}', role: 'gm' });
    assert.equal(missing.status, 422);
    const player = await handle(endpoints.saveGame, {
      roomCode: '234567',
      updatedAt: '2026-12-02T00:00:00.000Z',
      document: '{}',
      role: 'player',
    });
    assert.equal(player.status, 422);
    const gm = await handle(endpoints.saveGame, {
      roomCode: '234567',
      updatedAt: '2026-12-02T00:00:00.000Z',
      document: '{}',
      role: 'gm',
    });
    assert.equal(gm.status, 501);
  });

  it('names the year-end job', async () => {
    assert.equal((await handle(endpoints.expireRooms, {})).status, 501);
    assert.equal((await handle(endpoints.deleteRoom, { roomCode: '234567' })).status, 501);
  });
});

function errorCode(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('error' in body)) return '';
  const error = body.error;
  if (typeof error !== 'object' || error === null || !('code' in error)) return '';
  return String(error.code);
}
