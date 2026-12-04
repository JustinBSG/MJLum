import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { accountNameError } from './profile.ts';
import { CODE_UNAVAILABLE, codeUnavailable } from './rooms.ts';

describe('joined room list', () => {
  it('uses the account-name rule for the room name', () => {
    assert.equal(accountNameError('   '), 'empty');
    assert.equal(accountNameError('星期五'), null);
  });

  it('tells the user a closed or unknown code is not available', () => {
    assert.equal(codeUnavailable(404, 'unknown_room'), true);
    assert.equal(codeUnavailable(404, 'room_code_closed'), true);
    assert.equal(codeUnavailable(200, 'unknown_room'), false);
    assert.equal(CODE_UNAVAILABLE, '此房間碼已經不能使用。');
  });
});
