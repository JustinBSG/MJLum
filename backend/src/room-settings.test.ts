import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { emptyDocument } from './room.ts';
import { MemoryRoomStore } from './store.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const early = { userId: 'user-2', email: 'early@example.com' };
const late = { userId: 'user-3', email: 'late@example.com' };

describe('game room settings', () => {
  it('deletes the room when the only GM leaves and nobody remains', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    resetServer();
    configureServer({ store, random: () => 0, now: () => new Date('2026-12-04T04:00:00.000Z') });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = text(record(created.body).roomId);
    const left = await handle(endpoints.leaveRoom, { roomId }, { gm });
    assert.equal(left.status, 200);
    assert.equal(record(left.body).deleted, true);
    assert.equal(await store.getById(roomId), null);
    const check = await handle(endpoints.checkRoomCode, { roomCode: '222222' });
    assert.equal(check.status, 404);
  });

  it('promotes the earliest player when the only GM leaves', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    resetServer();
    let tick = 0;
    const times = [
      '2026-12-04T04:00:00.000Z',
      '2026-12-04T04:00:01.000Z',
      '2026-12-04T04:00:02.000Z',
      '2026-12-04T04:00:03.000Z',
      '2026-12-04T04:00:04.000Z',
    ];
    configureServer({
      store,
      random: () => 0,
      now: () => new Date(times[Math.min(tick++, times.length - 1)] ?? times[0]!),
    });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = text(record(created.body).roomId);
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '早' }, { gm: early });
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '遲' }, { gm: late });
    const left = await handle(endpoints.leaveRoom, { roomId }, { gm });
    assert.equal(record(left.body).deleted, false);
    const room = await store.getById(roomId);
    assert.equal(room?.members.find((member) => member.userId === gm.userId)?.leftAt, '2026-12-04T04:00:04.000Z');
    assert.equal(room?.members.find((member) => member.userId === early.userId)?.role, 'gm');
    assert.equal(room?.members.find((member) => member.userId === late.userId)?.role, 'player');
  });

  it('lets a GM promote and demote, and refuses to remove the last GM', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    resetServer();
    configureServer({ store, random: () => 0, now: () => new Date('2026-12-04T04:00:00.000Z') });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = text(record(created.body).roomId);
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '早' }, { gm: early });
    const promoted = await handle(endpoints.setMemberRole, { roomId, userId: early.userId, role: 'gm' }, { gm });
    assert.equal(promoted.status, 200);
    const room = await store.getById(roomId);
    assert.equal(room?.members.find((member) => member.userId === gm.userId)?.role, 'gm');
    assert.equal(room?.members.find((member) => member.userId === early.userId)?.role, 'gm');
    const demoted = await handle(endpoints.setMemberRole, { roomId, userId: gm.userId, role: 'player' }, { gm: early });
    assert.equal(demoted.status, 200);
    const last = await handle(endpoints.setMemberRole, { roomId, userId: early.userId, role: 'player' }, { gm: early });
    assert.equal(last.status, 409);
    assert.equal(errorCode(last.body), 'last_gm');
    const playerKick = await handle(endpoints.kickMember, { roomId, userId: early.userId }, { gm });
    assert.equal(playerKick.status, 403);
  });

  it('asks before a kick that would delete the room, then deletes it', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    resetServer();
    configureServer({ store, random: () => 0, now: () => new Date('2026-12-04T04:00:00.000Z') });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = text(record(created.body).roomId);
    const asked = await handle(endpoints.kickMember, { roomId, userId: gm.userId }, { gm });
    assert.equal(asked.status, 409);
    assert.equal(errorCode(asked.body), 'confirm_delete');
    assert.ok(await store.getById(roomId));
    const kicked = await handle(endpoints.kickMember, { roomId, userId: gm.userId, confirm: true }, { gm });
    assert.equal(kicked.status, 200);
    assert.equal(record(kicked.body).deleted, true);
    assert.equal(await store.getById(roomId), null);
  });

  it('clears past games and keeps the open game for a GM only', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-04T04:00:00.000Z') });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = text(record(created.body).roomId);
    const updatedAt = text(record(created.body).updatedAt);
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '早' }, { gm: early });
    const document = { ...emptyDocument(), open: { id: 'live' }, archived: [{ id: 'past' }] };
    const saved = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt, document: JSON.stringify(document), role: 'gm' },
      { gm },
    );
    assert.equal(saved.status, 200);
    const refused = await handle(endpoints.clearHistory, { roomId }, { gm: early });
    assert.equal(refused.status, 403);
    const cleared = await handle(endpoints.clearHistory, { roomId }, { gm });
    assert.equal(cleared.status, 200);
    const kept = record(record(cleared.body).document);
    assert.deepEqual(kept.archived, []);
    assert.equal(record(kept.open).id, 'live');
  });

  it('issues a new code from the room after the current code is closed', async () => {
    resetServer();
    let calls = 0;
    configureServer({
      random: () => {
        calls += 1;
        return calls <= 6 ? 0 : 1 / 32;
      },
      now: () => new Date('2026-12-04T04:00:00.000Z'),
    });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = text(record(created.body).roomId);
    await handle(endpoints.closeRoomCode, { roomCode: '222222' }, { gm });
    const issued = await handle(endpoints.generateRoomCode, { roomId }, { gm });
    assert.equal(issued.status, 200);
    assert.equal(record(issued.body).roomCode, '333333');
    const player = await handle(endpoints.generateRoomCode, { roomId }, { gm: early });
    assert.equal(player.status, 403);
    await handle(endpoints.closeRoomCode, { roomCode: '333333' }, { gm });
    const removed = await handle(endpoints.deleteRoom, { roomId }, { gm });
    assert.equal(removed.status, 200);
    assert.equal(record(removed.body).deleted, true);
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

function errorCode(body: unknown): string {
  const error = record(record(body).error);
  if (typeof error.code !== 'string') throw new Error('expected an error code');
  return error.code;
}
