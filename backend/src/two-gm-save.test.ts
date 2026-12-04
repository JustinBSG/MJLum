import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { emptyDocument } from './room.ts';
import { MemoryRoomStore } from './store.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };
const other = { userId: 'user-2', email: 'other@example.com' };

describe('two GM saves', () => {
  it('accepts only one save for the same version even with a frozen clock', async () => {
    const store = new MemoryRoomStore(() => 'frozen');
    const now = new Date('2026-12-04T00:00:00.000Z');
    const room = await store.create(now);
    const first = await store.saveDocument(room.id, room.updatedAt, emptyDocument(), now);
    assert.notEqual(first.room.updatedAt, room.updatedAt);
    const second = await store.saveDocument(room.id, room.updatedAt, emptyDocument(), now);
    assert.equal(second.status, 'conflict');
  });
  it('keeps the current game and does not store the refused document', async () => {
    resetServer();
    let tick = 0;
    const times = ['2026-12-02T00:00:00.000Z', '2026-12-02T01:00:00.000Z', '2026-12-02T02:00:00.000Z', '2026-12-02T03:00:00.000Z'];
    configureServer({
      random: () => 0,
      now: () => new Date(times[Math.min(tick++, times.length - 1)] ?? times[0]!),
    });
    await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    await handle(endpoints.checkRoomCode, { roomCode: '222222' }, { gm: other });
    const read = await handle(endpoints.checkRoomCode, { roomCode: '222222' }, { gm: other });
    await handle(endpoints.setMemberRole, { roomId: record(read.body).roomId, userId: other.userId, role: 'gm' }, { gm });
    const updatedAt = text(record(read.body).updatedAt);
    const first = { ...emptyDocument(), open: { id: 'kept' } };
    const saved = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt, document: JSON.stringify(first), role: 'gm' },
      { gm },
    );
    const current = text(record(saved.body).updatedAt);
    const refused = { ...emptyDocument(), open: { id: 'refused' } };
    const stale = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt, document: JSON.stringify(refused), role: 'gm' },
      { gm: other },
    );
    assert.equal(stale.status, 409);
    assert.equal(record(record(record(stale.body).document).open).id, 'kept');
    assert.equal(record(stale.body).refused, undefined);
    assert.notEqual(current, updatedAt);
    const sql = readFileSync(new URL('../supabase/migrations/20261202092450_refused_saves.sql', import.meta.url), 'utf8');
    assert.match(sql, /create table public\.refused_saves/);
    assert.doesNotMatch(sql, /create policy/i);
  });
});

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new Error('expected an object');
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('expected a string');
  return value;
}
