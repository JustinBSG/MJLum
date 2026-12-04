import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { emptyDocument } from './room.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };

describe('cloud save', () => {
  it('saves the game document and refuses a stale updated_at', async () => {
    resetServer();
    let tick = 0;
    const times = ['2026-12-02T00:00:00.000Z', '2026-12-02T01:00:00.000Z', '2026-12-02T02:00:00.000Z'];
    configureServer({
      random: () => 0,
      now: () => new Date(times[Math.min(tick++, times.length - 1)] ?? times[0]!),
    });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const updatedAt = text(record(created.body).updatedAt);
    const document = { ...emptyDocument(), open: { id: 'game-1' } };
    const saved = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt, document: JSON.stringify(document), role: 'gm' },
      { gm },
    );
    assert.equal(saved.status, 200);
    assert.equal(text(record(saved.body).updatedAt), '2026-12-02T02:00:00.000Z');
    const stale = await handle(
      endpoints.saveGame,
      { roomCode: '222222', updatedAt, document: JSON.stringify(document), role: 'gm' },
      { gm },
    );
    assert.equal(stale.status, 409);
    assert.equal(errorCode(stale.body), 'conflict');
    const kept = record(record(stale.body).document);
    assert.equal(record(kept.open).id, 'game-1');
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

function errorCode(body: unknown): string {
  return String(record(record(body).error).code);
}
