import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { RoomClient } from './api.ts';
import { liveChannel } from './api.ts';
import { createRealtimeTransport, onDiceRoll, reportDiceRoll, subscribeLive, type LiveSocket } from './live.ts';
import { rollDice } from './session/dice.ts';

describe('live client', () => {
  it('checks the room code before subscribing', async () => {
    let subscribed = false;
    const client = fakeClient(200);
    const stop = await subscribeLive(client, '222222', {
      subscribe(channel, listener) {
        subscribed = true;
        assert.equal(channel, liveChannel('222222'));
        listener({ roomCode: '222222', updatedAt: '2026-12-02T01:00:00.000Z', document: {}, dice: { faces: [6] } });
        return () => undefined;
      },
    }, (event) => {
      assert.deepEqual((event.dice as { faces: number[] }).faces, [6]);
    });
    assert.equal(subscribed, true);
    stop();
    await assert.rejects(() => subscribeLive(fakeClient(404), '222222', { subscribe() { throw new Error('should not subscribe'); } }, () => undefined));
  });

  it('joins the room channel and delivers the broadcast', () => {
    const sent: string[] = [];
    const socket: LiveSocket = {
      send(data) {
        sent.push(data);
      },
      close() {
        return undefined;
      },
      onopen: null,
      onmessage: null,
    };
    const seen: string[] = [];
    const stop = createRealtimeTransport({
      url: 'https://example.supabase.co',
      anonKey: 'anon',
      open: () => socket,
    }).subscribe('room:222222', (event) => {
      seen.push(event.updatedAt);
    });
    socket.onopen?.();
    assert.match(sent[0] ?? '', /phx_join/);
    assert.match(sent[0] ?? '', /room:222222/);
    socket.onmessage?.({
      data: JSON.stringify({
        topic: 'realtime:room:222222',
        event: 'broadcast',
        payload: { event: 'room', payload: { roomCode: '222222', updatedAt: '2026-12-02T03:00:00.000Z', document: {}, dice: null } },
      }),
    });
    assert.deepEqual(seen, ['2026-12-02T03:00:00.000Z']);
    stop();
  });

  it('reports a dice roll to the current listener', () => {
    const seen: number[][] = [];
    onDiceRoll((roll) => seen.push(roll.faces));
    reportDiceRoll(rollDice(2, () => 4));
    onDiceRoll(null);
    reportDiceRoll(rollDice(1, () => 1));
    assert.deepEqual(seen, [[4, 4]]);
  });
});

function fakeClient(status: number): RoomClient {
  return {
    checkRoomCode: async () => ({ status, body: {} }),
    createRoom: async () => ({ status: 500, body: {} }),
    listRooms: async () => ({ status: 500, body: {} }),
    joinByShare: async () => ({ status: 500, body: {} }),
    renameAccount: async () => ({ status: 500, body: {} }),
    deleteAccount: async () => ({ status: 500, body: {} }),
    listMembers: async () => ({ status: 500, body: {} }),
    leaveRoom: async () => ({ status: 500, body: {} }),
    setMemberRole: async () => ({ status: 500, body: {} }),
    kickMember: async () => ({ status: 500, body: {} }),
    clearHistory: async () => ({ status: 500, body: {} }),
    readRoom: async () => ({ status: 500, body: {} }),
    issueRoomCode: async () => ({ status: 500, body: {} }),
    deleteRoomById: async () => ({ status: 500, body: {} }),
    generateRoomCode: async () => ({ status: 500, body: {} }),
    closeRoomCode: async () => ({ status: 500, body: {} }),
    saveGame: async () => ({ status: 500, body: {} }),
    deleteRoom: async () => ({ status: 500, body: {} }),
  };
}
