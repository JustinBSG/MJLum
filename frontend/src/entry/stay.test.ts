import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { leftMemberNames, stayLabel } from './stay.ts';

describe('idle membership', () => {
  it('shows 已離開 for an account that left and 未離開 for one that stayed', () => {
    assert.equal(stayLabel(true), '已離開');
    assert.equal(stayLabel(false), '未離開');
    const names = leftMemberNames({
      members: [
        { name: '阿明', leftAt: '2026-12-04T05:00:00.000Z' },
        { name: '阿強', leftAt: null },
      ],
    });
    assert.equal(names.has('阿明'), true);
    assert.equal(names.has('阿強'), false);
    assert.equal(stayLabel(names.has('路人')), '未離開');
  });
});
