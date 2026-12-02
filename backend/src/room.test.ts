import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { addOneYear, emptyDocument } from './room.ts';
import { createPostgrestRoomStore, MemoryRoomStore, roomStoreFromEnv, type FetchLike } from './store.ts';

describe('room row', () => {
  it('stores one empty JSON document and keeps it for one year', async () => {
    const store = new MemoryRoomStore(() => 'room-1');
    const now = new Date('2026-12-02T01:00:00.000Z');
    const created = await store.create(now);
    assert.equal(created.id, 'room-1');
    assert.equal(created.code, null);
    assert.equal(created.createdAt, '2026-12-02T01:00:00.000Z');
    assert.equal(created.expiresAt, '2027-12-02T01:00:00.000Z');
    assert.deepEqual(created.document, emptyDocument());
    assert.deepEqual(await store.getById('room-1'), created);
    assert.equal(await store.getById('missing'), null);
  });

  it('lands 29 February on 28 February in the next non-leap year', () => {
    assert.equal(addOneYear(new Date('2024-02-29T00:00:00.000Z')).toISOString(), '2025-02-28T00:00:00.000Z');
  });

  it('writes the row through PostgREST with the service role', async () => {
    const seen: { url: string; authorization: string; body: string }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const authorization = init.headers.authorization;
      if (authorization === undefined) throw new Error('missing authorization');
      seen.push({ url, authorization, body: init.body ?? '' });
      const sent = JSON.parse(init.body ?? '{}') as {
        created_at: string;
        updated_at: string;
        expires_at: string;
        document: unknown;
        code: null;
      };
      return {
        ok: true,
        status: 201,
        json: async () => [
          {
            id: 'room-1',
            code: sent.code,
            created_at: sent.created_at,
            updated_at: sent.updated_at,
            expires_at: sent.expires_at,
            document: sent.document,
          },
        ],
      };
    };
    const store = createPostgrestRoomStore({
      url: 'https://example.supabase.co/',
      serviceRoleKey: 'service-role',
      fetchImpl,
    });
    const row = await store.create(new Date('2026-12-02T01:00:00.000Z'));
    assert.equal(seen[0]?.url, 'https://example.supabase.co/rest/v1/rooms');
    assert.equal(seen[0]?.authorization, 'Bearer service-role');
    assert.equal(row.expiresAt, '2027-12-02T01:00:00.000Z');
    assert.deepEqual(row.document, emptyDocument());
    assert.equal(roomStoreFromEnv({}).constructor.name, 'MemoryRoomStore');
  });

  it('locks the table to the service role', () => {
    const sql = readFileSync(new URL('../supabase/migrations/20261202091632_room_row.sql', import.meta.url), 'utf8');
    assert.match(sql, /create table public\.rooms/);
    assert.match(sql, /document jsonb not null/);
    assert.match(sql, /23456789ABCDEFGHJKLMNPQRSTUVWXYZ/);
    assert.match(sql, /enable row level security/);
    assert.match(sql, /force row level security/);
    assert.match(sql, /revoke all on table public\.rooms from public, anon, authenticated/);
    assert.doesNotMatch(sql, /create policy/i);
    assert.doesNotMatch(sql, /service_role/i);
  });
});
