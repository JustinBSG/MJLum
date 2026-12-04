import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { emptyDocument } from './room.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const player = { userId: 'user-2', email: 'player@example.com' };

describe('scorekeeper room', () => {
  it('saves by stable membership after invitations close', async () => {
    resetServer(); configureServer({ random: () => 0 });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: 'Room' }, { gm });
    const roomId = record(created.body).roomId;
    await handle(endpoints.closeRoomCode, { roomCode: '222222' }, { gm });
    const read = await handle(endpoints.readRoom, { roomId }, { gm });
    const saved = await handle(endpoints.saveGame, { roomId, roomCode: '', role: 'gm', updatedAt: record(read.body).updatedAt, document: JSON.stringify(emptyDocument()) }, { gm });
    assert.equal(saved.status, 200);
  });
  it('lets a member read the room after the code is closed', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-04T05:00:00.000Z') });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = text(record(created.body).roomId);
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '阿強' }, { gm: player });
    await handle(endpoints.closeRoomCode, { roomCode: '222222' }, { gm });
    const closed = await handle(endpoints.checkRoomCode, { roomCode: '222222' }, { gm });
    assert.equal(closed.status, 404);
    const read = await handle(endpoints.readRoom, { roomId }, { gm: player });
    assert.equal(read.status, 200);
    assert.equal(record(read.body).roomName, '星期五');
    assert.equal(record(record(read.body).document).open, null);
    const stranger = await handle(endpoints.readRoom, { roomId }, { gm: { userId: 'user-9', email: 'nope@example.com' } });
    assert.equal(stranger.status, 403);
    const signedOut = await handle(endpoints.readRoom, { roomId });
    assert.equal(signedOut.status, 401);
  });
});

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new Error('expected an object');
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('expected text');
  return value;
}
