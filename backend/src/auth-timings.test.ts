import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

describe('auth timings', () => {
  it('sets the email code to 6 digits, 600 seconds, a 60-second gap, and 30 emails an hour', () => {
    const config = readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8');
    const rate = config.slice(config.indexOf('[auth.rate_limit]'), config.indexOf('[auth.email]'));
    const email = config.slice(config.indexOf('[auth.email]'), config.indexOf('[auth.email.smtp]'));
    assert.match(rate, /email_sent = 30/);
    assert.match(email, /otp_length = 6/);
    assert.match(email, /otp_expiry = 600/);
    assert.match(email, /max_frequency = "60s"/);
  });
});
