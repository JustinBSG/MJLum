import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isRoomCode } from '../contract.ts';
import { LINK_UNAVAILABLE, linkUnavailable, sharePath } from './share.ts';

describe('share link', () => {
  it('opens /join/<token> and that token is not a room code', () => {
    const token = 'a'.repeat(32);
    assert.equal(sharePath('https://mjlum.example/', token), `https://mjlum.example/join/${token}`);
    assert.equal(isRoomCode(token), false);
    assert.equal(linkUnavailable(404, 'share_unavailable'), true);
    assert.equal(LINK_UNAVAILABLE, '此連結已經不能使用。');
  });
});
