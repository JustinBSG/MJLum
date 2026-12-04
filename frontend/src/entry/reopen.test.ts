import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { currentRoom, forgetRoom } from './current-room.ts';
import { REOPEN_WINDOW_MS, claimLaunchReopen, enterRoom, resetReopen, roomToReopen, shouldReopen } from './reopen.ts';

const room = { roomId: 'room-1', roomName: '星期五', roomCode: '222222', role: 'gm' as const };
const start = Date.parse('2026-12-04T00:00:00.000Z');

describe('last entered reopen', () => {
  it('does not reopen a room after leaving or access is revoked', () => {
    resetReopen(); enterRoom('user-1', room, start); forgetRoom();
    assert.equal(roomToReopen('user-1', start + 1), null);
    assert.equal(currentRoom(), null);
  });
  it('reopens at 24 hours and lands on the list after that', () => {
    assert.equal(shouldReopen('2026-12-04T00:00:00.000Z', start + REOPEN_WINDOW_MS), true);
    assert.equal(shouldReopen('2026-12-04T00:00:00.000Z', start + REOPEN_WINDOW_MS + 1), false);
    resetReopen();
    enterRoom('user-1', room, start);
    assert.equal(roomToReopen('user-1', start + REOPEN_WINDOW_MS)?.roomId, 'room-1');
    assert.equal(roomToReopen('user-1', start + REOPEN_WINDOW_MS + 1), null);
    assert.equal(roomToReopen('user-2', start), null);
    forgetRoom();
    resetReopen();
  });

  it('writes a new timestamp when the room reopens and does not check again mid-visit', () => {
    resetReopen();
    enterRoom('user-1', room, start);
    assert.equal(claimLaunchReopen(), true);
    const opened = roomToReopen('user-1', start + REOPEN_WINDOW_MS);
    assert.ok(opened);
    enterRoom('user-1', opened, start + REOPEN_WINDOW_MS);
    assert.equal(claimLaunchReopen(), false);
    assert.equal(currentRoom()?.roomId, 'room-1');
    assert.equal(roomToReopen('user-1', start + REOPEN_WINDOW_MS * 2)?.roomId, 'room-1');
    forgetRoom();
    resetReopen();
  });
});
