import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import { boundRoom } from '../cloud-binding.ts';
import { signIn, signOut } from './account.ts';
import { adoptRoomSnapshot } from './bind-room.ts';
import { currentRoom, rememberRoom } from './current-room.ts';
import { roomDice } from './room-data.ts';

const document = { open: null, archived: [], rules: { saved: [], active: null }, dice: null };
const v1 = '2026-12-04T01:00:00.001Z';
const v2 = '2026-12-04T01:00:00.002Z';
const v3 = '2026-12-04T01:00:00.003Z';

beforeEach(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.invalid';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'public-test-key';
  signIn({ userId: 'member', email: 'member@example.invalid', accessToken: 'test', name: 'Member' });
  rememberRoom({ roomId: 'room', roomName: 'Room', role: 'player', roomCode: '222222' });
});

afterEach(() => {
  signOut();
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
});

it('ignores old roles and invitation metadata after a promotion, replacement, or closure', () => {
  const first = { roomId: 'room', role: 'player', roomCode: '222222', shareToken: 'first', updatedAt: v1, document };
  const promoted = { ...first, role: 'gm', roomCode: '333333', shareToken: 'next', updatedAt: v2 };
  adoptRoomSnapshot(first);
  adoptRoomSnapshot(promoted);
  adoptRoomSnapshot(first);
  assert.equal(boundRoom()?.role, 'gm');
  assert.equal(currentRoom()?.roomCode, '333333');
  assert.equal(currentRoom()?.shareToken, 'next');

  const closed = { ...promoted, role: 'player', roomCode: '', shareToken: null, updatedAt: v3 };
  adoptRoomSnapshot(closed);
  adoptRoomSnapshot(promoted);
  assert.equal(boundRoom()?.role, 'player');
  assert.equal(currentRoom()?.roomCode, null);
  assert.equal(currentRoom()?.shareToken, null);
});

it('shows dice from the accepted room document through stale reads and room changes', () => {
  const snapshot = { roomId: 'room', role: 'player', updatedAt: v2 };
  const kept = { faces: [6], total: 6 };
  adoptRoomSnapshot({ ...snapshot, document: { ...document, dice: kept } });
  for (const updatedAt of [v1, v2]) {
    adoptRoomSnapshot({ ...snapshot, updatedAt, document: { ...document, dice: { faces: [1], total: 1 } } });
    assert.deepEqual(roomDice(), kept);
  }
  const next = { faces: [5, 3], total: 8 };
  adoptRoomSnapshot({ ...snapshot, updatedAt: v3, document: { ...document, dice: next } });
  assert.deepEqual(roomDice(), next);
  rememberRoom({ roomId: 'other', roomName: 'Other', role: 'player', roomCode: null });
  assert.equal(roomDice(), null);
});
