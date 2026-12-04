import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RESEND_COOLDOWN_MS, canResend } from './code-cooldown.ts';

describe('email code cooldown', () => {
  it('waits 60 seconds before another code can be sent', () => {
    const sentAt = Date.parse('2026-12-04T00:00:00.000Z');
    assert.equal(canResend(null, sentAt), true);
    assert.equal(canResend(sentAt, sentAt + RESEND_COOLDOWN_MS - 1), false);
    assert.equal(canResend(sentAt, sentAt + RESEND_COOLDOWN_MS), true);
  });
});
