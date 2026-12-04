import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { leftMemberIds, stayLabel } from './stay.ts';

describe('idle membership', () => {
  it('shows 已離開 for an account that left and 未離開 for one that stayed', () => {
    assert.equal(stayLabel(true), '已離開');
    assert.equal(stayLabel(false), '未離開');
    const names = leftMemberIds({
      members: [
        { userId: 'left', name: 'Same name', leftAt: '2026-12-04T05:00:00.000Z' },
        { userId: 'stayed', name: 'Same name', leftAt: null },
      ],
    });
    assert.equal(names.has('left'), true);
    assert.equal(names.has('stayed'), false);
    assert.equal(stayLabel(names.has('路人')), '未離開');
  });
});
