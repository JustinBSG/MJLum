import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { ROOM_CODE_ALPHABET } from './contract.ts';
import { generateRoomCode } from './code.ts';
import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';

const NOW = new Date('2026-12-02T01:00:00.000Z');
const gm = { userId: 'user-1', email: 'gm@example.com' };

describe('room code', () => {
  it('issues a code from the alphabet, then checks it', async () => {
    resetServer();
    configureServer({ random: indexes(0), now: () => NOW });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    assert.equal(created.status, 200);
    const body = record(created.body);
    assert.equal(body.roomCode, '222222');
    assert.equal(body.previousCode, null);
    const unsigned = await handle(endpoints.checkRoomCode, { roomCode: '222222' });
    assert.equal(unsigned.status, 401);
    assert.equal(errorCode(unsigned.body), 'login_required');
    const checked = await handle(endpoints.checkRoomCode, { roomCode: '222222' }, { gm });
    assert.equal(checked.status, 200);
    assert.equal(record(checked.body).roomId, body.roomId);
    assert.equal(generateRoomCode(() => 0), '222222');
    for (const character of ROOM_CODE_ALPHABET) {
      assert.equal(/[01OI]/.test(character), false);
    }
  });

  it('disables the previous code when a GM generates a new one', async () => {
    resetServer();
    configureServer({ random: indexesFrom([...Array(6).fill(0), ...Array(6).fill(1)]), now: () => NOW });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const rotated = await handle(endpoints.generateRoomCode, { roomCode: '222222' }, { gm });
    assert.equal(record(rotated.body).roomCode, '333333');
    assert.equal(record(rotated.body).previousCode, '222222');
    const closed = await handle(endpoints.checkRoomCode, { roomCode: '222222' });
    assert.equal(closed.status, 404);
    assert.equal(errorCode(closed.body), 'room_code_closed');
    const open = await handle(endpoints.checkRoomCode, { roomCode: '333333' });
    assert.equal(open.status, 401);
    assert.equal(errorCode(open.body), 'login_required');
  });

  it('closes the current code and leaves the room in place', async () => {
    resetServer();
    configureServer({ random: indexes(0), now: () => NOW });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const roomId = record(created.body).roomId;
    const closed = await handle(endpoints.closeRoomCode, { roomCode: '222222' }, { gm });
    assert.equal(closed.status, 200);
    assert.equal(record(closed.body).closed, true);
    assert.equal(record(closed.body).roomId, roomId);
    const check = await handle(endpoints.checkRoomCode, { roomCode: '222222' });
    assert.equal(errorCode(check.body), 'room_code_closed');
    const again = await handle(endpoints.closeRoomCode, { roomCode: '222222' }, { gm });
    assert.equal(errorCode(again.body), 'room_code_closed');
  });

  it('retries when the first code is already used', async () => {
    resetServer();
    const drawn = [...Array(12).fill(0), ...Array(6).fill(1)];
    configureServer({ random: indexesFrom(drawn), now: () => NOW });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const second = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    assert.equal(record(second.body).roomCode, '333333');
  });

  it('does not treat an unknown code as closed', async () => {
    resetServer();
    const result = await handle(endpoints.checkRoomCode, { roomCode: '234567' });
    assert.equal(result.status, 404);
    assert.equal(errorCode(result.body), 'unknown_room');
  });

  it('ships an edge function for every endpoint', () => {
    for (const name of Object.values(endpoints)) {
      const source = readFileSync(new URL(`../supabase/functions/${name}/index.ts`, import.meta.url), 'utf8');
      assert.match(source, new RegExp(name));
    }
    const sql = readFileSync(new URL('../supabase/migrations/20261202091827_room_code.sql', import.meta.url), 'utf8');
    assert.match(sql, /create table public\.room_codes/);
    assert.match(sql, /revoke all on table public\.room_codes from public, anon, authenticated/);
    assert.doesNotMatch(sql, /create policy/i);
  });
});

function indexes(start: number, count = 6): () => number {
  return indexesFrom(Array.from({ length: count }, () => start));
}

function indexesFrom(values: number[]): () => number {
  let cursor = 0;
  return () => {
    const index = values[Math.min(cursor, values.length - 1)] ?? 0;
    cursor += 1;
    return index / ROOM_CODE_ALPHABET.length;
  };
}

function record(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null) throw new Error('expected an object');
  return body as Record<string, unknown>;
}

function errorCode(body: unknown): string {
  const error = record(record(body).error);
  return String(error.code);
}
