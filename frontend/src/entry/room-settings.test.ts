import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { currentRoom, forgetRoom, gmControlsDisabled, rememberRoom } from './current-room.ts';
import { openedRoom } from './rooms.ts';

describe('game room settings', () => {
  it('keeps GM-only controls visible and disables them for a player', () => {
    assert.equal(gmControlsDisabled('player'), true);
    assert.equal(gmControlsDisabled('gm'), false);
    const room = openedRoom({ roomId: 'room-1', roomName: '星期五', roomCode: '222222', role: 'player' }, 'gm');
    assert.deepEqual(room, { roomId: 'room-1', roomName: '星期五', roomCode: '222222', role: 'player' });
    if (!room) throw new Error('expected a room');
    rememberRoom(room);
    assert.equal(currentRoom()?.role, 'player');
    forgetRoom();
    assert.equal(currentRoom(), null);
  });
});
