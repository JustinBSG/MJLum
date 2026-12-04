import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { roomName } from './name.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };

describe('room name', () => {
  it('requires a trimmed name under 20 graphemes and stores it', async () => {
    assert.equal(roomName('   '), null);
    assert.equal(roomName(` ${'雀'.repeat(19)} `), '雀'.repeat(19));
    assert.equal(roomName('😀'.repeat(20)), null);
    assert.equal(roomName('  星期五  '), '星期五');

    resetServer();
    configureServer({ random: () => 0, now: () => new Date('2026-12-04T01:00:00.000Z') });
    const missing = await handle(endpoints.generateRoomCode, { create: true }, { gm });
    assert.equal(missing.status, 422);
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '  星期五  ' }, { gm });
    assert.equal(created.status, 200);
    assert.equal(record(created.body).roomName, '星期五');
    const sql = readFileSync(new URL('../supabase/migrations/20261204115400_room_name.sql', import.meta.url), 'utf8');
    assert.match(sql, /add column name text not null/);
  });
});

function record(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null) return {};
  return body as Record<string, unknown>;
}
