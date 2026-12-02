import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { endpointNames, handle } from './functions.ts';

describe('backend framework', () => {
  it('registers every server function', () => {
    assert.deepEqual(endpointNames().sort(), Object.values(endpoints).sort());
  });

  it('rejects a room code outside the alphabet', () => {
    const result = handle(endpoints.checkRoomCode, { roomCode: '23456O' });
    assert.equal(result.status, 422);
    assert.equal(result.body.error.code, 'validation_error');
  });

  it('leaves a valid call unimplemented', () => {
    const result = handle(endpoints.closeRoomCode, { roomCode: '234567' });
    assert.equal(result.status, 501);
    assert.equal(result.body.error.code, 'not_implemented');
  });

  it('requires updated_at on a save and refuses a player', () => {
    const missing = handle(endpoints.saveGame, { roomCode: '234567', document: '{}', role: 'gm' });
    assert.equal(missing.status, 422);
    const player = handle(endpoints.saveGame, {
      roomCode: '234567',
      updatedAt: '2026-12-02T00:00:00.000Z',
      document: '{}',
      role: 'player',
    });
    assert.equal(player.status, 422);
    const gm = handle(endpoints.saveGame, {
      roomCode: '234567',
      updatedAt: '2026-12-02T00:00:00.000Z',
      document: '{}',
      role: 'gm',
    });
    assert.equal(gm.status, 501);
  });

  it('names the year-end job', () => {
    assert.equal(handle(endpoints.expireRooms, {}).status, 501);
    assert.equal(handle(endpoints.deleteRoom, { roomCode: '234567' }).status, 501);
  });
});
