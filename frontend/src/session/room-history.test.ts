import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { roomHistory } from './room-history.ts';

describe('room history', () => {
  it('lists the open session first and past games newest first', () => {
    const open = { id: 'live', startedAt: '2026-12-04T03:00:00.000Z' };
    const older = { id: 'older', startedAt: '2026-12-04T01:00:00.000Z' };
    const newer = { id: 'newer', startedAt: '2026-12-04T02:00:00.000Z' };
    const listed = roomHistory(open, [older, newer, open]);
    assert.deepEqual(listed.map((session) => session.id), ['live', 'newer', 'older']);
    assert.equal(listed[0], open);
  });

  it('does not invent an open session when the room has only past games', () => {
    const past = { id: 'past', startedAt: '2026-12-04T01:00:00.000Z' };
    assert.deepEqual(roomHistory(null, [past]).map((session) => session.id), ['past']);
  });
});
