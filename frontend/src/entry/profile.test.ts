import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { accountNameError, defaultLogo, seatName } from './profile.ts';

describe('first login profile', () => {
  it('uses the first grapheme as the logo, including a family emoji', () => {
    assert.equal(defaultLogo('  阿明  '), '阿');
    assert.equal(defaultLogo('👨‍👩‍👧‍👦麻雀'), '👨‍👩‍👧‍👦');
  });

  it('rejects an empty name and a name of 20 graphemes or more', () => {
    assert.equal(accountNameError('   '), 'empty');
    assert.equal(accountNameError('阿'.repeat(19)), null);
    assert.equal(accountNameError('阿'.repeat(20)), 'too-long');
    assert.equal(accountNameError('😀'.repeat(19)), null);
    assert.equal(accountNameError('😀'.repeat(20)), 'too-long');
  });

  it('puts the account name on the seat and does not invent another name', () => {
    assert.equal(seatName({ name: '  阿明  ' }), '阿明');
  });
});
