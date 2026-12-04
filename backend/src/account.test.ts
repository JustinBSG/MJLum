import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { MemoryRoomStore } from './store.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const early = { userId: 'user-2', email: 'early@example.com' };
const late = { userId: 'user-3', email: 'late@example.com' };
const otherGm = { userId: 'user-4', email: 'other@example.com' };

describe('account settings', () => {
  it('cleans the last room before deleting the authentication identity', async () => {
    resetServer(); const store = new MemoryRoomStore(() => 'only-room');
    const deleted: string[] = [];
    configureServer({ store, random: () => 0, deleteIdentity: async (id) => {
      assert.equal(await store.getById('only-room'), null); deleted.push(id);
    } });
    await handle(endpoints.generateRoomCode, { create: true, name: 'Only' }, { gm });
    assert.equal((await handle(endpoints.deleteAccount, {}, { gm })).status, 200);
    assert.deepEqual(deleted, [gm.userId]);
  });
  it('renames the account stored on the room and rejects an empty name', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    resetServer();
    configureServer({ store, random: () => 0, now: () => new Date('2026-12-04T03:00:00.000Z') });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五', accountName: '阿明' }, { gm });
    const renamed = await handle(endpoints.renameAccount, { name: '  陳大文  ' }, { gm });
    assert.equal(renamed.status, 200);
    assert.equal(record(renamed.body).name, '陳大文');
    const room = await store.getById('room-1');
    assert.equal(room?.members.find((member) => member.userId === gm.userId)?.name, '陳大文');
    assert.equal(room?.gms.find((item) => item.userId === gm.userId)?.name, '陳大文');
    const empty = await handle(endpoints.renameAccount, { name: '   ' }, { gm });
    assert.equal(empty.status, 422);
    const signedOut = await handle(endpoints.renameAccount, { name: '陳大文' });
    assert.equal(signedOut.status, 401);
  });

  it('leaves every room, keeps the record, and promotes the earliest player when that was the only GM', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    resetServer();
    let tick = 0;
    const times = [
      '2026-12-04T03:00:00.000Z',
      '2026-12-04T03:00:01.000Z',
      '2026-12-04T03:00:02.000Z',
      '2026-12-04T03:00:03.000Z',
      '2026-12-04T03:00:04.000Z',
    ];
    configureServer({
      store,
      random: () => 0,
      now: () => new Date(times[Math.min(tick++, times.length - 1)] ?? times[0]!),
    });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '早' }, { gm: early });
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '遲' }, { gm: late });
    const deleted = await handle(endpoints.deleteAccount, {}, { gm });
    assert.equal(deleted.status, 200);
    const room = await store.getById('room-1');
    assert.ok(room);
    assert.equal(room.code, '222222');
    const left = room.members.find((member) => member.userId === gm.userId);
    assert.equal(left?.leftAt, '2026-12-04T03:00:04.000Z');
    assert.equal(room.gms.some((item) => item.userId === gm.userId), false);
    assert.equal(room.members.find((member) => member.userId === early.userId)?.role, 'gm');
    assert.equal(room.members.find((member) => member.userId === late.userId)?.role, 'player');
    const gone = await handle(endpoints.listRooms, {}, { gm });
    assert.deepEqual(record(gone.body).rooms, []);
    const promoted = await handle(endpoints.listRooms, {}, { gm: early });
    assert.equal((record(promoted.body).rooms as { role: string }[])[0]?.role, 'gm');
    const unsigned = await handle(endpoints.checkRoomCode, { roomCode: '222222' });
    assert.equal(unsigned.status, 401);
    assert.equal(record(record(unsigned.body).error).code, 'login_required');
    const stillOpen = await handle(endpoints.checkRoomCode, { roomCode: '222222' }, { gm: early });
    assert.equal(stillOpen.status, 200);
  });

  it('does not promote a player when another GM remains', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    resetServer();
    configureServer({ store, random: () => 0, now: () => new Date('2026-12-04T03:00:00.000Z') });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    await handle(endpoints.checkRoomCode, { roomCode: '222222', name: '另一位' }, { gm: otherGm });
    await handle(endpoints.setMemberRole, { roomId: 'room-1', userId: otherGm.userId, role: 'gm' }, { gm });
    await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '玩家' }, { gm: early });
    await handle(endpoints.deleteAccount, {}, { gm });
    const room = await store.getById('room-1');
    assert.equal(room?.members.find((member) => member.userId === otherGm.userId)?.role, 'gm');
    assert.equal(room?.members.find((member) => member.userId === early.userId)?.role, 'player');
    assert.notEqual(room?.members.find((member) => member.userId === gm.userId)?.leftAt, null);
  });
});

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new Error('expected an object');
  return value as Record<string, unknown>;
}
