import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SaveConflict, type CloudDocument } from '../cloud-room.ts';
import { OFFLINE_RECORD, SAVED_RECORD, SAVING_RECORD, cloudSaveFailure } from './save-status.ts';

const empty: CloudDocument = { open: null, archived: [], rules: { saved: [], active: null }, dice: null };

describe('cloud save status', () => {
  it('uses the three record screens and does not keep a failed edit', () => {
    assert.equal(SAVING_RECORD, '正在儲存紀錄…');
    assert.equal(OFFLINE_RECORD, '網絡環境欠佳，請留意。連線恢復前，未能推送紀錄更新。');
    assert.equal(SAVED_RECORD, '紀錄已成功更新。');
    assert.equal(cloudSaveFailure(new SaveConflict(empty, null)), 'conflict');
    assert.equal(cloudSaveFailure(new Error('network')), 'offline');
  });
});
