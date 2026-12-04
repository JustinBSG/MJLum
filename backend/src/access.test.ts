import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const other = { userId: 'user-2', email: 'other@example.com' };

describe('GM and player access', () => {
  it('lets a player read and refuses a player write', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-02T01:00:00.000Z') });
    await handle(endpoints.generateRoomCode, { create: true, name: '阿明' }, { gm });
    const unsigned = await handle(endpoints.checkRoomCode, { roomCode: '222222' });
    assert.equal(unsigned.status, 401);
    assert.equal(errorCode(unsigned.body), 'login_required');
    const playerAccount = { userId: 'user-2', email: 'player@example.com' };
    const read = await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'player', name: '阿明' }, { gm: playerAccount });
    assert.equal(read.status, 200);
    const player = await handle(endpoints.saveGame, {
      roomCode: '222222',
      updatedAt: '2026-12-02T01:00:00.000Z',
      document: '{}',
      role: 'player',
    });
    assert.equal(player.status, 422);
    assert.equal(errorCode(player.body), 'validation_error');
  });

  it('refuses a write from someone who is not a GM of the room', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-02T01:00:00.000Z') });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const stranger = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt: '2026-12-02T01:00:00.000Z', document: '{}', role: 'gm' },
      { gm: other },
    );
    assert.equal(stranger.status, 403);
    assert.equal(errorCode(stranger.body), 'not_a_gm');
    const anon = await handle(endpoints.closeRoomCode, { roomCode: '222222' });
    assert.equal(errorCode(anon.body), 'gm_required');
  });

  it('never grants GM access from a requested or omitted join role', async () => {
    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-02T01:00:00.000Z') });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const joined = await handle(endpoints.checkRoomCode, { roomCode: '222222', name: '阿強' }, { gm: other });
    assert.equal(joined.status, 200);
    assert.equal((joined.body as { role: string }).role, 'player');
    const forged = await handle(endpoints.checkRoomCode, { roomCode: '222222', role: 'gm' }, { gm: other });
    assert.equal((forged.body as { role: string }).role, 'player');
    const save = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt: '2026-12-02T01:00:00.000Z', document: '{}', role: 'gm' },
      { gm: other },
    );
    assert.equal(save.status, 403);
  });

  it('locks the GM table away from the browser roles', () => {
    const sql = readFileSync(new URL('../supabase/migrations/20261202092152_room_gms.sql', import.meta.url), 'utf8');
    assert.match(sql, /create table public\.room_gms/);
    assert.match(sql, /revoke all on table public\.room_gms from public, anon, authenticated/);
    assert.doesNotMatch(sql, /create policy/i);
  });
});

function errorCode(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('error' in body)) return '';
  const error = body.error;
  if (typeof error !== 'object' || error === null || !('code' in error)) return '';
  return String(error.code);
}
