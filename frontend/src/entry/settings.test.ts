import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { currentAccount, resetAccount, saveAccountName, signIn } from './account.ts';
import { DELETE_ACCOUNT, SAVE_NAME, SETTINGS_TITLE } from './settings.ts';

describe('account settings', () => {
  it('renames the account and replaces the logo with the new first grapheme', () => {
    resetAccount();
    signIn({ userId: 'user-1', email: 'a@example.com', accessToken: 'token', name: '阿明' });
    assert.equal(saveAccountName('陳大文'), null);
    assert.equal(currentAccount()?.name, '陳大文');
    assert.equal(currentAccount()?.logo, '陳');
    assert.equal(SETTINGS_TITLE, '帳戶設定');
    assert.equal(SAVE_NAME, '儲存名稱');
    assert.equal(DELETE_ACCOUNT, '刪除帳戶');
    resetAccount();
  });
});
