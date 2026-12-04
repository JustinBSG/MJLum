import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { endpoints } from './contract.ts';
import { configureServer, handle, resetServer } from './functions.ts';
import { broadcastRoom, MemoryLive } from './live.ts';
import { emptyDocument } from './room.ts';

const gm = { userId: 'user-1', email: 'gm@example.com' };

describe('live updates', () => {
  it('publishes a save, including the dice', async () => {
    resetServer();
    const live = new MemoryLive();
    const seen: unknown[] = [];
    live.subscribe('222222', (event) => seen.push(event));
    configureServer({ random: () => 0, now: () => new Date('2026-12-02T01:00:00.000Z'), live });
    const created = await handle(endpoints.generateRoomCode, { create: true, name: '星期五' }, { gm });
    const updatedAt = text(record(created.body).updatedAt);
    const dice = { count: 2, faces: [3, 4], total: 7, seat: '對家' };
    const saved = await handle(
      endpoints.saveGame,
      {
        roomCode: '222222',
        updatedAt,
        document: JSON.stringify({ ...emptyDocument(), dice }),
        role: 'gm',
      },
      { gm },
    );
    assert.equal(saved.status, 200);
    assert.equal(seen.length, 1);
    assert.deepEqual(record(seen[0]).dice, dice);
  });

  it('broadcasts with the service role on the room channel', async () => {
    const seen: { url: string; authorization: string; body: string }[] = [];
    await broadcastRoom({
      url: 'https://example.supabase.co/',
      serviceRoleKey: 'service-role',
      event: {
        roomCode: '222222',
        updatedAt: '2026-12-02T01:00:00.000Z',
        document: emptyDocument(),
        dice: { faces: [1] },
      },
      fetchImpl: async (url, init) => {
        const authorization = init.headers.authorization;
        if (authorization === undefined) throw new Error('missing authorization');
        seen.push({ url, authorization, body: init.body });
        return { ok: true, status: 202 };
      },
    });
    assert.equal(seen[0]?.url, 'https://example.supabase.co/realtime/v1/api/broadcast');
    assert.equal(seen[0]?.authorization, 'Bearer service-role');
    assert.match(seen[0]?.body ?? '', /"topic":"room:222222"/);
    assert.match(seen[0]?.body ?? '', /"private":true/);
    assert.doesNotMatch(seen[0]?.body ?? '', /"faces"|"document"/);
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
