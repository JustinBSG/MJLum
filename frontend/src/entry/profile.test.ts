import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resetAccount, saveAccountName, signIn, currentAccount } from './account.ts';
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

  it('keeps the name on a later sign-in and asks again for a different account', () => {
    resetAccount();
    signIn({ userId: 'user-1', email: 'a@example.com', accessToken: 'token' });
    assert.equal(currentAccount()?.name, '');
    assert.equal(saveAccountName('阿明'), null);
    assert.equal(currentAccount()?.logo, '阿');
    signIn({ userId: 'user-1', email: 'a@example.com', accessToken: 'next' });
    assert.equal(currentAccount()?.name, '阿明');
    signIn({ userId: 'user-2', email: 'b@example.com', accessToken: 'other' });
    assert.equal(currentAccount()?.name, '');
    resetAccount();
  });
});
