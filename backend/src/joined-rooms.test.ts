import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const player = { userId: 'user-2', email: 'player@example.com' };

describe('joined rooms', () => {
  it('lists the creator as GM and joins a code as a player', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-04T02:00:00.000Z') });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    assert.equal(created.status, 200);
    const listed = await handle(endpoints.listRooms, {}, { gm });
    assert.equal(listed.status, 200);
    const rooms = record(listed.body).rooms as { roomName: string; role: string }[];
    assert.equal(rooms.length, 1);
    assert.equal(rooms[0]?.roomName, '星期五');
    assert.equal(rooms[0]?.role, 'gm');

    const joined = await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '阿強' }, { gm: player });
    assert.equal(joined.status, 200);
    assert.equal(record(joined.body).role, 'player');
    const save = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt: '2026-12-04T02:00:00.000Z', document: '{}', role: 'gm' },
      { gm: player },
    );
    assert.equal(save.status, 403);
    const playerList = await handle(endpoints.listRooms, {}, { gm: player });
    const playerRooms = record(playerList.body).rooms as { role: string }[];
    assert.equal(playerRooms[0]?.role, 'player');
    const signedOut = await handle(endpoints.listRooms, {});
    assert.equal(signedOut.status, 401);

    const sql = readFileSync(new URL('../supabase/migrations/20261204120000_room_members.sql', import.meta.url), 'utf8');
    assert.match(sql, /create table public\.room_members/);
    assert.match(sql, /revoke all on table public\.room_members from public, anon, authenticated/);
  });
});

function record(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null) return {};
  return body as Record<string, unknown>;
}
