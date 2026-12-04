import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createPostgrestRoomStore } from './store.ts';

it('accepts empty PostgREST command responses without parsing JSON', async () => {
  for (const status of [201, 204]) {
    const store = createPostgrestRoomStore({
      url: 'https://example.invalid', serviceRoleKey: 'test',
      fetchImpl: async () => ({ ok: true, status, json: async () => { throw new Error('Empty body must not be parsed'); } }),
    });
    await store.addGm('room', { userId: 'gm', email: 'test@example.invalid', name: 'GM' });
  }
});
