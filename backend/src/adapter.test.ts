import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createPostgrestRoomStore } from './store.ts';
import { emptyDocument } from './room.ts';

it('accepts empty PostgREST command responses without parsing JSON', async () => {
  for (const status of [201, 204]) {
    const store = createPostgrestRoomStore({
      url: 'https://example.invalid', serviceRoleKey: 'test',
      fetchImpl: async () => ({ ok: true, status, json: async () => { throw new Error('Empty body must not be parsed'); } }),
    });
    await store.addGm('room', { userId: 'gm', email: 'test@example.invalid', name: 'GM' });
  }
});

it('reads the membership role and its room version in one database request', async () => {
  const updatedAt = '2026-12-04T01:00:00.000Z';
  const requests: URL[] = [];
  const store = createPostgrestRoomStore({
    url: 'https://example.invalid', serviceRoleKey: 'test',
    fetchImpl: async (url) => {
      requests.push(new URL(url));
      return { ok: true, status: 200, json: async () => [{
        role: 'player',
        rooms: { id: 'room', code: '222222', created_at: updatedAt, updated_at: updatedAt,
          expires_at: '2027-12-04T01:00:00.000Z', document: emptyDocument() },
      }] };
    },
  });
  const [joined] = await store.listFor('member', 'room');
  assert.equal(joined?.role, 'player');
  assert.equal(joined?.room.updatedAt, updatedAt);
  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.searchParams.get('room_id'), 'eq.room');
  assert.equal(requests[0]?.searchParams.get('left_at'), 'is.null');
});
